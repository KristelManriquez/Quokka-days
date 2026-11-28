/**
 * Quokka Days — UI and data access.
 * Depends on: window.QuokkaCore (core.js), window.STRINGS, window.MESSAGES, window.APP_CONFIG,
 * and the Supabase UMD build (window.supabase) when configured.
 */
(function () {
  "use strict";

  const core = window.QuokkaCore;
  const { RULES } = core;
  const t = window.STRINGS;
  const MESSAGES = window.MESSAGES || [];
  const MESSAGE_INTERVAL_MS = 15000;
  const $ = (id) => document.getElementById(id);

  // ---------- Formatting ----------

  const formatNumber = (n) => (Math.round(n * 100) / 100).toString().replace(".", ",");

  function formatDay(date) {
    return `${date.getDate()} ${t.months[date.getMonth()]}`;
  }

  function formatWeekRange(weekStart) {
    const start = core.parseISODate(weekStart);
    const end = core.parseISODate(core.addDays(weekStart, 6));
    const year = end.getFullYear() !== new Date().getFullYear() ? ` ${end.getFullYear()}` : "";
    return `${formatDay(start)} – ${formatDay(end)}${year}`;
  }

  function formatDuration(minutes) {
    return t.duration(Math.floor(minutes / 60), Math.round(minutes % 60));
  }

  // ---------- Data stores ----------
  // Both stores expose the same interface and work with shifts shaped as
  // { id, workDate, startTime, endTime, breakMinutes }.

  function createSupabaseStore(client) {
    const fromRow = (row) => ({
      id: row.id,
      workDate: row.work_date,
      startTime: row.start_time.slice(0, 5),
      endTime: row.end_time.slice(0, 5),
      breakMinutes: row.unpaid_break_minutes,
    });
    const toRow = (shift) => ({
      work_date: shift.workDate,
      start_time: shift.startTime,
      end_time: shift.endTime,
      unpaid_break_minutes: shift.breakMinutes,
    });

    return {
      kind: "supabase",
      async list() {
        const { data, error } = await client
          .from("shifts")
          .select("id, work_date, start_time, end_time, unpaid_break_minutes")
          .order("work_date", { ascending: false });
        if (error) throw error;
        return data.map(fromRow);
      },
      async save(shift) {
        const query = shift.id
          ? client.from("shifts").update(toRow(shift)).eq("id", shift.id)
          : client.from("shifts").insert(toRow(shift));
        const { error } = await query;
        if (error) throw error;
      },
      async remove(id) {
        const { error } = await client.from("shifts").delete().eq("id", id);
        if (error) throw error;
      },
    };
  }

  function createLocalStore() {
    const STORAGE_KEY = "quokka-days.demo.shifts";
    let memory = [];
    const read = () => {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return memory; }
    };
    const write = (shifts) => {
      memory = shifts;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(shifts)); } catch { /* storage unavailable */ }
    };

    return {
      kind: "demo",
      async list() {
        return read().sort((a, b) => (a.workDate < b.workDate ? 1 : -1));
      },
      async save(shift) {
        let shifts = read();
        if (shifts.some((s) => s.workDate === shift.workDate && s.id !== shift.id)) {
          throw Object.assign(new Error("Duplicate day"), { code: "23505" });
        }
        if (shift.id) shifts = shifts.map((s) => (s.id === shift.id ? shift : s));
        else shifts.push({ ...shift, id: `demo-${Date.now()}` });
        write(shifts);
      },
      async remove(id) {
        write(read().filter((s) => s.id !== id));
      },
    };
  }

  // ---------- State ----------

  const config = window.APP_CONFIG || {};
  const isConfigured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && window.supabase);
  const client = isConfigured ? window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY) : null;

  const state = {
    store: null,
    shifts: [],
    shiftsByDate: new Map(),
    openWeekStart: null,
    openDate: null,
  };

  // ---------- Quokka coach ----------

  let lastMessageIndex = -1;
  let messageTimer = null;

  function pickMessage() {
    let index;
    do { index = Math.floor(Math.random() * MESSAGES.length); }
    while (index === lastMessageIndex && MESSAGES.length > 1);
    lastMessageIndex = index;
    return MESSAGES[index];
  }

  function showNextMessage() {
    if (!MESSAGES.length) return;
    const el = $("coach-message");
    const text = pickMessage();
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) { el.textContent = text; return; }
    el.classList.add("is-fading");
    setTimeout(() => { el.textContent = text; el.classList.remove("is-fading"); }, 350);
  }

  function restartMessageTimer() {
    clearInterval(messageTimer);
    messageTimer = setInterval(showNextMessage, MESSAGE_INTERVAL_MS);
  }

  function onCoachClick() { showNextMessage(); restartMessageTimer(); }

  function progressNote(total) {
    const left = Math.max(0, RULES.targetDays - total);
    const share = total / RULES.targetDays;
    if (total === 0) return t.note.empty;
    if (share >= 1) return t.note.complete(RULES.targetDays);
    if (left <= 7) return t.note.almost(left);
    if (share < 0.25) return t.note.start(total);
    if (share < 0.5) return t.note.steady(Math.round(share * 100));
    if (share < 0.75) return t.note.halfway;
    return t.note.final(left);
  }

  // ---------- Views ----------

  function showAuthView() {
    state.store = null;
    setShifts([]);
    $("tracker-view").hidden = true;
    $("account").hidden = true;
    $("coach-note").hidden = true;
    $("auth-view").hidden = false;
    $("setup-banner").hidden = isConfigured;
    $("sign-in-form").hidden = !isConfigured;
    $("auth-divider").hidden = !isConfigured;
  }

  async function showTrackerView(store, accountLabel) {
    state.store = store;
    $("auth-view").hidden = true;
    $("tracker-view").hidden = false;
    $("coach-note").hidden = false;
    $("account").hidden = false;
    $("account-label").textContent = accountLabel;
    await reloadShifts();
  }

  function setShifts(shifts) {
    state.shifts = shifts;
    state.shiftsByDate = new Map(shifts.map((s) => [s.workDate, s]));
  }

  async function reloadShifts() {
    try {
      setShifts(await state.store.list());
      showTrackerMessage("");
    } catch {
      showTrackerMessage(t.errors.load);
    }
    render();
  }

  function showTrackerMessage(text) { $("tracker-message").textContent = text; }

  // ---------- Progress and week list ----------

  function render() {
    const progress = core.summarizeProgress(state.shifts);
    const shown = Math.min(progress.creditedDays, RULES.targetDays);

    $("total-days").textContent = progress.creditedDays;
    $("days-left").textContent = progress.daysLeft;
    $("weeks-left").textContent = progress.extraDaysLeft
      ? `${progress.fullWeeksLeft} + ${progress.extraDaysLeft}`
      : String(progress.fullWeeksLeft);
    $("weeks-left-label").textContent = progress.extraDaysLeft ? t.progress.weeksAndDays : t.progress.weeksOnly;
    $("paid-hours").textContent = formatNumber(progress.paidHours);
    $("progress-fill").style.width = `${(shown / RULES.targetDays) * 100}%`;
    $("progress-bar").setAttribute("aria-valuenow", shown);
    $("complete-banner").hidden = !progress.isComplete;
    $("coach-note").textContent = progressNote(progress.creditedDays);

    renderWeekList(progress.weeks);
    if (state.openWeekStart) renderWeekDialog();
  }

  function renderWeekList(weeks) {
    const list = $("week-list");
    list.textContent = "";

    if (!weeks.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = t.weekList.empty;
      list.appendChild(empty);
      return;
    }

    for (const week of weeks) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "week-card card";
      card.setAttribute("aria-label", t.weekList.open(formatWeekRange(week.weekStart)));

      const range = el("span", "week-card__range tabular", formatWeekRange(week.weekStart));
      let metaText = `${t.hours(formatNumber(week.paidHours))} · ${t.daysCount(week.daysWorked)}`;
      if (!week.isFullWeek) metaText += ` · ${t.weekList.shortBy(formatNumber(week.hoursShortOfFullWeek))}`;
      const meta = el("span", "week-card__meta tabular", metaText);

      const credit = el("span", "week-card__credit");
      credit.appendChild(el("span", `pill ${week.isFullWeek ? "pill--full" : "pill--partial"}`,
        week.isFullWeek ? t.weekList.full : t.weekList.partial));
      credit.appendChild(el("b", "tabular", `+${week.creditedDays}`));

      card.append(range, credit, meta);
      card.addEventListener("click", () => openWeekDialog(week.weekStart));
      list.appendChild(card);
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // ---------- Week dialog ----------

  const dialog = $("week-dialog");

  function openWeekDialog(weekStart) {
    state.openWeekStart = weekStart;
    state.openDate = null;
    renderWeekDialog();
    if (!dialog.open) {
      try { dialog.showModal(); } catch { dialog.setAttribute("open", ""); }
    }
  }

  function closeWeekDialog() {
    state.openWeekStart = null;
    state.openDate = null;
    if (dialog.open) {
      try { dialog.close(); } catch { dialog.removeAttribute("open"); }
    }
  }

  function shiftsOfOpenWeek() {
    const result = [];
    for (let i = 0; i < 7; i++) {
      const shift = state.shiftsByDate.get(core.addDays(state.openWeekStart, i));
      if (shift) result.push(shift);
    }
    return result;
  }

  function renderWeekDialog() {
    const shifts = shiftsOfOpenWeek();
    const week = core.summarizeWeek(shifts);

    $("week-dialog-title").textContent = t.weekDialog.title(formatWeekRange(state.openWeekStart));
    $("week-dialog-summary").textContent = shifts.length
      ? t.weekDialog.summary(formatNumber(week.paidHours), t.daysCount(week.daysWorked),
          t.daysCount(week.creditedDays), week.isFullWeek)
      : t.weekDialog.noShifts;

    const list = $("day-list");
    list.textContent = "";
    for (let i = 0; i < 7; i++) list.appendChild(renderDayRow(core.addDays(state.openWeekStart, i), i));
  }

  function renderDayRow(date, weekdayIndex) {
    const shift = state.shiftsByDate.get(date);
    const isOpen = state.openDate === date;

    const item = el("li", `day${isOpen ? " is-open" : ""}${shift ? "" : " day--empty"}`);
    const toggle = el("button", "day__toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", String(isOpen));

    const name = el("span", "day__name", `${t.weekdays[weekdayIndex]} ${core.parseISODate(date).getDate()}`);
    const times = el("span", "day__times tabular", shift
      ? `${shift.startTime} – ${shift.endTime} · ${shift.breakMinutes ? t.shift.withBreak : t.shift.noBreak}`
      : t.shift.none);
    const hours = el("b", "day__hours tabular", shift ? t.hours(formatNumber(core.paidMinutes(shift) / 60)) : "—");
    toggle.append(name, times, hours);

    toggle.addEventListener("click", () => {
      state.openDate = isOpen ? null : date;
      renderWeekDialog();
      if (state.openDate) $("shift-start")?.focus();
    });

    item.appendChild(toggle);
    if (isOpen) item.appendChild(renderShiftEditor(date, shift));
    return item;
  }

  /** Last saved times, so a repeated roster is one tap. */
  function defaultShift() {
    const latest = [...state.shifts].sort((a, b) => (a.workDate < b.workDate ? 1 : -1))[0];
    return latest
      ? { startTime: latest.startTime, endTime: latest.endTime, breakMinutes: latest.breakMinutes }
      : { startTime: "07:00", endTime: "15:30", breakMinutes: RULES.defaultBreakMinutes };
  }

  function renderShiftEditor(date, existing) {
    const initial = existing || defaultShift();
    let breakTouched = Boolean(existing);

    const editor = el("div", "shift-editor");
    editor.innerHTML = `
      <div class="field-row">
        <label for="shift-start"><span data-text="start"></span><input id="shift-start" type="time" step="300" required></label>
        <label for="shift-end"><span data-text="end"></span><input id="shift-end" type="time" step="300" required></label>
      </div>
      <label class="checkbox" for="shift-break"><input id="shift-break" type="checkbox"> <span data-text="breakLabel"></span></label>
      <p class="shift-editor__calc tabular" id="shift-calc"></p>
      <div class="actions">
        <button class="btn-primary" type="button" id="shift-save" data-text="save"></button>
        <button class="btn-secondary" type="button" id="shift-delete" data-text="delete"></button>
      </div>
      <div class="form-message" id="shift-message" role="status"></div>`;
    editor.querySelectorAll("[data-text]").forEach((node) => { node.textContent = t.shift[node.dataset.text]; });

    const startInput = editor.querySelector("#shift-start");
    const endInput = editor.querySelector("#shift-end");
    const breakInput = editor.querySelector("#shift-break");
    const calc = editor.querySelector("#shift-calc");
    const message = editor.querySelector("#shift-message");
    const saveButton = editor.querySelector("#shift-save");
    const deleteButton = editor.querySelector("#shift-delete");

    startInput.value = initial.startTime;
    endInput.value = initial.endTime;
    breakInput.checked = initial.breakMinutes > 0;
    deleteButton.hidden = !existing;

    const currentShift = () => ({
      id: existing?.id,
      workDate: date,
      startTime: startInput.value,
      endTime: endInput.value,
      breakMinutes: breakInput.checked ? RULES.defaultBreakMinutes : 0,
    });

    function updateCalculation() {
      if (!startInput.value || !endInput.value) { calc.textContent = t.shift.enterTimes; return; }
      const shift = currentShift();
      calc.textContent = t.shift.calc(
        formatDuration(core.shiftMinutes(shift.startTime, shift.endTime)),
        shift.breakMinutes > 0,
        formatDuration(core.paidMinutes(shift)),
        core.endsNextDay(shift.startTime, shift.endTime),
      );
    }

    function onTimeChange() {
      if (!breakTouched && startInput.value && endInput.value) {
        breakInput.checked = core.suggestBreak(startInput.value, endInput.value);
      }
      updateCalculation();
    }

    startInput.addEventListener("input", onTimeChange);
    endInput.addEventListener("input", onTimeChange);
    breakInput.addEventListener("change", () => { breakTouched = true; updateCalculation(); });
    updateCalculation();

    saveButton.addEventListener("click", async () => {
      message.textContent = "";
      const shift = currentShift();
      if (!shift.startTime || !shift.endTime) { message.textContent = t.shift.enterTimes; return; }
      if (core.shiftMinutes(shift.startTime, shift.endTime) > RULES.maxShiftMinutes) { message.textContent = t.shift.tooLong; return; }
      saveButton.disabled = true;
      try {
        await state.store.save(shift);
        state.openDate = null;
        await reloadShifts();
      } catch (error) {
        message.textContent = error?.code === "23505" ? t.errors.duplicate : t.errors.save;
        saveButton.disabled = false;
      }
    });

    deleteButton.addEventListener("click", async () => {
      if (!deleteButton.dataset.confirm) {
        deleteButton.dataset.confirm = "1";
        deleteButton.textContent = t.shift.confirmDelete;
        setTimeout(() => { delete deleteButton.dataset.confirm; deleteButton.textContent = t.shift.delete; }, 4000);
        return;
      }
      try {
        await state.store.remove(existing.id);
        state.openDate = null;
        await reloadShifts();
      } catch {
        message.textContent = t.errors.remove;
      }
    });

    return editor;
  }

  // ---------- Event wiring ----------

  $("speech-bubble").addEventListener("click", onCoachClick);
  $("coach-avatar").addEventListener("click", onCoachClick);
  $("week-dialog-close").addEventListener("click", closeWeekDialog);
  dialog.addEventListener("close", () => { state.openWeekStart = null; state.openDate = null; });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) closeWeekDialog(); });

  $("open-this-week").addEventListener("click", () => openWeekDialog(core.toISODate(core.mondayOf(new Date()))));
  $("open-last-week").addEventListener("click", () => {
    const monday = core.mondayOf(new Date());
    monday.setDate(monday.getDate() - 7);
    openWeekDialog(core.toISODate(monday));
  });
  $("week-picker").addEventListener("change", (event) => {
    const value = event.target.value;
    if (value) { openWeekDialog(core.weekStartOf(value)); event.target.value = ""; }
  });

  $("sign-in-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = $("sign-in-message");
    const email = $("email").value.trim();
    message.classList.remove("is-success");
    message.textContent = "";
    if (!client) return;

    $("sign-in-button").disabled = true;
    try {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: location.origin + location.pathname },
      });
      if (error) throw error;
      message.classList.add("is-success");
      message.textContent = t.auth.sent(email);
    } catch (error) {
      message.textContent = error?.status === 429 ? t.auth.rateLimited : t.auth.failed;
    } finally {
      $("sign-in-button").disabled = false;
    }
  });

  $("demo-button").addEventListener("click", () => showTrackerView(createLocalStore(), t.auth.demoLabel));

  $("sign-out").addEventListener("click", async () => {
    if (state.store?.kind === "supabase") await client.auth.signOut();
    showAuthView();
  });

  // ---------- Start ----------

  if (MESSAGES.length) $("coach-message").textContent = pickMessage();
  restartMessageTimer();

  if (!isConfigured) {
    showAuthView();
    return;
  }

  let currentUserId; // undefined until the first auth event, so the sign-in view also shows with no session
  client.auth.onAuthStateChange((_event, session) => {
    const userId = session?.user?.id ?? null;
    if (userId === currentUserId) return;
    currentUserId = userId;

    if (userId) {
      if (location.hash.includes("access_token")) history.replaceState(null, "", location.pathname);
      showTrackerView(createSupabaseStore(client), session.user.email || "");
    } else if (!state.store || state.store.kind === "supabase") {
      showAuthView();
    }
  });
})();
