/**
 * When to ask for a store rating: pure rules for the system review
 * sheet (./review-prompt.ts shows it). No React, no Expo, relative
 * imports only, so `node --test` runs it.
 *
 * The rules:
 * - only at a happy moment, in the last few minutes;
 * - never right after an error, nor when one came after the good
 *   result;
 * - never in the first 3 days;
 * - at most once every 90 days and 3 times in 365 days.
 * The stores add their own limits and may show nothing at all.
 */

import { today } from '../utils/date';

export const REVIEW_RULES = {
    // Days since the app was first opened before the first ask.
    minDays: 3,
    // Days between two asks.
    gapDays: 90,
    // Asks in any 365 days.
    perYear: 3,
    // How long a good result stays "just now".
    happyMs: 30 * 60 * 1000,
    // How long an error keeps the ask away.
    quietMs: 10 * 60 * 1000
};

/** What is saved between runs. Days are local 'YYYY-MM-DD'. */
export interface ReviewHistory {
    firstSeen: string | null;
    asks: string[];
}

/** This run of the app: times in ms, null when it didn't happen. */
export interface ReviewMoment {
    now: number;
    happyAt: number | null;
    troubleAt: number | null;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Saved history, repaired: anything unexpected is dropped. */
export function withReviewDefaults(saved: unknown): ReviewHistory {
    if (!saved || typeof saved !== 'object') {
        return { firstSeen: null, asks: [] };
    }
    const s = saved as Partial<Record<keyof ReviewHistory, unknown>>;
    const firstSeen = typeof s.firstSeen === 'string'
        && DAY_RE.test(s.firstSeen)
        ? s.firstSeen
        : null;
    const asks = Array.isArray(s.asks)
        ? s.asks.filter((d): d is string => typeof d === 'string'
            && DAY_RE.test(d)).sort()
        : [];
    return { firstSeen, asks };
}

/** Whole days from `a` to `b`, both 'YYYY-MM-DD'. */
export function daysBetween(a: string, b: string): number {
    const [ay, am, ad] = a.split('-').map(Number);
    const [by, bm, bd] = b.split('-').map(Number);
    const ms = Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad);
    return Math.round(ms / (24 * 60 * 60 * 1000));
}

/** Whether to show the system review sheet now. */
export function shouldAskForReview(
    history: ReviewHistory,
    moment: ReviewMoment,
    rules = REVIEW_RULES
): boolean {
    const { now, happyAt, troubleAt } = moment;
    if (happyAt === null) {
        return false;
    }
    if (now - happyAt > rules.happyMs || happyAt > now) {
        return false;
    }
    if (
        troubleAt !== null
        && (troubleAt >= happyAt || now - troubleAt < rules.quietMs)
    ) {
        return false;
    }
    const day = today(new Date(now));
    if (
        !history.firstSeen
        || daysBetween(history.firstSeen, day) < rules.minDays
    ) {
        return false;
    }
    const last = history.asks[history.asks.length - 1];
    if (last && daysBetween(last, day) < rules.gapDays) {
        return false;
    }
    const lastYear = history.asks
        .filter(d => daysBetween(d, day) < 365);
    return lastYear.length < rules.perYear;
}

/** The history after an ask today; asks older than a year go. */
export function recordAsk(
    history: ReviewHistory,
    day: string
): ReviewHistory {
    const asks = [...history.asks, day]
        .filter(d => daysBetween(d, day) < 365)
        .sort();
    return { ...history, asks };
}
