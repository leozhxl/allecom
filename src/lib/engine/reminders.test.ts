import { describe, expect, it } from "vitest";
import { entryReminderDue, exitReminderDue, vacationSoon } from "./reminders";

const at = (h: string) => new Date(`2026-03-02T${h}:00Z`);

describe("lembretes", () => {
  it("entrada", () => {
    expect(entryReminderDue(at("11:00"), at("11:15"), 0)).toBe(true);
    expect(entryReminderDue(at("11:00"), at("11:05"), 0)).toBe(false);
    expect(entryReminderDue(at("11:00"), at("11:15"), 1)).toBe(false);
    expect(entryReminderDue(undefined, at("11:15"), 0)).toBe(false); // folga
  });
  it("saída com jornada aberta", () => {
    expect(exitReminderDue(at("20:00"), at("20:45"), 3)).toBe(true);
    expect(exitReminderDue(at("20:00"), at("20:45"), 4)).toBe(false);
  });
  it("férias em 7 dias", () => {
    expect(vacationSoon("2026-03-09", "2026-03-02")).toBe(true);
    expect(vacationSoon("2026-03-10", "2026-03-02")).toBe(false);
  });
});
