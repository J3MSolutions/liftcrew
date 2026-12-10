import { TIMEZONE, WEEKDAYS } from './constants';
import type { Num, Weekday } from './types';

function ymd(isoDate: string): [number, number, number] {
  const [y = 1970, m = 1, d = 1] = isoDate.slice(0, 10).split('-').map(Number);
  return [y, m, d];
}

export const toNum = (v: Num | null | undefined): number => (v == null || v === '' ? 0 : Number(v));

export const money = (v: Num | null | undefined): string =>
  '$' + toNum(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "2026-10-17" -> "Sat, Oct 17" (date-only values are calendar dates, not instants). */
export function fmtDate(isoDate: string): string {
  const [y, m, d] = ymd(isoDate);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

/** "08:00:00" -> "8:00 AM" */
export function fmtTime(t: string): string {
  const [hh = 0, mm = 0] = t.split(':').map(Number);
  const ap = hh >= 12 ? 'PM' : 'AM';
  return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${ap}`;
}

export function weekdayOf(isoDate: string): Weekday {
  const [y, m, d] = ymd(isoDate);
  const js = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay(); // 0 = Sun
  return WEEKDAYS[(js + 6) % 7] ?? 'Mon';
}

/** An instant shown as a California calendar date, for example "Sat, Oct 17". */
export function fmtStamp(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(iso));
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? '';
  return fmtDate(`${get('year')}-${get('month')}-${get('day')}`);
}

/** Today's date in LiftCrew's timezone, as YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now);
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]!.toUpperCase()).slice(0, 2).join('');
export const firstName = (name: string) => name.split(/\s+/)[0] ?? name;

/** Wall-clock parts of an instant in LiftCrew's timezone, as a UTC timestamp of those numbers. */
function zonedParts(ms: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (k: string) => Number(parts.find((p) => p.type === k)?.value ?? 0);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
}

/**
 * The instant a job starts. The date and start time are California wall-clock time,
 * the same rule as job_starts_at() in the database.
 */
export function jobStartsAt(workDate: string, startTime: string): Date {
  const [y = 1970, mo = 1, d = 1] = workDate.slice(0, 10).split('-').map(Number);
  const [hh = 0, mm = 0] = startTime.split(':').map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, hh, mm);
  let guess = asUtc - (zonedParts(asUtc) - asUtc);
  guess = asUtc - (zonedParts(guess) - guess);
  return new Date(guess);
}

/** True once the job's California start time has arrived. Matches job_started(). */
export function jobHasStarted(workDate: string, startTime: string, now: Date = new Date()): boolean {
  return now.getTime() >= jobStartsAt(workDate, startTime).getTime();
}

/**
 * Digits of a 10-digit US number, or null. Accepts a leading 1.
 * The first digit can't be 0 or 1, matching normalize_phone() in the database.
 */
export function usPhoneDigits(input: string | null | undefined): string | null {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10 || d.startsWith('0') || d.startsWith('1')) return null;
  return d;
}

/** Tax years a mover can ask about: this year and the four before it. */
export function documentYears(today: string = todayISO()): number[] {
  const y = Number(today.slice(0, 4));
  return [y, y - 1, y - 2, y - 3, y - 4];
}

/** True when PostgREST or Postgres says this table is not in the database yet. */
export function isMissingRelation(err: unknown, relation: string): boolean {
  const e = err as { message?: string; code?: string } | null;
  return `${e?.code ?? ''} ${e?.message ?? ''}`.includes(relation);
}

/** Turns a Supabase/Postgres error into the message the database wrote for people. */
export function friendlyError(err: unknown): string {
  const e = err as { message?: string; code?: string } | null;
  if (!e?.message) return 'Something went wrong. Try again.';
  if (/failed to fetch|network request failed|fetch failed|load failed|networkerror/i.test(e.message)) {
    return "Can't reach LiftCrew right now. Check your connection and try again.";
  }
  if (e.code === '23514' && /contains_sensitive_number|check constraint/i.test(e.message)) {
    return "Remove the ID or account number. LiftCrew doesn't store Social Security, card or bank numbers.";
  }
  if (/JWT|not authenticated|permission denied/i.test(e.message)) return 'Your session ended. Sign in again.';
  return e.message;
}
