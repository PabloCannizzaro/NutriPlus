import { describe, expect, it } from "vitest";
import { recordStatus, dateForInstant } from "./daily.service.js";

describe("registro diario", () => {
  it.each([[0, "no_records"], [1, "recorded"], [12, "recorded"]] as const)(
    "%i comidas se clasifican sin evaluar calorías", (count, status) => {
      expect(recordStatus(count)).toBe(status);
    }
  );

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
