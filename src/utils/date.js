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

// events.date_str is in the language of whoever created the event, so the text
// is rebuilt from the real dates whenever they exist
export function formatEventDate(ev, formatDate) {
  if (!ev.event_date) return ev.date_str || "";
  if (ev.end_date && ev.end_date > ev.event_date) {
    return `${formatDate(ev.event_date)} – ${formatDate(ev.end_date)}`;
  }
  return formatDate(ev.event_date, ev.event_time);
}
