import { addDaysIso, toLocalIso } from "./date";

const DEFAULT_DURATION_HOURS = 2;

function getEventRange(ev) {
  const startDate = ev.event_date || toLocalIso();
  if (ev.end_date && ev.end_date > startDate) {
    // All-day ranges use an exclusive end date
    return {
      allDay: true,
      start: startDate.replace(/-/g, ""),
      end: addDaysIso(ev.end_date, 1).replace(/-/g, ""),
    };
  }

  const [hh, mm] = (ev.event_time || "10:00").split(":");
  const minutes = mm.padStart(2, "0");
  const endHour = parseInt(hh, 10) + DEFAULT_DURATION_HOURS;
  const endDate = endHour >= 24 ? addDaysIso(startDate, 1) : startDate;
  const stamp = (date, hour) =>
    `${date.replace(/-/g, "")}T${String(hour).padStart(2, "0")}${minutes}00`;

  return {
    allDay: false,
    start: stamp(startDate, parseInt(hh, 10)),
    end: stamp(endDate, endHour % 24),
  };
}

export function getGoogleCalendarUrl(ev) {
  const { start, end } = getEventRange(ev);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: `${start}/${end}`,
    details: ev.description || "",
    location: ev.location || "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(text) {
  return (text || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function buildIcsContent(ev) {
  const { allDay, start, end } = getEventRange(ev);
  const dateParam = allDay ? ";VALUE=DATE" : "";
  const dtStamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//QuietGroups//Community Calendar//HE",
    "BEGIN:VEVENT",
    `UID:${ev.id}@quietgroups.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART${dateParam}:${start}`,
    `DTEND${dateParam}:${end}`,
    `SUMMARY:${escapeIcsText(ev.title)}`,
    `DESCRIPTION:${escapeIcsText(ev.description)}`,
    `LOCATION:${escapeIcsText(ev.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
