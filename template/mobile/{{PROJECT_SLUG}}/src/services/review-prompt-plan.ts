import { today } from '../utils/date';

export const REVIEW_RULES = {
    minDays: 3,
    gapDays: 90,
    perYear: 3,
    happyMs: 30 * 60 * 1000,
    quietMs: 10 * 60 * 1000
};

export interface ReviewHistory {
    firstSeen: string | null;
    asks: string[];
}

export interface ReviewMoment {
    now: number;
    happyAt: number | null;
    troubleAt: number | null;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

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

export function daysBetween(a: string, b: string): number {
    const [ay, am, ad] = a.split('-').map(Number);
    const [by, bm, bd] = b.split('-').map(Number);
    const ms = Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad);
    return Math.round(ms / (24 * 60 * 60 * 1000));
}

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

export function recordAsk(
    history: ReviewHistory,
    day: string
): ReviewHistory {
    const asks = [...history.asks, day]
        .filter(d => daysBetween(d, day) < 365)
        .sort();
    return { ...history, asks };
}
