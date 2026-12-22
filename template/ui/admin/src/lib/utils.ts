import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { getCurrentLocale } from '@/i18n';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

// Formatters follow the current language.

export function formatDate(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale())
        .format(new Date(date));
}

export function formatDateTime(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), {
        dateStyle: 'short',
        timeStyle: 'short'
    }).format(new Date(date));
}

/** A date without a time, like "2026-12-31": same day everywhere. */
export function formatCalendarDate(date: string): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), { timeZone: 'UTC' })
        .format(new Date(date));
}

/** Day + month of a calendar day, which the API sends as UTC midnight. */
export function formatDay(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'UTC'
    }).format(new Date(date));
}

/** Days from today to a calendar day: 1 is tomorrow, -1 yesterday. */
export function daysUntil(day: string): number {
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((Date.parse(day.slice(0, 10)) - today) / 86_400_000);
}

/** "5 days ago", "tomorrow", "in 2 days", for a calendar day. */
export function formatRelativeDay(day: string): string {
    return new Intl.RelativeTimeFormat(getCurrentLocale(), { numeric: 'auto' })
        .format(daysUntil(day), 'day');
}

/** How long since then, in the largest unit that fits. */
function since(date: string | Date, now: number): [number, 'minute' | 'hour' | 'day'] {
    const minutes = Math.max(0, Math.round((now - new Date(date).getTime()) / 60_000));
    const hours = Math.round(minutes / 60);
    if (minutes < 60) {
        return [minutes, 'minute'];
    }
    return hours < 24 ? [hours, 'hour'] : [Math.round(hours / 24), 'day'];
}

/**
 * "12 minutes ago", "yesterday". Under a minute it is "now".
 *
 * @param now - `Date.now()`, or the one of a hook that draws it again
 */
export function formatAgo(date: string | Date, now = Date.now()): string {
    const [count, unit] = since(date, now);
    return new Intl.RelativeTimeFormat(getCurrentLocale(), { numeric: 'auto' })
        .format(-count, count ? unit : 'second');
}

export function formatNumber(value: number): string {
    return new Intl.NumberFormat(getCurrentLocale()).format(value);
}

export function formatCurrency(value: number, currency = 'BRL'): string {
    return new Intl.NumberFormat(getCurrentLocale(), {
        style: 'currency',
        currency
    }).format(value);
}
