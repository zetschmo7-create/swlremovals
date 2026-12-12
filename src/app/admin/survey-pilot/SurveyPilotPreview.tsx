"use client";

import { useState } from "react";
import { SurveyPilotFollowUp } from "@/components/quote/SurveyPilotFollowUp";
import { formatSurveySlot, type SurveySlot, type SurveySlotLookup } from "@/lib/survey-pilot";

type Scenario = "available" | "empty" | "error" | "timeout";

export function SurveyPilotPreview({ fixtureSlots }: { fixtureSlots: SurveySlot[] }) {
  const [scenario, setScenario] = useState<Scenario>("available");
  const [selection, setSelection] = useState<SurveySlot | null>(null);

  const lookupSlots: SurveySlotLookup = async ({ signal }) => {
    if (scenario === "available") return { slots: fixtureSlots };
    if (scenario === "empty") return { slots: [] };
    if (scenario === "error") throw new Error("Simulated availability failure");
    return new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true })
    );
  };

  return (
    <main id="main-content" className="mx-auto max-w-xl p-4 sm:py-10">
      <section className="mb-4 rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm">
        <h1 className="text-lg font-semibold">SWL survey follow-up · staff preview</h1>
        <p className="my-2 text-slate-300">Synthetic dates only. This screen does not submit enquiries, send messages or book anything. The fallback links open the real SWL phone and WhatsApp.</p>
        <label htmlFor="pilot-scenario" className="mr-2">Preview scenario</label>
        <select
          id="pilot-scenario"
          value={scenario}
          onChange={(event) => {
            setSelection(null);
            setScenario(event.target.value as Scenario);
          }}
          className="rounded border border-slate-600 bg-slate-900 px-2 py-1"
        >
          <option value="available">Available slots</option>
          <option value="empty">No slots</option>
          <option value="error">Lookup error</option>
          <option value="timeout">Timeout</option>
        </select>
        <p role="status" className="mt-2 text-slate-200">
          {selection && `Preview selection: ${formatSurveySlot(selection)}. Nothing was booked.`}
        </p>
      </section>
      <SurveyPilotFollowUp
        key={scenario}
        lookupSlots={lookupSlots}
        onSelectSlot={setSelection}
      />
    </main>
  );
}
