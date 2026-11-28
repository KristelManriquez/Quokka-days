/**
 * Quokka Days — core logic.
 *
 * Pure functions with no DOM or network access, so they can run in the
 * browser (as window.QuokkaCore) and in Node for unit tests.
 *
 * Counting rule used by the app:
 *   - A week with FULL_WEEK_HOURS paid hours or more counts as 7 days
 *     (weekends included).
 *   - A shorter week counts only the days actually worked.
 */
(function (root) {
  "use strict";

  const RULES = Object.freeze({
    targetDays: 88,
    fullWeekHours: 35,
    defaultBreakMinutes: 30,
    autoBreakAfterMinutes: 5 * 60,
    maxShiftMinutes: 16 * 60,
  });

  // ---------- Dates (local time, ISO "YYYY-MM-DD") ----------

  function parseISODate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  /** Monday of the week that contains `date` (ISO weeks start on Monday). */
  function mondayOf(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  function weekStartOf(isoDate) {
    return toISODate(mondayOf(parseISODate(isoDate)));
  }

  function addDays(isoDate, days) {
    const d = parseISODate(isoDate);
    d.setDate(d.getDate() + days);
    return toISODate(d);
  }

  // ---------- Shifts ----------

  /** "HH:MM" (or "HH:MM:SS") → minutes since midnight, or null. */
  function toMinutes(time) {
    if (!time) return null;
    const [h, m] = time.split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  }

  /**
   * Length of a shift in minutes. An end time at or before the start time
   * means the shift finishes the next day (e.g. 22:00 → 06:00 = 8 h).
   */
  function shiftMinutes(startTime, endTime) {
    const start = toMinutes(startTime);
    const end = toMinutes(endTime);
    if (start === null || end === null) return 0;
    const diff = end - start;
    return diff > 0 ? diff : diff + 24 * 60;
  }

  /** Paid minutes: shift length minus the unpaid break. */
  function paidMinutes(shift) {
    const total = shiftMinutes(shift.startTime, shift.endTime);
    return Math.max(0, total - (shift.breakMinutes || 0));
  }

  function suggestBreak(startTime, endTime) {
    return shiftMinutes(startTime, endTime) >= RULES.autoBreakAfterMinutes;
  }

  function endsNextDay(startTime, endTime) {
    const start = toMinutes(startTime);
    const end = toMinutes(endTime);
    return start !== null && end !== null && end <= start;
  }

  // ---------- Weeks and progress ----------

  function creditedDays(paidHours, daysWorked, rules = RULES) {
    if (paidHours >= rules.fullWeekHours) return 7;
    return Math.max(0, Math.min(7, daysWorked));
  }

  /** Summary of the shifts that belong to one week. */
  function summarizeWeek(shifts, rules = RULES) {
    let minutes = 0;
    let daysWorked = 0;
    for (const shift of shifts) {
      const paid = paidMinutes(shift);
      minutes += paid;
      if (paid > 0) daysWorked += 1;
    }
    const paidHours = minutes / 60;
    return {
      paidHours,
      daysWorked,
      creditedDays: creditedDays(paidHours, daysWorked, rules),
      isFullWeek: paidHours >= rules.fullWeekHours,
      hoursShortOfFullWeek: Math.max(0, rules.fullWeekHours - paidHours),
    };
  }

  /** Groups shifts by week (newest first) and totals the whole record. */
  function summarizeProgress(shifts, rules = RULES) {
    const byWeek = new Map();
    for (const shift of shifts) {
      const key = weekStartOf(shift.workDate);
      if (!byWeek.has(key)) byWeek.set(key, []);
      byWeek.get(key).push(shift);
    }

    const weeks = [...byWeek.keys()]
      .sort()
      .reverse()
      .map((weekStart) => ({ weekStart, ...summarizeWeek(byWeek.get(weekStart), rules) }));

    const credited = weeks.reduce((sum, w) => sum + w.creditedDays, 0);
    const paidHours = weeks.reduce((sum, w) => sum + w.paidHours, 0);
    const daysLeft = Math.max(0, rules.targetDays - credited);

    return {
      weeks,
      creditedDays: credited,
      daysLeft,
      fullWeeksLeft: Math.floor(daysLeft / 7),
      extraDaysLeft: daysLeft % 7,
      paidHours,
      isComplete: credited >= rules.targetDays,
    };
  }

  const api = {
    RULES,
    parseISODate,
    toISODate,
    mondayOf,
    weekStartOf,
    addDays,
    toMinutes,
    shiftMinutes,
    paidMinutes,
    suggestBreak,
    endsNextDay,
    creditedDays,
    summarizeWeek,
    summarizeProgress,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QuokkaCore = api;
})(typeof window !== "undefined" ? window : globalThis);
