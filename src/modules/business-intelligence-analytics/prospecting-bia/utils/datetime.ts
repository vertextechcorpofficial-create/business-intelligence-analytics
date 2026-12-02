/**
 * Timezone helpers for this module.
 *
 * Storage is Philippine wall clock (QA.md §12, conventions.md §6 amended 2026-11):
 * a value is written exactly as the user picked it and read back unchanged. The
 * real instant is derived only for computations (urgency, relative labels).
 */

const PH_OFFSET_MS = 8 * 60 * 60 * 1000;

const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/;

/** Parsed wall-clock parts, or null when the stored value is absent/unparseable. */
function parts(value?: string | null) {
  if (!value) return null;
  const m = WALL_CLOCK.exec(value);
  if (!m) return null;
  const [, y, mo, d, hh, mm, ss] = m;
  return { y: +y, mo: +mo, d: +d, hh: +hh, mm: +mm, ss: ss ? +ss : 0 };
}

/** Treats a stored wall clock as UTC so it can be formatted without shifting it. */
function asUnshiftedDate(value?: string | null): Date | null {
  const p = parts(value);
  if (!p) return null;
  return new Date(Date.UTC(p.y, p.mo - 1, p.d, p.hh, p.mm, p.ss));
}

/**
 * Current Philippine wall clock in storage form ("YYYY-MM-DDTHH:mm:ss").
 * @returns {string} The PHT timestamp to write.
 */
export function phtNow(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + PH_OFFSET_MS);
  return shifted.toISOString().slice(0, 19);
}

/**
 * Philippine wall-clock stamp for free-text fields, per QA.md §12.
 * @returns {string} e.g. "Dec 02, 2026, 02:05 PM".
 */
export function phtStamp(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Formats a stored wall clock exactly as stored — no conversion, per QA.md §12.
 * @param {string | null} value - A stored PHT wall clock.
 * @returns {string} The same wall clock, or "—" when absent.
 */
export function formatSchedule(value?: string | null): string {
  const d = asUnshiftedDate(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/**
 * Compact day + month of a stored wall clock, unchanged.
 * @param {string | null} value - A stored PHT wall clock.
 * @returns {string} e.g. "Oct 20", or "—" when absent.
 */
export function formatScheduleDayMonth(value?: string | null): string {
  const d = asUnshiftedDate(value);
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }).format(d);
}

/**
 * The real instant a stored wall clock refers to, for urgency and relative maths.
 * @param {string | null} value - A stored PHT wall clock.
 * @returns {Date | null} The instant, or null when absent/unparseable.
 */
export function scheduleInstant(value?: string | null): Date | null {
  const d = asUnshiftedDate(value);
  if (!d) return null;
  return new Date(d.getTime() - PH_OFFSET_MS);
}

/**
 * Splits a stored wall clock into the date and time the picker edits.
 * @param {string | null} value - A stored PHT wall clock.
 * @returns {{ date: string; time: string } | null} "YYYY-MM-DD" and "HH:mm".
 */
export function scheduleParts(value?: string | null): { date: string; time: string } | null {
  const p = parts(value);
  if (!p) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${p.y}-${pad(p.mo)}-${pad(p.d)}`, time: `${pad(p.hh)}:${pad(p.mm)}` };
}
