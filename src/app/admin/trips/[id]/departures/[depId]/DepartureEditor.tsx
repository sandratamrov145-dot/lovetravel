"use client";

import { useState, useTransition } from "react";
import { Field, inputCls, RuText, Section, SmallButton } from "@/components/admin/fields";
import { adminDictionaries, type AdminLocale } from "@/lib/admin/i18n";
import { errorMessage } from "@/lib/admin/errors";
import type { DocDay, DocDayOverride, DocDeparture, DocStay, DocStayOverride } from "@/lib/content/tripDoc";
import type { Currency, FlightDirection } from "@/lib/domain/types";
import type { DepartureInput, FlightInput } from "@/lib/admin/store";
import { saveDepartureAction } from "../../../../actions";

type Ops = Omit<DepartureInput, "priceSingle" | "priceCouple" | "available"> & {
  // Kept as typed text so an empty field means "not set" rather than 0.
  priceSingle: string;
  priceCouple: string;
  available: string;
};

const toMajor = (minor: number | null) => (minor === null ? "" : String(minor / 100));
const toMinor = (major: string) => (major.trim() === "" ? null : Math.round(Number(major) * 100));
const toInt = (s: string) => (s.trim() === "" ? null : Math.max(0, Math.trunc(Number(s))));

export default function DepartureEditor({
  locale,
  tripId,
  depId,
  initial,
  content: initialContent,
  days,
  stays,
  hotels,
}: {
  locale: AdminLocale;
  tripId: string;
  depId: string;
  initial: DepartureInput;
  content: DocDeparture;
  days: DocDay[];
  stays: DocStay[];
  hotels: { id: string; name: string }[];
}) {
  const t = adminDictionaries[locale];
  const [ops, setOps] = useState<Ops>({
    ...initial,
    priceSingle: toMajor(initial.priceSingle),
    priceCouple: toMajor(initial.priceCouple),
    available: initial.available === null ? "" : String(initial.available),
  });
  const [content, setContent] = useState<DocDeparture>(initialContent);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof Ops>(key: K, value: Ops[K]) => setOps((o) => ({ ...o, [key]: value }));

  const dayOv = (dayId: string) => content.dayOverrides?.find((o) => o.dayId === dayId) ?? { dayId };
  const setDayOv = (o: DocDayOverride) =>
    setContent((c) => ({ ...c, dayOverrides: [...(c.dayOverrides ?? []).filter((x) => x.dayId !== o.dayId), o] }));
  const stayOv = (stayId: string) => content.stayOverrides?.find((o) => o.stayId === stayId) ?? { stayId };
  const setStayOv = (o: DocStayOverride) =>
    setContent((c) => ({ ...c, stayOverrides: [...(c.stayOverrides ?? []).filter((x) => x.stayId !== o.stayId), o] }));

  const setFlight = (i: number, patch: Partial<FlightInput>) =>
    set("flights", ops.flights.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  const save = () =>
    start(async () => {
      // Empty override fields mean "same as the trip": drop them so they are not stored or translated.
      const clean = <T extends object>(o: T) =>
        Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined && v !== false)) as T;
      const payload = {
        departure: {
          ...ops,
          priceSingle: toMinor(ops.priceSingle),
          priceCouple: toMinor(ops.priceCouple),
          available: toInt(ops.available),
          flights: ops.flights.map((f) => ({
            ...f,
            airline: f.airline || null,
            flightNumber: f.flightNumber || null,
            departLocal: f.departLocal || null,
            arriveLocal: f.arriveLocal || null,
          })),
        },
        content: {
          note: content.note || undefined,
          baggage: content.baggage,
          dayOverrides: (content.dayOverrides ?? []).map(clean).filter((o) => Object.keys(o).length > 1),
          stayOverrides: (content.stayOverrides ?? []).map(clean).filter((o) => Object.keys(o).length > 1),
        },
      };
      const r = await saveDepartureAction(tripId, depId, payload);
      if (r.ok) {
        setOps((o) => ({ ...o, expectedVersion: o.expectedVersion + 1 }));
        setResult({ ok: true, text: t.common.saved });
      } else {
        setResult({ ok: false, text: errorMessage(t, r.error) });
      }
    });

  const flightRows = (direction: FlightDirection) =>
    ops.flights
      .map((f, i) => ({ f, i }))
      .filter(({ f }) => f.direction === direction)
      .map(({ f, i }) => (
        <div key={i} className="grid gap-2 rounded border border-divider/70 p-3 md:grid-cols-4" dir="ltr">
          <Field label={t.deps.airline}>
            <input value={f.airline ?? ""} onChange={(e) => setFlight(i, { airline: e.target.value })} className={inputCls} />
          </Field>
          <Field label={t.deps.flightNumber}>
            <input value={f.flightNumber ?? ""} onChange={(e) => setFlight(i, { flightNumber: e.target.value.toUpperCase() })} className={inputCls} />
          </Field>
          <Field label={t.deps.from}>
            <input required maxLength={5} value={f.fromAirport} onChange={(e) => setFlight(i, { fromAirport: e.target.value.toUpperCase() })} className={inputCls} />
          </Field>
          <Field label={t.deps.to}>
            <input required maxLength={5} value={f.toAirport} onChange={(e) => setFlight(i, { toAirport: e.target.value.toUpperCase() })} className={inputCls} />
          </Field>
          <Field label={t.deps.departLocal}>
            <input type="datetime-local" value={f.departLocal ?? ""} onChange={(e) => setFlight(i, { departLocal: e.target.value })} className={inputCls} />
          </Field>
          <Field label={t.deps.tz}>
            <input required value={f.departTz} onChange={(e) => setFlight(i, { departTz: e.target.value })} className={inputCls} placeholder="Asia/Jerusalem" />
          </Field>
          <Field label={t.deps.arriveLocal}>
            <input type="datetime-local" value={f.arriveLocal ?? ""} onChange={(e) => setFlight(i, { arriveLocal: e.target.value })} className={inputCls} />
          </Field>
          <Field label={t.deps.tz}>
            <input required value={f.arriveTz} onChange={(e) => setFlight(i, { arriveTz: e.target.value })} className={inputCls} placeholder="Europe/Paris" />
          </Field>
          <div className="md:col-span-4">
            <SmallButton onClick={() => set("flights", ops.flights.filter((_, j) => j !== i))}>✕ {t.common.remove}</SmallButton>
          </div>
        </div>
      ));

  const addFlight = (direction: FlightDirection) =>
    set("flights", [
      ...ops.flights,
      {
        direction,
        airline: "",
        flightNumber: "",
        fromAirport: direction === "outbound" ? "TLV" : "",
        toAirport: direction === "return" ? "TLV" : "",
        departLocal: "",
        departTz: direction === "outbound" ? "Asia/Jerusalem" : "",
        arriveLocal: "",
        arriveTz: direction === "return" ? "Asia/Jerusalem" : "",
      },
    ]);

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <p className="text-sm text-ink/70">{t.deps.liveNote}</p>

      <Section title={t.deps.title}>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ops.published} onChange={(e) => set("published", e.target.checked)} />
          {t.deps.showOnSite}
        </label>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label={t.deps.start}>
            <input type="date" value={ops.startDate ?? ""} onChange={(e) => set("startDate", e.target.value || null)} className={inputCls} />
          </Field>
          <Field label={t.deps.end}>
            <input type="date" value={ops.endDate ?? ""} onChange={(e) => set("endDate", e.target.value || null)} className={inputCls} />
          </Field>
          <Field label={t.deps.currency}>
            <select value={ops.currency} onChange={(e) => set("currency", e.target.value as Currency)} className={inputCls}>
              {(["ILS", "USD", "EUR"] as const).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              ["priceSingle", "showPriceSingle", t.deps.priceSingle],
              ["priceCouple", "showPriceCouple", t.deps.priceCouple],
            ] as const
          ).map(([price, show, label]) => (
            <div key={price} className="grid gap-1">
              <Field label={`${label} (${ops.currency})`}>
                <input type="number" min={0} step="0.01" dir="ltr" value={ops[price]} onChange={(e) => set(price, e.target.value)} className={inputCls} />
              </Field>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={ops[show]} onChange={(e) => set(show, e.target.checked)} />
                {t.deps.showPrice}
              </label>
            </div>
          ))}
        </div>
        <div className="grid gap-1 md:max-w-sm">
          <Field label={t.deps.available} hint={t.deps.availableHint}>
            <input type="number" min={0} dir="ltr" value={ops.available} onChange={(e) => set("available", e.target.value)} className={inputCls} />
          </Field>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={ops.showAvailable} onChange={(e) => set("showAvailable", e.target.checked)} />
            {t.deps.showAvailable}
          </label>
        </div>
      </Section>

      <Section title={t.deps.flights}>
        {(["outbound", "return"] as const).map((dir) => (
          <div key={dir} className="grid gap-2">
            <h3 className="text-sm font-semibold">{t.deps[dir]}</h3>
            {flightRows(dir)}
            <div>
              <SmallButton onClick={() => addFlight(dir)}>+ {t.deps.addFlight}</SmallButton>
            </div>
            <Field label={`${t.deps.baggage} · ${t.deps[dir]}`}>
              <RuText
                value={content.baggage?.[dir] ?? ""}
                onChange={(v) => setContent((c) => ({ ...c, baggage: { ...c.baggage, [dir]: v || undefined } }))}
              />
            </Field>
          </div>
        ))}
      </Section>

      <Section title={t.deps.note}>
        <RuText rows={2} value={content.note ?? ""} onChange={(v) => setContent((c) => ({ ...c, note: v }))} />
      </Section>

      {days.length > 0 && (
        <Section title={t.deps.dayOverrides}>
          {days.map((day, i) => {
            const o = dayOv(day.id);
            return (
              <details key={day.id} className="rounded border border-divider/70 p-3" open={Boolean(o.hidden || o.destination || o.highlight || o.body)}>
                <summary className="cursor-pointer text-sm font-medium">
                  {t.editor.day(i + 1)} · <bdi lang="ru">{day.destination}</bdi>
                </summary>
                <div className="mt-2 grid gap-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(o.hidden)} onChange={(e) => setDayOv({ ...o, hidden: e.target.checked })} />
                    {t.deps.hideDay}
                  </label>
                  <Field label={t.editor.destination}>
                    <RuText value={o.destination ?? ""} placeholder={day.destination} onChange={(v) => setDayOv({ ...o, destination: v })} />
                  </Field>
                  <Field label={t.editor.highlight}>
                    <RuText value={o.highlight ?? ""} placeholder={day.highlight} onChange={(v) => setDayOv({ ...o, highlight: v })} />
                  </Field>
                  <Field label={t.editor.body} hint={t.common.inherit}>
                    <RuText rows={2} value={o.body ?? ""} onChange={(v) => setDayOv({ ...o, body: v })} />
                  </Field>
                </div>
              </details>
            );
          })}
        </Section>
      )}

      {stays.length > 0 && (
        <Section title={t.deps.stayOverrides}>
          {stays.map((stay) => {
            const o = stayOv(stay.id);
            const base = hotels.find((h) => h.id === stay.hotelId)?.name ?? "";
            return (
              <div key={stay.id} className="grid items-end gap-2 rounded border border-divider/70 p-3 md:grid-cols-[2fr_2fr_6rem_auto]">
                <Field label={t.editor.hotel}>
                  <select value={o.hotelId ?? ""} onChange={(e) => setStayOv({ ...o, hotelId: e.target.value || undefined })} className={inputCls}>
                    <option value="">
                      {t.common.inherit}: {base}
                    </option>
                    {hotels.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.editor.town}>
                  <RuText value={o.town ?? ""} placeholder={stay.town} onChange={(v) => setStayOv({ ...o, town: v })} />
                </Field>
                <Field label={t.editor.nights}>
                  <input
                    type="number"
                    min={1}
                    placeholder={String(stay.nights)}
                    value={o.nights ?? ""}
                    onChange={(e) => setStayOv({ ...o, nights: e.target.value ? Math.max(1, Number(e.target.value)) : undefined })}
                    className={inputCls}
                  />
                </Field>
                <label className="flex items-center gap-2 pb-2 text-xs">
                  <input type="checkbox" checked={Boolean(o.hidden)} onChange={(e) => setStayOv({ ...o, hidden: e.target.checked })} />
                  {t.deps.hideStay}
                </label>
              </div>
            );
          })}
        </Section>
      )}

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
