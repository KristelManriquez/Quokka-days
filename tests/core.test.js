// Unit tests for the counting logic. Run with: npm test  (Node 18+, no dependencies)
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../js/core.js");

const shift = (workDate, startTime, endTime, breakMinutes = 0) => ({ workDate, startTime, endTime, breakMinutes });

test("shiftMinutes handles normal and overnight shifts", () => {
  assert.equal(core.shiftMinutes("07:00", "15:30"), 510);
  assert.equal(core.shiftMinutes("22:00", "06:00"), 480);
  assert.equal(core.shiftMinutes("", "06:00"), 0);
});

test("paidMinutes subtracts the unpaid break", () => {
  assert.equal(core.paidMinutes(shift("2026-11-23", "07:00", "15:30", 30)), 480);
  assert.equal(core.paidMinutes(shift("2026-11-23", "09:00", "13:00")), 240);
});

test("suggestBreak only for shifts of 5 hours or more", () => {
  assert.equal(core.suggestBreak("09:00", "13:00"), false);
  assert.equal(core.suggestBreak("09:00", "14:00"), true);
});

test("a week with 35+ paid hours counts as 7 days", () => {
  const week = ["16", "17", "18", "19", "20"].map((d) => shift(`2026-11-${d}`, "07:00", "15:00", 30));
  const summary = core.summarizeWeek(week);
  assert.equal(summary.paidHours, 37.5);
  assert.equal(summary.daysWorked, 5);
  assert.equal(summary.creditedDays, 7);
  assert.equal(summary.isFullWeek, true);
});

test("a short week counts only the days worked", () => {
  const week = [shift("2026-11-23", "07:00", "15:30", 30), shift("2026-11-24", "09:00", "13:00")];
  const summary = core.summarizeWeek(week);
  assert.equal(summary.creditedDays, 2);
  assert.equal(summary.hoursShortOfFullWeek, 23);
});

test("summarizeProgress groups by ISO week and totals", () => {
  const shifts = [
    ...["16", "17", "18", "19", "20"].map((d) => shift(`2026-11-${d}`, "07:00", "15:00", 30)),
    shift("2026-11-23", "07:00", "15:30", 30),
    shift("2026-11-29", "09:00", "13:00"), // Sunday, same week as the 23rd
  ];
  const progress = core.summarizeProgress(shifts);
  assert.deepEqual(progress.weeks.map((w) => w.weekStart), ["2026-11-23", "2026-11-16"]);
  assert.equal(progress.creditedDays, 9);
  assert.equal(progress.daysLeft, 79);
  assert.equal(progress.fullWeeksLeft, 11);
  assert.equal(progress.extraDaysLeft, 2);
});

test("weekStartOf returns the Monday", () => {
  assert.equal(core.weekStartOf("2026-11-29"), "2026-11-23");
  assert.equal(core.weekStartOf("2026-11-23"), "2026-11-23");
});
