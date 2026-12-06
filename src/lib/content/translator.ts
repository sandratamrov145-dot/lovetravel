// Machine translation of Russian segments into Hebrew / English.
// Providers: Google Cloud Translation (default when its key is set) or Claude.
// With no provider configured, nothing is translated automatically and the admins
// type translations in the review screen. Server-side only.
// The shared glossary keeps names (Evelina, destinations, hotels) in the spelling the
// admins chose, and "Love Travel" is never translated.

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { TargetLocale } from "./tripDoc";

export interface GlossaryTerm {
  en: string;
  ru: string;
  he: string;
}

export interface Translator {
  translate(
    segments: { key: string; ru: string }[],
    target: TargetLocale,
    glossary: GlossaryTerm[],
  ): Promise<Record<string, string>>;
}

const LANGUAGE: Record<TargetLocale, string> = { he: "Hebrew", en: "English" };

const ResultSchema = z.object({
  translations: z.array(z.object({ key: z.string(), text: z.string() })),
});

const SYSTEM = `You translate website content for Love Travel, a small travel agency whose trips are designed by Evelina.
The source is Russian. Translate each segment faithfully and naturally for travelers reading the website.
Rules:
- The brand name is always written exactly "Love Travel", in Latin letters, in every language. Never translate or transliterate it.
- Use the glossary spellings exactly whenever a glossary term appears.
- Keep numbers, dates, prices, flight numbers and airport codes unchanged.
- Keep line breaks. Do not add explanations, quotes or notes.
- Return every key you were given, exactly once.`;

export class ClaudeTranslator implements Translator {
  private client = new Anthropic();

  async translate(segments: { key: string; ru: string }[], target: TargetLocale, glossary: GlossaryTerm[]) {
    if (segments.length === 0) return {};
    const glossaryText = glossary.map((g) => `- ${g.ru} → ${target === "he" ? g.he : g.en}`).join("\n");
    const payload = JSON.stringify(segments.map((s) => ({ key: s.key, text: s.ru })));

    const response = await this.client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(ResultSchema) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Target language: ${LANGUAGE[target]}\n\nGlossary:\n${glossaryText || "(empty)"}\n\nSegments (JSON):\n${payload}`,
        },
      ],
    });

    if (response.stop_reason === "refusal") throw new Error("Translation was declined by the model.");
    if (response.stop_reason === "max_tokens") throw new Error("Translation was cut off; translate fewer segments at once.");
    const parsed = response.parsed_output;
    if (!parsed) throw new Error("Translation response could not be parsed.");

    const wanted = new Set(segments.map((s) => s.key));
    return Object.fromEntries(parsed.translations.filter((t) => wanted.has(t.key)).map((t) => [t.key, t.text]));
  }
}

/**
 * Stand-in for local development and browser tests (TRANSLATOR=mock).
 * It marks text clearly so a mock translation can never be mistaken for a real one.
 */
export class MockTranslator implements Translator {
  async translate(segments: { key: string; ru: string }[], target: TargetLocale) {
    return Object.fromEntries(segments.map((s) => [s.key, `[${target.toUpperCase()} · auto] ${s.ru}`]));
  }
}

// ───────── Google Cloud Translation (Basic, v2) ─────────

const BRAND: GlossaryTerm = { ru: "Love Travel", he: "Love Travel", en: "Love Travel" };
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Pattern for a glossary term in Russian text. Russian words change their ending by case
 * (Эвелина → Эвелины, Кольмар → Кольмаре), so a Cyrillic word also matches with a different
 * ending of up to three letters. Latin words (hotel names, Love Travel) must match exactly.
 */
function termPattern(ru: string): string {
  const words = ru.trim().split(/\s+/).map((w) => {
    if (!/[а-яё]$/i.test(w)) return escapeRe(w);
    const stem = w.replace(/[аяоеыиьйуюэ]$/i, "");
    return stem.length >= 3 ? `${escapeRe(stem)}[а-яё]{0,3}` : escapeRe(w);
  });
  return words.join("\\s+");
}

/**
 * The text Google receives: HTML in which glossary terms are already replaced by the admins'
 * spelling and wrapped in translate="no", so Google keeps them as they are.
 */
export function toGoogleHtml(ru: string, glossary: GlossaryTerm[], target: TargetLocale): string {
  const terms = [BRAND, ...glossary.filter((g) => g.ru.trim() && g[target].trim())].sort((a, b) => b.ru.length - a.ru.length);
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.map((t) => `(${termPattern(t.ru)})`).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  let html = "";
  let last = 0;
  for (const m of ru.matchAll(re)) {
    const idx = m.slice(1).findIndex((g) => g !== undefined);
    html += escapeHtml(ru.slice(last, m.index)) + `<span translate="no">${escapeHtml(terms[idx][target])}</span>`;
    last = m.index + m[0].length;
  }
  html += escapeHtml(ru.slice(last));
  return html.replace(/\r?\n/g, "<br>");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

/** Back from Google's HTML to plain text. */
export function fromGoogleHtml(html: string): string {
  return html
    .replace(/\s*<br\s*\/?>\s*/gi, "\n")
    .replace(/<\/?span[^>]*>/gi, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
      return ENTITIES[e.toLowerCase()] ?? all;
    });
}

export class GoogleTranslator implements Translator {
  constructor(
    private apiKey: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async translate(segments: { key: string; ru: string }[], target: TargetLocale, glossary: GlossaryTerm[]) {
    if (segments.length === 0) return {};
    const res = await this.fetchImpl("https://translation.googleapis.com/language/translate/v2", {
      method: "POST",
      // The key goes in a header, not the URL, so it never shows up in request logs.
      headers: { "Content-Type": "application/json; charset=utf-8", "X-goog-api-key": this.apiKey },
      body: JSON.stringify({
        q: segments.map((s) => toGoogleHtml(s.ru, glossary, target)),
        source: "ru",
        target,
        format: "html",
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Google Translation failed: HTTP ${res.status} ${detail.slice(0, 300)}`);
    }
    const body = (await res.json()) as { data?: { translations?: { translatedText?: string }[] } };
    const out = body.data?.translations ?? [];
    if (out.length !== segments.length) throw new Error("Google Translation returned a different number of segments.");
    return Object.fromEntries(segments.map((s, i) => [s.key, fromGoogleHtml(out[i].translatedText ?? "")]));
  }
}

