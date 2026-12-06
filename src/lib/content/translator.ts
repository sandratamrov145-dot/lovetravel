// Machine translation of Russian segments into Hebrew / English with Claude.
// Server-side only. Uses the shared glossary so names (Evelina, destinations, hotels)
// keep the spelling the admins chose, and "Love Travel" is never translated.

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
 * Stand-in used when no Anthropic credentials are configured (local development and tests).
 * It marks text clearly so a mock translation can never be mistaken for a real one.
 */
export class MockTranslator implements Translator {
  async translate(segments: { key: string; ru: string }[], target: TargetLocale) {
    return Object.fromEntries(segments.map((s) => [s.key, `[${target.toUpperCase()} · auto] ${s.ru}`]));
  }
}

export const getTranslator = (): Translator =>
  process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? new ClaudeTranslator() : new MockTranslator();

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
