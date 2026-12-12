import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SurveyPilotFollowUp } from "../components/quote/SurveyPilotFollowUp";
import { EnquiryQuoteForm } from "../components/quote/EnquiryQuoteForm";
import { formatSurveySlot, nextSurveySlots, qualifiesForSurveySlots } from "./survey-pilot";

const now = Date.parse("2030-06-01T08:00:00Z");

test("only a 3+ bedroom full-house move is eligible", () => {
  for (const bedrooms of [0, 1, 2, 2.9, NaN, Infinity, -1]) {
    assert.equal(qualifiesForSurveySlots({ bedrooms, fullHouse: true }), false);
  }
  for (const bedrooms of [3, 4, 5]) {
    assert.equal(qualifiesForSurveySlots({ bedrooms, fullHouse: false }), false);
    assert.equal(qualifiesForSurveySlots({ bedrooms, fullHouse: true }), true);
  }
});

test("availability excludes stale, malformed, invalid, and duplicate slots, then limits to three", () => {
  const good = [16, 15, 13, 10].map((hour) => ({
    startAt: `2030-06-01T${hour}:00:00.000Z`,
    endAt: `2030-06-01T${hour}:45:00.000Z`,
  }));
  const inputs = [
    ...good,
    { startAt: "2030-06-01T11:00:00+01:00", endAt: "2030-06-01T11:45:00+01:00" },
    { startAt: "2030-06-01T09:00:00Z", endAt: "2030-06-01T08:59:00Z" },
    { startAt: "2030-06-01T08:00:00Z", endAt: "2030-06-01T08:45:00Z" },
    { startAt: "2030-06-01T09:00:00", endAt: "2030-06-01T09:45:00" },
    { startAt: "not a date", endAt: "2030-06-01T09:45:00" },
    null,
  ];
  assert.deepEqual(nextSurveySlots(inputs, now), [good[3], good[2], good[1]]);
  assert.deepEqual(nextSurveySlots({ unexpected: true }, now), []);
});

test("labels use UK local time (including summer time and an overnight slot)", () => {
  assert.equal(
    formatSurveySlot({ startAt: "2030-06-01T10:00:00Z", endAt: "2030-06-01T10:45:00Z" }),
    "Sat 1 Jun, 11:00 to 11:45"
  );
  assert.equal(
    formatSurveySlot({ startAt: "2030-06-01T22:45:00Z", endAt: "2030-06-02T00:00:00Z" }),
    "Sat 1 Jun, 23:45 to Sun 2 Jun, 01:00"
  );
});

test("preview renders the two questions and SWL fallbacks before any availability lookup", () => {
  let called = false;
  const html = renderToStaticMarkup(createElement(SurveyPilotFollowUp, {
    lookupSlots: async () => { called = true; return { slots: [] }; },
    initialBedrooms: 7,
  }));
  assert.equal(called, false);
  assert.match(html, /name="bedrooms" required/);
  assert.match(html, /<option value="5" selected="">5\+<\/option>/);
  assert.match(html, /type="radio"[^>]*value="yes"/);
  assert.match(html, /type="radio"[^>]*value="no"/);
  assert.match(html, /href="https:\/\/wa\.me\/447522908555\?/);
  assert.match(html, /href="tel:\+442080805865"/);
  assert.doesNotMatch(html, /Home survey times \(UK time\)/);
});

test("public page and modal do not render the preview experience", () => {
  for (const variant of ["page", "modal"] as const) {
    const html = renderToStaticMarkup(createElement(EnquiryQuoteForm, { variant }));
    assert.doesNotMatch(html, /Show survey times|Preview scenario|full-house/);
  }
});