// ───────── provider choice ─────────

export type TranslationProvider = "google" | "claude" | "mock";

export function translationProvider(): TranslationProvider | null {
  if (process.env.GOOGLE_TRANSLATE_API_KEY) return "google";
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return "claude";
  if (process.env.TRANSLATOR === "mock") return "mock";
  return null;
}

/** The configured translator, or null when translations are typed by hand. */
export function getTranslator(): { provider: TranslationProvider; translator: Translator; batchSize: number } | null {
  switch (translationProvider()) {
    case "google":
      return { provider: "google", translator: new GoogleTranslator(process.env.GOOGLE_TRANSLATE_API_KEY!), batchSize: 25 };
    case "claude":
      return { provider: "claude", translator: new ClaudeTranslator(), batchSize: 40 };
    case "mock":
      return { provider: "mock", translator: new MockTranslator(), batchSize: 40 };
    default:
      return null;
  }
}

/** Translate in batches so one request never gets too large. */
export async function translateInBatches(
  translator: Translator,
  segments: { key: string; ru: string }[],
  target: TargetLocale,
  glossary: GlossaryTerm[],
  batchSize = 40,
) {
  const result: Record<string, string> = {};
  const failed: string[] = [];
  for (let i = 0; i < segments.length; i += batchSize) {
    const batch = segments.slice(i, i + batchSize);
    try {
      Object.assign(result, await translator.translate(batch, target, glossary));
    } catch (err) {
      console.error(`translation batch failed (${target})`, err);
      failed.push(...batch.map((b) => b.key));
    }
  }
  for (const s of segments) if (!(s.key in result) && !failed.includes(s.key)) failed.push(s.key);
  return { result, failed };
}
