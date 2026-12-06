"use client";

import { useState, useTransition } from "react";
import { Field, inputCls, move, newId, RuText, Section, SmallButton, StatusBanner } from "@/components/admin/fields";
import { adminDictionaries, type AdminLocale } from "@/lib/admin/i18n";
import type { TextItem, TripDoc } from "@/lib/content/tripDoc";
import type { TripStatus, WalkingLevel } from "@/lib/domain/types";
import { saveTripContentAction } from "../../actions";
import { errorMessage } from "@/lib/admin/errors";

type Doc = Omit<TripDoc, "departures">;

export default function TripEditor({
  locale,
  tripId,
  initial,
  hotels,
}: {
  locale: AdminLocale;
  tripId: string;
  initial: { slug: string; status: TripStatus; published: boolean; doc: Doc };
  hotels: { id: string; name: string }[];
}) {
  const t = adminDictionaries[locale];
  const [slug, setSlug] = useState(initial.slug);
  const [status, setStatus] = useState<TripStatus>(initial.status);
  const [doc, setDoc] = useState<Doc>(initial.doc);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const set = <K extends keyof Doc>(key: K, value: Doc[K]) => setDoc((d) => ({ ...d, [key]: value }));

  const save = () =>
    start(async () => {
      const r = await saveTripContentAction(tripId, { slug, status, doc });
      setResult(r.ok ? { ok: true, text: t.editor.savedDraft } : { ok: false, text: errorMessage(t, r.error) });
    });

  const list = (key: "included" | "extras", title: string) => (
    <Section title={title}>
      {doc[key].map((item: TextItem, i) => (
        <div key={item.id} className="flex items-start gap-2">
          <div className="flex-1">
            <RuText value={item.text} onChange={(v) => set(key, doc[key].map((x) => (x.id === item.id ? { ...x, text: v } : x)))} />
          </div>
          <SmallButton label={t.common.up} onClick={() => set(key, move(doc[key], i, -1))} disabled={i === 0}>↑</SmallButton>
          <SmallButton label={t.common.down} onClick={() => set(key, move(doc[key], i, 1))} disabled={i === doc[key].length - 1}>↓</SmallButton>
          <SmallButton label={t.common.remove} onClick={() => set(key, doc[key].filter((x) => x.id !== item.id))}>✕</SmallButton>
        </div>
      ))}
      <div>
        <SmallButton onClick={() => set(key, [...doc[key], { id: newId(key === "included" ? "inc" : "ext"), text: "" }])}>
          + {t.common.add}
        </SmallButton>
      </div>
    </Section>
  );

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <StatusBanner kind="info">{t.editor.sourceNote}</StatusBanner>

      <Section title={t.editor.basics}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t.trips.slug} hint={initial.published ? t.trips.slugLocked : t.trips.slugHint}>
            <input
              dir="ltr"
              value={slug}
              disabled={initial.published}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              className={inputCls}
            />
          </Field>
          <Field label={t.trips.status}>
            <select value={status} onChange={(e) => setStatus(e.target.value as TripStatus)} className={inputCls}>
              <option value="planning">{t.trips.planning}</option>
              <option value="active">{t.trips.active}</option>
            </select>
          </Field>
        </div>
        <Field label={t.editor.title}>
          <RuText value={doc.title} onChange={(v) => set("title", v)} />
        </Field>
        <Field label={t.editor.summary}>
          <RuText rows={2} value={doc.summary} onChange={(v) => set("summary", v)} />
        </Field>
        <Field label={t.editor.description}>
          <RuText rows={6} value={doc.description} onChange={(v) => set("description", v)} />
        </Field>
        <Field label={t.editor.heroImage}>
          <input dir="ltr" type="url" value={doc.heroImageUrl} onChange={(e) => set("heroImageUrl", e.target.value)} className={inputCls} />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t.editor.seasonEstimate}>
            <RuText value={doc.seasonEstimate} onChange={(v) => set("seasonEstimate", v)} />
          </Field>
          <Field label={t.editor.guideLanguage}>
            <RuText value={doc.guideLanguage} onChange={(v) => set("guideLanguage", v)} />
          </Field>
          <Field label={t.editor.groupSize}>
            <RuText value={doc.groupSize} onChange={(v) => set("groupSize", v)} />
          </Field>
          <Field label={t.editor.walkingLevel}>
            <select value={doc.walkingLevel} onChange={(e) => set("walkingLevel", e.target.value as WalkingLevel)} className={inputCls}>
              {(["easy", "moderate", "challenging"] as const).map((w) => (
                <option key={w} value={w}>
                  {t.editor.walk[w]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={t.editor.walkingNote}>
          <RuText rows={2} value={doc.walkingNote} onChange={(v) => set("walkingNote", v)} />
        </Field>
        <Field label={t.editor.flightsIncluded}>
          <select
            value={doc.flightsIncluded === null ? "" : String(doc.flightsIncluded)}
            onChange={(e) => set("flightsIncluded", e.target.value === "" ? null : e.target.value === "true")}
            className={inputCls}
          >
            <option value="">{t.common.unknown}</option>
            <option value="true">{t.common.yes}</option>
            <option value="false">{t.common.no}</option>
          </select>
        </Field>
        <Field label={t.editor.paymentTerms}>
          <RuText rows={3} value={doc.paymentTerms} onChange={(v) => set("paymentTerms", v)} />
        </Field>
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        {list("included", t.editor.included)}
        {list("extras", t.editor.extras)}
      </div>

      <Section title={t.editor.days}>
        {doc.days.map((day, i) => {
          const upd = (patch: Partial<typeof day>) => set("days", doc.days.map((d) => (d.id === day.id ? { ...d, ...patch } : d)));
          return (
            <fieldset key={day.id} className="grid gap-2 rounded border border-divider/70 p-3">
              <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
                {t.editor.day(i + 1)}
                <SmallButton label={t.common.up} onClick={() => set("days", move(doc.days, i, -1))} disabled={i === 0}>↑</SmallButton>
                <SmallButton label={t.common.down} onClick={() => set("days", move(doc.days, i, 1))} disabled={i === doc.days.length - 1}>↓</SmallButton>
                <SmallButton label={t.common.remove} onClick={() => set("days", doc.days.filter((d) => d.id !== day.id))}>✕</SmallButton>
              </legend>
              <div className="grid gap-2 md:grid-cols-2">
                <Field label={t.editor.destination}>
                  <RuText value={day.destination} onChange={(v) => upd({ destination: v })} />
                </Field>
                <Field label={t.editor.highlight}>
                  <RuText value={day.highlight} onChange={(v) => upd({ highlight: v })} />
                </Field>
              </div>
              <Field label={t.editor.body}>
                <RuText rows={3} value={day.body} onChange={(v) => upd({ body: v })} />
              </Field>
            </fieldset>
          );
        })}
        <div>
          <SmallButton onClick={() => set("days", [...doc.days, { id: newId("day"), destination: "", highlight: "", body: "" }])}>
            + {t.editor.addDay}
          </SmallButton>
        </div>
      </Section>

      <Section title={t.editor.stays}>
        {doc.stays.map((stay, i) => {
          const upd = (patch: Partial<typeof stay>) => set("stays", doc.stays.map((s) => (s.id === stay.id ? { ...s, ...patch } : s)));
          return (
            <div key={stay.id} className="grid items-end gap-2 md:grid-cols-[2fr_2fr_6rem_auto]">
              <Field label={t.editor.hotel}>
                <select value={stay.hotelId} onChange={(e) => upd({ hotelId: e.target.value })} className={inputCls} required>
                  <option value="">{t.editor.chooseHotel}</option>
                  {hotels.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.editor.town}>
                <RuText value={stay.town} onChange={(v) => upd({ town: v })} />
              </Field>
              <Field label={t.editor.nights}>
                <input
                  type="number"
                  min={1}
                  value={stay.nights}
                  onChange={(e) => upd({ nights: Math.max(1, Number(e.target.value) || 1) })}
                  className={inputCls}
                />
              </Field>
              <div className="flex gap-1 pb-1">
                <SmallButton label={t.common.up} onClick={() => set("stays", move(doc.stays, i, -1))} disabled={i === 0}>↑</SmallButton>
                <SmallButton label={t.common.down} onClick={() => set("stays", move(doc.stays, i, 1))} disabled={i === doc.stays.length - 1}>↓</SmallButton>
                <SmallButton label={t.common.remove} onClick={() => set("stays", doc.stays.filter((s) => s.id !== stay.id))}>✕</SmallButton>
              </div>
            </div>
          );
        })}
        <div>
          <SmallButton onClick={() => set("stays", [...doc.stays, { id: newId("stay"), hotelId: "", town: "", nights: 1 }])}>
            + {t.editor.addStay}
          </SmallButton>
        </div>
      </Section>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-divider bg-page py-3">
        <button disabled={pending} className="rounded-md bg-action px-5 py-2 text-white disabled:opacity-60">
          {pending ? t.common.saving : t.common.save}
        </button>
        {result && (
          <span role={result.ok ? "status" : "alert"} className={result.ok ? "text-sm text-accent" : "text-sm text-red-700"}>
            {result.text}
          </span>
        )}
      </div>
    </form>
  );
}
