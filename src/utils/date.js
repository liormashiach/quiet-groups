// YYYY-MM-DD in the user's own timezone. Date#toISOString() returns the UTC
// day, which in Israel is the previous day until 02:00/03:00.
export function toLocalIso(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalIso(d);
}

export function formatShortDate(dateStr, timeStr, locale) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const formatted = d.toLocaleDateString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return timeStr ? `${formatted}, ${timeStr}` : formatted;
}

// events.date_str is in the language of whoever created the event, so the text
// is rebuilt from the real dates whenever they exist
export function formatEventDate(ev, formatDate) {
  if (!ev.event_date) return ev.date_str || "";
  if (ev.end_date && ev.end_date > ev.event_date) {
    return `${formatDate(ev.event_date)} – ${formatDate(ev.end_date)}`;
  }
  return formatDate(ev.event_date, ev.event_time);
}

// Time only for today, otherwise the day as well
export function formatSentAt(timestamp, locale) {
  const sent = new Date(timestamp);
  const time = sent.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const day = toLocalIso(sent);
  return day === toLocalIso() ? time : formatShortDate(day, time, locale);
}
