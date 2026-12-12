export type SurveyAnswers = { bedrooms: number; fullHouse: boolean };
export type SurveySlot = { startAt: string; endAt: string };
export type SurveySlotLookup = (
  request: SurveyAnswers & { signal: AbortSignal }
) => Promise<{ slots: SurveySlot[] }>;

const LONDON = "Europe/London";
const explicitTimezoneTimestamp =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
const day = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: LONDON,
});
const dateKey = new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeZone: LONDON });
const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: LONDON,
});

export function qualifiesForSurveySlots({ bedrooms, fullHouse }: SurveyAnswers): boolean {
  return Number.isSafeInteger(bedrooms) && bedrooms >= 3 && fullHouse === true;
}

/** The backend remains responsible for live availability and booking. */
export function nextSurveySlots(slots: unknown, now = Date.now()): SurveySlot[] {
  if (!Array.isArray(slots)) return [];
  return slots
    .flatMap((slot: unknown) => {
      if (!slot || typeof slot !== "object" || !("startAt" in slot) || !("endAt" in slot)) {
        return [];
      }
      const { startAt, endAt } = slot;
      if (
        typeof startAt !== "string" ||
        typeof endAt !== "string" ||
        !explicitTimezoneTimestamp.test(startAt) ||
        !explicitTimezoneTimestamp.test(endAt)
      ) {
        return [];
      }
      const start = Date.parse(startAt);
      const end = Date.parse(endAt);
      return Number.isFinite(start) && Number.isFinite(end) && start > now && end > start
        ? [{ startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() }]
        : [];
    })
    .sort((a, b) => a.startAt.localeCompare(b.startAt) || a.endAt.localeCompare(b.endAt))
    .filter((slot, index, sorted) => index === 0 || sorted[index - 1]?.startAt !== slot.startAt)
    .slice(0, 3);
}

export function formatSurveySlot(slot: SurveySlot): string {
  const start = new Date(slot.startAt);
  const end = new Date(slot.endAt);
  const sameDay = dateKey.format(start) === dateKey.format(end);
  return sameDay
    ? `${day.format(start)}, ${time.format(start)} to ${time.format(end)}`
    : `${day.format(start)}, ${time.format(start)} to ${day.format(end)}, ${time.format(end)}`;
}
