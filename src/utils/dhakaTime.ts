import type { DateGraphicConfig, DayGraphicConfig, TimeGraphicConfig } from '../types/studio';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const BN_MONTHS_FULL = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const EN_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const BN_WEEKDAYS_FULL = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

const BN_WEEKDAYS_SHORT = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const EN_WEEKDAYS_FULL = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function toBengaliDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export interface DhakaDateParts {
  year: number;
  monthIndex: number; // 0..11
  day: number;
  weekdayIndex: number; // 0 (Sun) .. 6 (Sat)
  hour24: number;
  minute: number;
  second: number;
}

/**
 * Extracts accurate wall-clock date/time parts strictly in the Asia/Dhaka timezone
 * regardless of the user's device timezone.
 */
export function getDhakaParts(now: Date): DhakaDateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }

  const wkShort = map.weekday || 'Sun';
  const weekdayIndex = Math.max(0, EN_WEEKDAYS_SHORT.indexOf(wkShort));
  const rawHour = Number(map.hour ?? 0);
  const hour24 = rawHour === 24 ? 0 : rawHour;

  return {
    year: Number(map.year ?? now.getFullYear()),
    monthIndex: Math.max(0, Number(map.month ?? 1) - 1),
    day: Number(map.day ?? 1),
    weekdayIndex,
    hour24,
    minute: Number(map.minute ?? 0),
    second: Number(map.second ?? 0),
  };
}

export function formatStudioDate(now: Date, config: DateGraphicConfig): string {
  const p = getDhakaParts(now);
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.monthIndex + 1).padStart(2, '0');
  const yyyy = String(p.year);
  const yy = yyyy.slice(-2);

  switch (config.format) {
    case 'full-bn':
      return `${toBengaliDigits(p.day)} ${BN_MONTHS_FULL[p.monthIndex]} ${toBengaliDigits(p.year)}`;
    case 'full-en':
      return `${p.day} ${EN_MONTHS_SHORT[p.monthIndex]} ${p.year}`;
    case 'slash':
      return `${dd}/${mm}/${yyyy}`;
    case 'dash-bn':
      return `${toBengaliDigits(dd)}-${toBengaliDigits(mm)}-${toBengaliDigits(yyyy)}`;
    case 'custom': {
      const pattern = config.customPattern || 'DD/MM/YYYY';
      const monthName =
        config.language === 'bn'
          ? BN_MONTHS_FULL[p.monthIndex]
          : EN_MONTHS_SHORT[p.monthIndex];
      const rendered = pattern
        .replace(/YYYY/g, yyyy)
        .replace(/YY/g, yy)
        .replace(/MMM/g, monthName)
        .replace(/MM/g, mm)
        .replace(/DD/g, dd);
      return config.language === 'bn' ? toBengaliDigits(rendered) : rendered;
    }
  }
}

export function formatStudioTime(now: Date, config: TimeGraphicConfig): string {
  const p = getDhakaParts(now);
  const isPm = p.hour24 >= 12;
  const displayHour = config.hour12 ? p.hour24 % 12 || 12 : p.hour24;
  const hh = String(displayHour).padStart(2, '0');
  const mm = String(p.minute).padStart(2, '0');
  const ss = String(p.second).padStart(2, '0');

  let base = config.showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  if (config.numerals === 'bn') {
    base = toBengaliDigits(base);
  }
  if (config.hour12 && config.showAmPm) {
    base += isPm ? ' PM' : ' AM';
  }
  return base;
}

export function formatStudioDay(now: Date, config: DayGraphicConfig): string {
  const p = getDhakaParts(now);
  if (config.language === 'bn') {
    return config.format === 'short'
      ? BN_WEEKDAYS_SHORT[p.weekdayIndex]
      : BN_WEEKDAYS_FULL[p.weekdayIndex];
  }
  return config.format === 'short'
    ? EN_WEEKDAYS_SHORT[p.weekdayIndex]
    : EN_WEEKDAYS_FULL[p.weekdayIndex];
}

export function hexToRgba(hex: string, opacityPercent: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const a = Math.max(0, Math.min(100, opacityPercent)) / 100;
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}
