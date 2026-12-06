import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@anthropic-ai/sdk", () => ({ default: class {} }));
vi.mock("@anthropic-ai/sdk/helpers/beta/zod", () => ({ betaZodOutputFormat: () => ({}) }));

const { fromGoogleHtml, GoogleTranslator, toGoogleHtml, translationProvider } = await import("./translator");

const glossary = [
  { ru: "Эвелина", he: "אבלינה", en: "Evelina" },
  { ru: "Кольмар", he: "קולמר", en: "Colmar" },
];

describe("Google HTML preparation", () => {
  it("replaces glossary terms in any case form and protects them", () => {
    const html = toGoogleHtml("Тур Эвелины в Кольмаре.\nС Эвелиной!", glossary, "he");
    expect(html).toBe(
      'Тур <span translate="no">אבלינה</span> в <span translate="no">קולמר</span>.<br>С <span translate="no">אבלינה</span>!',
    );
  });

  it("always keeps the brand and escapes HTML", () => {
    expect(toGoogleHtml("Love Travel <3 & вы", [], "en")).toBe('<span translate="no">Love Travel</span> &lt;3 &amp; вы');
  });

  it("does not match a term inside another word", () => {
    expect(toGoogleHtml("Кольмарский пряник", glossary, "en")).not.toContain("Colmar");
  });

  it("turns Google HTML back into plain text", () => {
    expect(fromGoogleHtml('<span translate="no">אבלינה</span> &amp; &quot;שוק&quot; &#39;א&#39;<br>שורה')).toBe(
      'אבלינה & "שוק" \'א\'\nשורה',
    );
  });
});

describe("GoogleTranslator", () => {
  it("sends the key in a header and maps results back to keys", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ source: "ru", target: "he", format: "html" });
      expect((init?.headers as Record<string, string>)["X-goog-api-key"]).toBe("k");
      return new Response(
        JSON.stringify({ data: { translations: body.q.map((q: string) => ({ translatedText: `HE(${q})` })) } }),
        { status: 200 },
      );
    });
    const t = new GoogleTranslator("k", fetchMock as unknown as typeof fetch);
    const out = await t.translate(
      [
        { key: "title", ru: "Эльзас" },
        { key: "summary", ru: "С Эвелиной" },
      ],
      "he",
      glossary,
    );
    expect(out).toEqual({ title: "HE(Эльзас)", summary: "HE(С אבלינה)" });
    expect(String(fetchMock.mock.calls[0][0])).not.toContain("k=");
  });

  it("throws on an error response so the batch is reported as failed", async () => {
    const t = new GoogleTranslator("bad", (async () => new Response("nope", { status: 403 })) as unknown as typeof fetch);
    await expect(t.translate([{ key: "a", ru: "б" }], "en", [])).rejects.toThrow(/403/);
  });
});

describe("provider choice", () => {
  it("prefers Google, then Claude, and is manual without keys", () => {
    vi.stubEnv("GOOGLE_TRANSLATE_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "");
    vi.stubEnv("TRANSLATOR", "");
    expect(translationProvider()).toBeNull();
    vi.stubEnv("ANTHROPIC_API_KEY", "x");
    expect(translationProvider()).toBe("claude");
    vi.stubEnv("GOOGLE_TRANSLATE_API_KEY", "y");
    expect(translationProvider()).toBe("google");
    vi.unstubAllEnvs();
  });
});
