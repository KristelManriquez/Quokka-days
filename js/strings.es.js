/**
 * User-facing text (Spanish). The code only references these keys, so adding
 * another language means adding another file with the same shape.
 */
window.STRINGS = {
  months: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  weekdays: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"],

  hours: (h) => `${h} h`,
  daysCount: (n) => (n === 1 ? "1 día" : `${n} días`),
  duration: (h, m) => (m ? `${h} h ${m} min` : `${h} h`),

  progress: {
    weeksAndDays: "semanas completas + días",
    weeksOnly: "semanas completas",
  },

  note: {
    empty: "Registra tu primer día para empezar a contar.",
    complete: (target) => `¡Lo lograste! ${target} días. Qué orgullo.`,
    almost: (left) => `Te quedan solo ${left} días. Una semana más y listo.`,
    start: (total) => `Buen comienzo: ${total} días. Cada semana suma.`,
    steady: (pct) => `Vas a buen ritmo. Ya tienes ${pct}% hecho.`,
    halfway: "Pasaste la mitad. Lo más difícil ya quedó atrás.",
    final: (left) => `Recta final: faltan ${left} días. Tú puedes.`,
  },

  weekList: {
    empty: "Aún no hay semanas. Abre la semana actual para registrar tu primer día.",
    open: (range) => `Ver los días de la semana del ${range}`,
    full: "Semana completa",
    partial: "Parcial",
    shortBy: (h) => `faltaron ${h} h para semana completa`,
  },

  weekDialog: {
    title: (range) => `Semana del ${range}`,
    noShifts: "Sin días registrados todavía.",
    summary: (hours, days, credited, full) =>
      `${hours} h pagadas · ${days} · cuenta ${credited}${full ? " (semana completa)" : ""}`,
  },

  shift: {
    start: "Entrada",
    end: "Salida",
    breakLabel: "Tomé break de 30 min (no pagado)",
    save: "Guardar día",
    none: "Sin registro",
    withBreak: "break 30 min",
    noBreak: "sin break",
    enterTimes: "Ingresa la hora de entrada y de salida.",
    calc: (shift, hasBreak, paid, nextDay) =>
      `Turno de ${shift}${hasBreak ? " − 30 min de break" : ""} = ${paid} pagadas${nextDay ? " (termina al día siguiente)" : ""}.`,
    tooLong: "El turno pasa de 16 horas. Revisa las horas.",
    confirmDelete: "Toca otra vez para borrar",
    delete: "Borrar día",
  },

  errors: {
    load: "No se pudieron cargar tus días. Revisa tu conexión y recarga la página.",
    save: "No se pudo guardar. Revisa tu conexión e intenta de nuevo.",
    remove: "No se pudo borrar. Intenta de nuevo.",
    duplicate: "Ese día ya está registrado.",
  },

  auth: {
    sent: (email) => `Listo. Te enviamos un enlace a ${email}. Ábrelo en este mismo dispositivo para entrar.`,
    rateLimited: "Pediste muchos enlaces seguidos. Espera un minuto e intenta de nuevo.",
    failed: "No se pudo enviar el enlace. Revisa el email e intenta de nuevo.",
    demoLabel: "Modo demo",
  },
};
