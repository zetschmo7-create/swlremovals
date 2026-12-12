import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SurveyPilotPreview } from "./SurveyPilotPreview";
import { getJarvisSession } from "@/lib/jarvis/auth";
import type { SurveySlot } from "@/lib/survey-pilot";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff preview | SWL survey follow-up",
  robots: { index: false, follow: false },
};

function createFixtureSlots(): SurveySlot[] {
  const now = Date.now();
  return [1, 2, 3, 4].map((days) => {
    const start = new Date(now + days * 86_400_000);
    start.setUTCHours(10, 0, 0, 0);
    return {
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + 45 * 60_000).toISOString(),
    };
  });
}

export default async function SurveyPilotPage() {
  if (
    process.env.VERCEL_ENV === "production" ||
    process.env.SWL_SURVEY_PILOT_PREVIEW !== "1" ||
    !(await getJarvisSession())
  ) {
    notFound();
  }

  // Construct synthetic data only after staff verification. Nothing reads the live calendar.
  return <SurveyPilotPreview fixtureSlots={createFixtureSlots()} />;
}
