import { describe, expect, it } from "vitest";
import { statusNotes } from "@/trip/route-status.helpers";

const t = (key: string) => key;
const idle = { loading: false, failed: false, retry: () => {} };

describe("statusNotes", () => {
  it("tells what loads or failed in the order the trip is built, a retry only where it can help", () => {
    const notes = statusNotes(
      {
        towns: { ...idle, failed: true, retry: null },
        forecast: { ...idle, loading: true },
        heights: { ...idle, failed: true },
      },
      t,
    );
    expect(notes.map(({ id, loading, text }) => ({ id, loading, text }))).toEqual([
      { id: "towns", loading: false, text: "trip.townsFailed" },
      { id: "forecast", loading: true, text: "trip.loadingForecast" },
      { id: "heights", loading: false, text: "trip.heightsFailed" },
    ]);
    expect(notes.map((note) => note.retry !== null)).toEqual([false, false, true]);
    expect(
      statusNotes({ towns: { ...idle, retry: null }, forecast: idle, heights: idle }, t),
    ).toEqual([]);
  });
});
