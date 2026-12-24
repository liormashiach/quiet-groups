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
