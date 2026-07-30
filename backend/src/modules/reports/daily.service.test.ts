import { describe, expect, it } from "vitest";
import { calculateStreakMetrics, dateForInstant } from "./daily.service.js";

describe("calculateStreakMetrics", () => {
  it("calcula racha actual y mejor sobre días consecutivos", () => {
    expect(
      calculateStreakMetrics(
        [
          { date: "2026-07-25", status: "completed" },
          { date: "2026-07-26", status: "completed" },
          { date: "2026-07-27", status: "incomplete" },
          { date: "2026-07-28", status: "completed" },
          { date: "2026-07-29", status: "completed" }
        ],
        "2026-07-29"
      )
    ).toEqual({ current: 2, best: 2, lastCompletedDate: "2026-07-29" });
  });

  it("no presenta una racha antigua como racha actual", () => {
    const result = calculateStreakMetrics(
      [
        { date: "2026-07-01", status: "completed" },
        { date: "2026-07-02", status: "completed" }
      ],
      "2026-07-29"
    );
    expect(result.current).toBe(0);
    expect(result.best).toBe(2);
  });

  it("corta la racha ante días sin registro", () => {
    const result = calculateStreakMetrics(
      [
        { date: "2026-07-27", status: "completed" },
        { date: "2026-07-28", status: "no_records" },
        { date: "2026-07-29", status: "completed" }
      ],
      "2026-07-29"
    );
    expect(result.current).toBe(1);
    expect(result.best).toBe(1);
  });

  it("respeta el cambio de día de Argentina respecto de UTC", () => {
    const beforeMidnightArgentina = new Date("2026-07-30T02:59:59.999Z");
    const midnightArgentina = new Date("2026-07-30T03:00:00.000Z");

    expect(dateForInstant(beforeMidnightArgentina, "America/Argentina/Buenos_Aires")).toBe(
      "2026-07-29"
    );
    expect(dateForInstant(midnightArgentina, "America/Argentina/Buenos_Aires")).toBe(
      "2026-07-30"
    );
    expect(dateForInstant(beforeMidnightArgentina, "UTC")).toBe("2026-07-30");
  });
});
