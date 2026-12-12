/* Display helpers for the lecture list: date groups for the sidebar and
   short duration / date labels. Pure functions so they are easy to test. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GROUPS = ["Today", "Yesterday", "Previous 7 days", "Previous 30 days", "Older"];

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Whole calendar days between `iso` and `now`, or null if `iso` is not a date. */
function daysBetween(iso, now) {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const ms = startOfDay(now) - startOfDay(then);
  return Math.round(ms / 86_400_000);
}

function groupLabel(days) {
  if (days === null || days > 30) return "Older";
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days <= 7) return "Previous 7 days";
  return "Previous 30 days";
}

/** Splits lectures into date groups, newest first. Empty groups are left out. */
export function groupByDate(lectures, now = new Date()) {
  if (!lectures?.length) return [];
  const sorted = [...lectures].sort((a, b) => {
    const ta = new Date(a.created_at).getTime() || 0;
    const tb = new Date(b.created_at).getTime() || 0;
    return tb - ta;
  });
  const buckets = new Map(GROUPS.map((label) => [label, []]));
  for (const lecture of sorted) {
    buckets.get(groupLabel(daysBetween(lecture.created_at, now))).push(lecture);
  }
  return GROUPS.filter((label) => buckets.get(label).length).map((label) => ({
    label,
    items: buckets.get(label),
  }));
}

/** "47 min", "1 h 05 min", "2 h", or "" when the length is unknown. */
export function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return "";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

/** "Today", "Yesterday", or "3 Sep 2026". Empty when there is no date. */
export function formatDate(iso, now = new Date()) {
  const days = daysBetween(iso, now);
  if (days === null) return "";
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
