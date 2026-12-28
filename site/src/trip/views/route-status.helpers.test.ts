import { describe, expect, it } from "vitest";
import { notesForView, statusNotes } from "@/trip/views/route-status.helpers";

const t = (key: string) => key;
const retry = () => {};
const idle = { status: "idle" as const, retry };
const loading = { status: "loading" as const, retry };
const failed = (error: string) => ({ status: "failed" as const, error, retry });

describe("statusNotes", () => {
  it("tells what loads or failed in the order the trip is built, a retry only where it can help", () => {
    const notes = statusNotes(
      {
        towns: failed("invalid"),
        forecast: loading,
        heights: failed("unavailable"),
      },
      t,
    );
    expect(notes.map(({ id, loading, text }) => ({ id, loading, text }))).toEqual([
      { id: "towns", loading: false, text: "trip.townsFailed" },
      { id: "forecast", loading: true, text: "trip.loadingForecast" },
      { id: "heights", loading: false, text: "trip.heightsFailed" },
    ]);
    expect(notes.map((note) => note.retry !== null)).toEqual([false, false, true]);
    expect(statusNotes({ towns: failed("unavailable"), forecast: idle, heights: idle }, t)).toEqual(
      [{ id: "towns", loading: false, text: "trip.townsFailed", retry }],
    );
    expect(statusNotes({ towns: idle, forecast: idle, heights: idle }, t)).toEqual([]);
  });

  it("leaves the route's forecast and heights out of the Compare tab's notes", () => {
    const notes = statusNotes(
      {
        towns: loading,
        forecast: failed("unavailable"),
        heights: loading,
      },
      t,
    );
    expect(notesForView(notes, "compare").map((note) => note.id)).toEqual(["towns"]);
    expect(notesForView(notes, "graphs")).toEqual(notes);
  });
});
