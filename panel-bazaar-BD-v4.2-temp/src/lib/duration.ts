export type DurationUnit = 'hours' | 'days';

export interface DecodedDuration {
  unit: DurationUnit | 'raw';
  value: number;
  sortMinutes: number;
}

export const HOUR_DURATION_PRESETS = [1, 2, 3, 6, 12, 24] as const;
export const DAY_DURATION_PRESETS = [1, 3, 7, 15, 30] as const;

/**
 * Decodes `packages.days` integer values stored in Supabase:
 * - 1..9999       => days
 * - 10001..19999  => hours (10000 + hours)
 * - 20000+        => legacy custom plan code
 */
export function decodeDuration(rawDays?: number | null): DecodedDuration {
  const n = Number(rawDays);
  if (!Number.isFinite(n) || n <= 0) {
    return { unit: 'days', value: 0, sortMinutes: 0 };
  }
  if (n >= 10000 && n < 20000) {
    const hours = n - 10000;
    return { unit: 'hours', value: hours, sortMinutes: hours * 60 };
  }
  if (n >= 20000) {
    return { unit: 'raw', value: n, sortMinutes: n * 1440 };
  }
  return { unit: 'days', value: n, sortMinutes: n * 1440 };
}

export function encodeDuration(value: number, unit: DurationUnit): number {
  const safe = Math.max(1, Math.min(9999, Math.round(Number(value) || 1)));
  return unit === 'hours' ? 10000 + safe : safe;
}

export function formatDuration(
  rawDays?: number | null,
  style: 'short' | 'long' | 'validity' = 'long',
): string {
  const decoded = decodeDuration(rawDays);
  if (decoded.value <= 0) return style === 'short' ? '—' : '';

  if (decoded.unit === 'hours') {
    if (style === 'short') return `${decoded.value}h`;
    const unitWord = decoded.value === 1 ? 'Hour' : 'Hours';
    return style === 'validity' ? `${decoded.value} ${unitWord} Validity` : `${decoded.value} ${unitWord}`;
  }

  if (decoded.unit === 'days') {
    if (style === 'short') return `${decoded.value}d`;
    const unitWord = decoded.value === 1 ? 'Day' : 'Days';
    return style === 'validity' ? `${decoded.value} ${unitWord} Validity` : `${decoded.value} ${unitWord}`;
  }

  const codeNum = decoded.value >= 20000 ? decoded.value - 20000 : decoded.value;
  return style === 'short' ? `P${codeNum}` : `Plan ${codeNum}`;
}

export function comparePackageDuration(a: { days: number }, b: { days: number }): number {
  return decodeDuration(a.days).sortMinutes - decodeDuration(b.days).sortMinutes;
}
