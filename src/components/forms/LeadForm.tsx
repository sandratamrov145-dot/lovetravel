"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { submitLead, type LeadFormState } from "@/app/[lang]/leadActions";
import type { Dictionary, Locale } from "@/lib/i18n";
import type { PublicLeadKind } from "@/lib/leads/validate";

type Labels = Dictionary["forms"];

export interface LeadFormProps {
  lang: Locale;
  labels: Labels;
  kind: PublicLeadKind;
  tripId?: string;
  /** A fixed departure (contact form for an open date). */
  departureId?: string;
  /** Waiting list: the full departures to choose from, and the one preselected. */
  departureOptions?: { id: string; label: string }[];
  defaultDepartureId?: string;
  defaultPartySize?: number;
  search?: { destination?: string; from?: string; to?: string; party?: number };
  showMessage?: boolean;
  showChannel?: boolean;
  /** Admin preview: shown exactly as visitors see it, but cannot be sent. */
  disabled?: boolean;
}

const inputCls =
  "w-full rounded border border-divider bg-white px-3 py-2 aria-[invalid=true]:border-red-700 focus-visible:outline-2 focus-visible:outline-action";

export default function LeadForm(props: LeadFormProps) {
  const { lang, labels: t, kind } = props;
  const [state, action, pending] = useActionState<LeadFormState, FormData>(submitLead, null);
  const id = useId();
  const doneRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (state?.status === "ok") doneRef.current?.focus();
    else if (state?.status === "error") summaryRef.current?.focus();
  }, [state]);

  if (state?.status === "ok") {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="rounded-lg bg-accent/10 p-4 outline-none">
        <p className="font-semibold">{t.thanksTitle}</p>
        {state.lines.length > 0 && (
          <ul className="mt-2 list-disc ps-5 text-sm">
            {state.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-sm">{state.emailSent ? `${t.emailCopy} ` : ""}{t.contactSoon}</p>
      </div>
    );
  }

  const errors = state?.status === "error" ? state.errors : {};
  // After an error React resets the form; these defaults bring back what the visitor typed.
  const values: Record<string, string> = state?.status === "error" ? state.values : {};
  const wasSent = state?.status === "error";
  const err = (field: string) => (errors[field] ? t.errors[errors[field]!] : null);
  const fid = (field: string) => `${id}-${field}`;
  const described = (field: string, hint?: boolean) =>
    [errors[field] ? `${fid(field)}-err` : null, hint ? `${fid(field)}-hint` : null].filter(Boolean).join(" ") || undefined;
  const errorText = (field: string) =>
    err(field) ? (
      <span id={`${fid(field)}-err`} className="text-sm text-red-800">
        {err(field)}
      </span>
    ) : null;

  const req = (
    <span className="text-red-800" aria-hidden="true">
      {" "}*
    </span>
  );

  return (
    <form action={action} noValidate className="grid gap-4">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="kind" value={kind} />
      {props.tripId && <input type="hidden" name="tripId" value={props.tripId} />}
      {props.departureId && <input type="hidden" name="departureId" value={props.departureId} />}
      {props.search?.destination && <input type="hidden" name="searchDestination" value={props.search.destination} />}
      {props.search?.from && <input type="hidden" name="searchFrom" value={props.search.from} />}
      {props.search?.to && <input type="hidden" name="searchTo" value={props.search.to} />}
      {props.search?.party && <input type="hidden" name="searchParty" value={props.search.party} />}
      {/* Honeypot for bots: hidden from people and assistive technology. */}
      <div aria-hidden="true" className="absolute -start-[9999px] h-px w-px overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {state?.status === "error" && (
        <p ref={summaryRef} tabIndex={-1} role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800 outline-none">
          {t.errors[state.formError ?? "check"]}
        </p>
      )}

      <fieldset disabled={props.disabled || pending} className="grid gap-4 disabled:opacity-80">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1" htmlFor={fid("fullName")}>
            <span className="font-medium">
              {t.fullName}
              {req}
            </span>
            <input
              id={fid("fullName")}
              name="fullName"
              defaultValue={values.fullName}
              required
              autoComplete="name"
              maxLength={120}
              aria-invalid={!!errors.fullName}
              aria-describedby={described("fullName")}
              className={inputCls}
            />
            {errorText("fullName")}
          </label>
          <label className="grid gap-1" htmlFor={fid("phone")}>
            <span className="font-medium">
              {t.phone}
              {req}
            </span>
            <input
              id={fid("phone")}
              name="phone"
              defaultValue={values.phone}
              type="tel"
              dir="ltr"
              required
              autoComplete="tel"
              aria-invalid={!!errors.phone}
              aria-describedby={described("phone")}
              className={`${inputCls} text-start`}
            />
            {errorText("phone")}
          </label>
        </div>

        <label className="grid gap-1" htmlFor={fid("email")}>
          <span className="font-medium">{t.email}</span>
          <input
            id={fid("email")}
            name="email"
            defaultValue={values.email}
            type="email"
            dir="ltr"
            autoComplete="email"
            aria-invalid={!!errors.email}
            aria-describedby={described("email", true)}
            className={`${inputCls} text-start`}
          />
          <span id={`${fid("email")}-hint`} className="text-sm text-ink/70">
            {t.emailHint}
          </span>
          {errorText("email")}
        </label>

        {props.showChannel && (
          <fieldset className="grid gap-1">
            <legend className="mb-1 font-medium">{t.channel}</legend>
            <div className="flex flex-wrap gap-4">
              {(["whatsapp", "phone", "email"] as const).map((c) => (
                <label key={c} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="preferredChannel"
                    value={c}
                    defaultChecked={values.preferredChannel ? values.preferredChannel === c : c === "whatsapp"}
                  />
                  {t.channels[c]}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {kind === "waitlist" && (
          <>
            <label className="grid gap-1 sm:max-w-xs" htmlFor={fid("partySize")}>
              <span className="font-medium">
                {t.partySize}
                {req}
              </span>
              <input
                id={fid("partySize")}
                name="partySize"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                defaultValue={values.partySize ?? props.defaultPartySize ?? 1}
                aria-invalid={!!errors.partySize}
                aria-describedby={described("partySize")}
                className={inputCls}
              />
              {errorText("partySize")}
            </label>

            <fieldset className="grid gap-2" aria-describedby={errors.request ? `${fid("request")}-err` : undefined}>
              <legend className="mb-1 font-medium">
                {t.requestLegend}
                {req}
              </legend>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="wantsThisDeparture"
                  defaultChecked={wasSent ? values.wantsThisDeparture === "on" : !!props.defaultDepartureId}
                />
                {t.wantsThis}
              </label>
              {(props.departureOptions?.length ?? 0) > 0 && (
                <label className="grid gap-1 ps-6" htmlFor={fid("departureId")}>
                  <span className="text-sm">{t.departure}</span>
                  <select
                    id={fid("departureId")}
                    name="departureId"
                    defaultValue={values.departureId ?? props.defaultDepartureId ?? ""}
                    aria-invalid={!!errors.departureId}
                    aria-describedby={described("departureId")}
                    className={inputCls}
                  >
                    <option value="">{t.chooseDeparture}</option>
                    {props.departureOptions!.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {errorText("departureId")}
                </label>
              )}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="wantsNextDeparture"
                  defaultChecked={wasSent ? values.wantsNextDeparture === "on" : !props.defaultDepartureId}
                />
                {t.wantsNext}
              </label>
              {errorText("request")}
            </fieldset>
          </>
        )}

        {props.showMessage && (
          <label className="grid gap-1" htmlFor={fid("message")}>
            <span className="font-medium">{t.message}</span>
            <textarea
              id={fid("message")}
              name="message"
              defaultValue={values.message}
              rows={4}
              maxLength={4000}
              aria-invalid={!!errors.message}
              aria-describedby={described("message")}
              className={inputCls}
            />
            {errorText("message")}
          </label>
        )}

        <div>
          <button
            type="submit"
            className="rounded-md bg-action px-5 py-2.5 text-white hover:bg-action/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {pending ? t.sending : t.submit}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
