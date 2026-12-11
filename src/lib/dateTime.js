// Dates and times as people read them on the test and result pages: the
// viewer's own time zone, named, so a screenshot says when it was taken.
//   formatDateTime(...) -> "Dec 10, 2026, 3:42 PM EST"
const DATE_TIME = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
};

export function formatDateTime(value, locale = "en-US") {
  if (value == null || value === "") return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(locale, DATE_TIME);
}
