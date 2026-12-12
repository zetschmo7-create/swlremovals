"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { PHONE, PHONE_HREF } from "@/lib/constants";
import { BEDROOM_OPTIONS, ENQUIRY_SURVEY_WHATSAPP_HREF } from "@/lib/enquiry";
import {
  formatSurveySlot,
  nextSurveySlots,
  qualifiesForSurveySlots,
  type SurveySlot,
  type SurveySlotLookup,
} from "@/lib/survey-pilot";

type Result =
  | { kind: "initial" | "loading" | "ineligible" | "empty" | "unavailable" }
  | { kind: "available"; slots: SurveySlot[] };

type PendingLookup = {
  controller: AbortController;
  timeout?: ReturnType<typeof setTimeout>;
};

const unavailableMessage = "We couldn’t check online survey times. Please WhatsApp or call us below.";
const fieldClass =
  "w-full rounded-lg border border-[#c7d1c8] bg-white px-3 py-2.5 text-sm text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";
const actionClass =
  "inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";

type Props = {
  lookupSlots: SurveySlotLookup;
  /** Selection only: the caller must explicitly implement any booking. Omit for read-only options. */
  onSelectSlot?: (slot: SurveySlot) => void;
  /** Use the bedroom count already collected in the enquiry when available. */
  initialBedrooms?: number;
  timeoutMs?: number;
};

export function SurveyPilotFollowUp({
  lookupSlots,
  onSelectSlot,
  initialBedrooms,
  timeoutMs = 2_200,
}: Props) {
  const id = useId();
  const [bedrooms, setBedrooms] = useState(() =>
    typeof initialBedrooms === "number" && Number.isSafeInteger(initialBedrooms) && initialBedrooms >= 0
      ? String(Math.min(initialBedrooms, 5))
      : ""
  );
  const [fullHouse, setFullHouse] = useState("");
  const [result, setResult] = useState<Result>({ kind: "initial" });
  const pending = useRef<PendingLookup | null>(null);

  const cancelLookup = useCallback(() => {
    if (!pending.current) return;
    const request = pending.current;
    pending.current = null;
    clearTimeout(request.timeout);
    request.controller.abort();
  }, []);
  useEffect(() => cancelLookup, [cancelLookup]);

  function resetResult() {
    cancelLookup();
    setResult({ kind: "initial" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bedrooms || !fullHouse || pending.current) return;
    const answers = { bedrooms: Number(bedrooms), fullHouse: fullHouse === "yes" };
    if (!qualifiesForSurveySlots(answers)) {
      setResult({ kind: "ineligible" });
      return;
    }

    const request: PendingLookup = { controller: new AbortController() };
    pending.current = request;
    setResult({ kind: "loading" });
    request.timeout = setTimeout(() => {
      if (pending.current !== request) return;
      cancelLookup();
      setResult({ kind: "unavailable" });
    }, timeoutMs);

    try {
      const response = await lookupSlots({ ...answers, signal: request.controller.signal });
      if (pending.current !== request) return;
      if (!Array.isArray(response.slots)) {
        setResult({ kind: "unavailable" });
        return;
      }
      const slots = nextSurveySlots(response.slots);
      setResult(slots.length ? { kind: "available", slots } : { kind: "empty" });
    } catch {
      if (pending.current === request) setResult({ kind: "unavailable" });
    } finally {
      if (pending.current === request) {
        clearTimeout(request.timeout);
        pending.current = null;
      }
    }
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="mx-auto max-w-xl rounded-2xl border border-[#e0e7e1] bg-white p-5 text-left text-charcoal shadow-sm sm:p-7"
    >
      <h2 id={`${id}-title`} className="font-display text-xl font-semibold sm:text-2xl">
        Thank you, we&apos;ve received your enquiry.
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-charcoal-light">
        Our South West London Removals team will be in touch about your move. If you&apos;d
        like a free, no-obligation home survey, you can check for times below.
      </p>

      <div className="mt-4">
        <p className="text-sm font-semibold">Prefer to speak to us?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <a
            href={ENQUIRY_SURVEY_WHATSAPP_HREF}
            target="_blank"
            rel="noopener noreferrer"
            className={`${actionClass} border border-green-800 text-green-900 hover:bg-green-50`}
          >
            WhatsApp South West London Removals
          </a>
          <a href={PHONE_HREF} className={`${actionClass} border border-[#c7d1c8] text-charcoal hover:bg-[#f5f8f5]`}>
            Call {PHONE}
          </a>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="my-5 grid gap-4 rounded-xl bg-[#f5f8f5] p-4">
        <div>
          <label htmlFor={`${id}-bedrooms`} className="mb-1.5 block text-sm font-semibold">
            How many bedrooms are in the home you&apos;re moving from?
          </label>
          <select
            id={`${id}-bedrooms`}
            name="bedrooms"
            required
            value={bedrooms}
            onChange={(event) => {
              resetResult();
              setBedrooms(event.target.value);
            }}
            className={fieldClass}
          >
            <option value="">Select bedrooms</option>
            {BEDROOM_OPTIONS.map((label) => (
              <option key={label} value={label === "Studio" ? "0" : label.replace("+", "")}>{label}</option>
            ))}
          </select>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">Are you moving the contents of the whole home?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {["yes", "no"].map((answer) => (
              <label key={answer} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#c7d1c8] bg-white px-4 text-sm capitalize">
                <input
                  type="radio"
                  name={`${id}-full-house`}
                  value={answer}
                  checked={fullHouse === answer}
                  required
                  onChange={(event) => {
                    resetResult();
                    setFullHouse(event.target.value);
                  }}
                  className="accent-green-800"
                />
                {answer}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="submit"
          disabled={result.kind === "loading"}
          className={`${actionClass} w-full bg-green-800 text-white hover:bg-green-900 disabled:opacity-60 sm:w-fit`}
        >
          {result.kind === "loading" ? "Checking survey times…" : "Show survey times"}
        </button>
      </form>

      <div aria-live="polite" aria-atomic="true">
        {result.kind === "loading" && <p className="text-sm">Checking available times…</p>}
        {result.kind === "ineligible" && (
          <p className="text-sm">Online slots are offered for full moves from homes with three or more bedrooms. Please contact us for the best option for your move.</p>
        )}
        {result.kind === "empty" && (
          <p className="text-sm">No survey times are showing online right now. Please contact us and we&apos;ll check other options.</p>
        )}
        {result.kind === "unavailable" && <p className="text-sm">{unavailableMessage}</p>}
        {result.kind === "available" && (
          <>
            <p className="text-sm font-semibold">Home survey times (UK time)</p>
            <ul className="mt-2 grid gap-2">
              {result.slots.map((slot) => (
                <li key={slot.startAt}>
                  {onSelectSlot ? (
                    <button
                      type="button"
                      onClick={() => onSelectSlot(slot)}
                      className={`${actionClass} w-full border border-green-800 text-green-900 hover:bg-green-50`}
                    >
                      {formatSurveySlot(slot)}
                    </button>
                  ) : <p className="rounded-lg border border-[#e0e7e1] px-4 py-2.5 text-sm">{formatSurveySlot(slot)}</p>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-charcoal-light">A time isn&apos;t booked until you receive confirmation.</p>
          </>
        )}
      </div>
    </section>
  );
}
