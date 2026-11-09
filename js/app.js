// Mis 88 días — lógica de la app
(function () {
  "use strict";

  var TARGET = 88, THRESHOLD = 35;
  var MES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Reglas de conteo ----------
  function credit(hours, days) {
    return hours >= THRESHOLD ? 7 : Math.max(0, Math.min(7, Math.round(days)));
  }

  // ---------- Fechas ----------
  function parseDate(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function mondayOf(d) { var x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function fmt(d) { return d.getDate() + " " + MES[d.getMonth()]; }
  function range(s) {
    var a = parseDate(s), b = new Date(a); b.setDate(a.getDate() + 6);
    return fmt(a) + " – " + fmt(b) + (b.getFullYear() !== new Date().getFullYear() ? " " + b.getFullYear() : "");
  }
  function num(x) { return (Math.round(x * 100) / 100).toString().replace(".", ","); }

  // ---------- Almacenamiento ----------
  // Ambos guardan semanas con la forma {id, week_start, hours, days_worked, note}.
  function SupabaseStore(client) {
    return {
      kind: "supabase",
      list: async function () {
        var r = await client.from("weeks").select("id, week_start, hours, days_worked, note").order("week_start", { ascending: false });
        if (r.error) throw r.error;
        return r.data.map(function (w) { return { id: w.id, week_start: w.week_start, hours: Number(w.hours), days_worked: w.days_worked, note: w.note || "" }; });
      },
      save: async function (w) {
        var body = { week_start: w.week_start, hours: w.hours, days_worked: w.days_worked, note: w.note || null };
        var r = w.id ? await client.from("weeks").update(body).eq("id", w.id) : await client.from("weeks").insert(body);
        if (r.error) throw r.error;
      },
      remove: async function (id) {
        var r = await client.from("weeks").delete().eq("id", id);
        if (r.error) throw r.error;
      }
    };
  }

  function LocalStore() {
    var KEY = "mis88dias.demo.weeks";
    function read() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return memory; } }
    function write(a) { memory = a; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} }
    var memory = [];
    return {
      kind: "demo",
      list: async function () { return read().slice().sort(function (a, b) { return a.week_start < b.week_start ? 1 : -1; }); },
      save: async function (w) {
        var a = read();
        if (a.some(function (x) { return x.week_start === w.week_start && x.id !== w.id; })) { var e = new Error("dup"); e.code = "23505"; throw e; }
        if (w.id) a = a.map(function (x) { return x.id === w.id ? w : x; });
        else { w.id = "d" + Date.now(); a.push(w); }
        write(a);
      },
      remove: async function (id) { write(read().filter(function (x) { return x.id !== id; })); }
    };
  }

  // ---------- Estado ----------
  var store = null, weeks = [], editingId = null, client = null;
  var cfg = window.APP_CONFIG || {};
  var configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  if (configured) {
    client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  }

  // ---------- Quokka ----------
  var FRASES = window.FRASES || [];
  var lastIdx = -1, timer = null;
  function pick() { var i; do { i = Math.floor(Math.random() * FRASES.length); } while (i === lastIdx && FRASES.length > 1); lastIdx = i; return FRASES[i]; }
  function nextFrase() {
    if (!FRASES.length) return;
    var el = $("cheer"), text = pick();
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { el.textContent = text; return; }
    el.classList.add("fade");
    setTimeout(function () { el.textContent = text; el.classList.remove("fade"); }, 350);
  }
  function restartTimer() { clearInterval(timer); timer = setInterval(nextFrase, 15000); }
  function manualFrase() { nextFrase(); restartTimer(); }
  if (FRASES.length) $("cheer").textContent = pick();
  restartTimer();
  $("bubble").addEventListener("click", manualFrase);
  $("quokka").addEventListener("click", manualFrase);

  function progressNote(total) {
    var left = Math.max(0, TARGET - total), pct = total / TARGET;
    if (total === 0) return "Registra tu primera semana para empezar a contar.";
    if (pct >= 1) return "¡Lo lograste! 88 días. Qué orgullo.";
    if (left <= 7) return "Te quedan solo " + left + " días. Una semana más y listo.";
    if (pct < 0.25) return "Buen comienzo: " + total + " días. Cada semana suma.";
    if (pct < 0.5) return "Vas a buen ritmo. Ya tienes " + Math.round(pct * 100) + "% hecho.";
    if (pct < 0.75) return "Pasaste la mitad. Lo más difícil ya quedó atrás.";
    return "Recta final: faltan " + left + " días. Tú puedes.";
  }

  // ---------- Vistas ----------
  function showAuth() {
    store = null; weeks = [];
    $("appView").hidden = true; $("account").hidden = true; $("note").hidden = true;
    $("authView").hidden = false;
    $("setupBanner").hidden = configured;
    $("loginForm").hidden = !configured;
    document.querySelector(".divider").hidden = !configured;
  }

  async function showApp(newStore, label) {
    store = newStore;
    $("authView").hidden = true; $("appView").hidden = false; $("note").hidden = false;
    $("account").hidden = false; $("who").textContent = label;
    resetForm();
    await refresh();
  }

  async function refresh() {
    try { weeks = await store.list(); render(); }
    catch (e) { $("list").textContent = ""; showMsg("No se pudieron cargar tus semanas. Revisa tu conexión y recarga la página."); }
  }

  function render() {
    var total = 0, hours = 0;
    weeks.forEach(function (w) { total += credit(w.hours, w.days_worked); hours += w.hours; });
    var shown = Math.min(total, TARGET), left = Math.max(0, TARGET - total);
    var wk = Math.floor(left / 7), rd = left % 7;
    $("total").textContent = total;
    $("left").textContent = left;
    $("weeksLeft").textContent = rd ? wk + " + " + rd : String(wk);
    $("weeksLbl").textContent = rd ? "semanas completas + días" : "semanas completas";
    $("hours").textContent = num(hours);
    $("fill").style.width = (shown / TARGET * 100) + "%";
    $("bar").setAttribute("aria-valuenow", shown);
    $("done").hidden = total < TARGET;
    $("note").textContent = progressNote(total);

    var list = $("list"); list.textContent = "";
    if (!weeks.length) {
      var e = document.createElement("div"); e.className = "empty";
      e.textContent = "Aún no hay semanas. Agrega la primera con el formulario de arriba.";
      list.appendChild(e); return;
    }
    weeks.forEach(function (w) {
      var c = credit(w.hours, w.days_worked), full = w.hours >= THRESHOLD;
      var el = document.createElement("article"); el.className = "week card";
      var when = document.createElement("div"); when.className = "when tnum"; when.textContent = range(w.week_start);
      var meta = document.createElement("div"); meta.className = "meta tnum";
      meta.textContent = num(w.hours) + " h · " + w.days_worked + (w.days_worked == 1 ? " día" : " días") + (w.note ? " · " + w.note : "");
      if (!full) meta.textContent += " · faltaron " + num(THRESHOLD - w.hours) + " h para semana completa";
      var chip = document.createElement("div"); chip.className = "chip";
      var pill = document.createElement("span"); pill.className = "pill " + (full ? "full" : "part"); pill.textContent = full ? "Semana completa" : "Parcial";
      var b = document.createElement("b"); b.className = "tnum"; b.textContent = "+" + c;
      chip.appendChild(pill); chip.appendChild(b);
      var tools = document.createElement("div"); tools.className = "tools";
      var ed = document.createElement("button"); ed.type = "button"; ed.className = "link"; ed.textContent = "Editar";
      ed.addEventListener("click", function () { startEdit(w); });
      var del = document.createElement("button"); del.type = "button"; del.className = "link"; del.textContent = "Borrar";
      del.addEventListener("click", function () {
        if (del.dataset.confirm) { removeWeek(w.id); return; }
        del.dataset.confirm = "1"; del.textContent = "Toca otra vez para borrar";
        setTimeout(function () { delete del.dataset.confirm; del.textContent = "Borrar"; }, 4000);
      });
      tools.appendChild(ed); tools.appendChild(del);
      el.appendChild(when); el.appendChild(chip); el.appendChild(meta); el.appendChild(tools);
      list.appendChild(el);
    });
  }

  // ---------- Formulario de semana ----------
  function showMsg(text, ok) { var m = $("msg"); m.textContent = text || ""; m.classList.toggle("ok", !!ok); }

  function updatePreview() {
    var h = parseFloat($("wHours").value), d = parseInt($("wDays").value, 10), p = $("preview");
    if (isNaN(h) || isNaN(d)) { p.textContent = "Ingresa horas y días para ver cuánto cuenta."; return; }
    p.textContent = "";
    var s = document.createElement("strong"); s.textContent = credit(h, d) + " días";
    p.appendChild(document.createTextNode("Esta semana cuenta ")); p.appendChild(s);
    p.appendChild(document.createTextNode(h >= THRESHOLD ? " (llegaste a " + THRESHOLD + " h)." : " (menos de " + THRESHOLD + " h: solo los días trabajados)."));
  }

  function resetForm() {
    editingId = null; $("weekForm").reset(); $("wDays").value = 5; $("wStart").value = iso(mondayOf(new Date()));
    $("formTitle").textContent = "Registrar una semana"; $("save").textContent = "Guardar semana";
    $("cancel").hidden = true; updatePreview();
  }

  function startEdit(w) {
    editingId = w.id; $("wStart").value = w.week_start; $("wHours").value = w.hours; $("wDays").value = w.days_worked; $("wNote").value = w.note || "";
    $("formTitle").textContent = "Editar semana"; $("save").textContent = "Guardar cambios"; $("cancel").hidden = false;
    updatePreview(); $("weekForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function removeWeek(id) {
    try { await store.remove(id); await refresh(); }
    catch (e) { showMsg("No se pudo borrar. Intenta de nuevo."); }
  }

  $("wHours").addEventListener("input", updatePreview);
  $("wDays").addEventListener("input", updatePreview);
  $("cancel").addEventListener("click", function () { resetForm(); showMsg(""); });

  $("weekForm").addEventListener("submit", async function (ev) {
    ev.preventDefault(); showMsg("");
    var start = $("wStart").value, h = parseFloat($("wHours").value), d = parseInt($("wDays").value, 10);
    if (!start || isNaN(h) || isNaN(d)) { showMsg("Completa la fecha, las horas y los días."); return; }
    if (h < 0 || h > 100 || d < 0 || d > 7) { showMsg("Revisa los valores: horas entre 0 y 100, días entre 0 y 7."); return; }
    start = iso(mondayOf(parseDate(start)));
    var w = { id: editingId, week_start: start, hours: h, days_worked: d, note: $("wNote").value.trim() };
    $("save").disabled = true;
    try {
      await store.save(w);
      resetForm(); showMsg("Semana guardada.", true);
      await refresh();
    } catch (e) {
      if (e && e.code === "23505") showMsg("Ya tienes registrada la semana del " + range(start) + ". Edítala en la lista.");
      else showMsg("No se pudo guardar. Revisa tu conexión e intenta de nuevo.");
    } finally { $("save").disabled = false; }
  });

  // ---------- Acceso ----------
  $("loginForm").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var m = $("loginMsg"), email = $("email").value.trim();
    m.classList.remove("ok"); m.textContent = "";
    if (!client) return;
    $("loginBtn").disabled = true;
    try {
      var r = await client.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.origin + location.pathname } });
      if (r.error) throw r.error;
      m.classList.add("ok");
      m.textContent = "Listo. Te enviamos un enlace a " + email + ". Ábrelo en este mismo dispositivo para entrar.";
    } catch (e) {
      m.textContent = e && e.status === 429 ? "Pediste muchos enlaces seguidos. Espera un minuto e intenta de nuevo." : "No se pudo enviar el enlace. Revisa el email e intenta de nuevo.";
    } finally { $("loginBtn").disabled = false; }
  });

  $("demoBtn").addEventListener("click", function () { showApp(LocalStore(), "Modo demo"); });

  $("logout").addEventListener("click", async function () {
    if (store && store.kind === "supabase") { await client.auth.signOut(); }
    showAuth();
  });

  // ---------- Inicio ----------
  if (!configured) { showAuth(); return; }

  var current; // undefined hasta el primer evento, para que también se muestre el acceso sin sesión
  client.auth.onAuthStateChange(function (_event, session) {
    var uid = session && session.user ? session.user.id : null;
    if (uid === current) return;
    current = uid;
    if (uid) {
      if (location.hash.indexOf("access_token") !== -1) history.replaceState(null, "", location.pathname);
      showApp(SupabaseStore(client), session.user.email || "");
    } else if (!store || store.kind === "supabase") {
      showAuth();
    }
  });
})();
