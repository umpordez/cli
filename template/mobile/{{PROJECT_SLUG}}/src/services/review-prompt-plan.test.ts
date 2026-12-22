/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
    REVIEW_RULES,
    daysBetween,
    recordAsk,
    shouldAskForReview,
    withReviewDefaults,
    type ReviewHistory,
    type ReviewMoment
} from './review-prompt-plan';

// Monday 2026-12-21, 10:00 local.
const NOW = new Date(2026, 11, 21, 10, 0).getTime();
const MIN = 60 * 1000;

function history(patch: Partial<ReviewHistory> = {}): ReviewHistory {
    return { firstSeen: '2026-12-01', asks: [], ...patch };
}

function moment(patch: Partial<ReviewMoment> = {}): ReviewMoment {
    return {
        now: NOW,
        happyAt: NOW - MIN,
        troubleAt: null,
        ...patch
    };
}

describe('review prompt', () => {
    it('asks right after a good result, a few weeks in', () => {
        assert.equal(shouldAskForReview(history(), moment()), true);
    });

    it('asks only at a happy moment, and only a recent one', () => {
        assert.equal(
            shouldAskForReview(history(), moment({ happyAt: null })),
            false
        );
        assert.equal(shouldAskForReview(history(), moment({
            happyAt: NOW - REVIEW_RULES.happyMs - MIN
        })), false);
    });

    it('never right after an error or a failed save', () => {
        // The save failed after the good result.
        assert.equal(shouldAskForReview(history(), moment({
            happyAt: NOW - 5 * MIN,
            troubleAt: NOW - 4 * MIN
        })), false);
        // An error just before the good result still counts.
        assert.equal(shouldAskForReview(history(), moment({
            happyAt: NOW - MIN,
            troubleAt: NOW - 3 * MIN
        })), false);
        // Long enough ago, it doesn't.
        assert.equal(shouldAskForReview(history(), moment({
            happyAt: NOW - MIN,
            troubleAt: NOW - REVIEW_RULES.quietMs - 2 * MIN
        })), true);
    });

    it('never in the first 3 days', () => {
        for (const firstSeen of [null, '2026-12-21', '2026-12-19']) {
            assert.equal(
                shouldAskForReview(history({ firstSeen }), moment()),
                false,
                String(firstSeen)
            );
        }
        assert.equal(
            shouldAskForReview(history({ firstSeen: '2026-12-18' }),
                moment()),
            true
        );
    });

    it('at most once every 90 days', () => {
        const h = history({ firstSeen: '2025-01-01' });
        assert.equal(shouldAskForReview({ ...h, asks: ['2026-09-23'] },
            moment()), false);
        assert.equal(shouldAskForReview({ ...h, asks: ['2026-09-22'] },
            moment()), true);
    });

    it('at most 3 times in 365 days', () => {
        const h = history({
            firstSeen: '2025-01-01',
            asks: ['2026-01-05', '2026-04-10', '2026-08-01']
        });
        assert.equal(shouldAskForReview(h, moment()), false);
        // A year after the first one, there is room again.
        const later = NOW + 20 * 24 * 60 * MIN;
        assert.equal(shouldAskForReview(h, moment({
            now: later,
            happyAt: later - MIN
        })), true);
    });

    it('keeps a year of asks and repairs what was saved', () => {
        const h = recordAsk(history({
            asks: ['2025-06-01', '2026-03-01']
        }), '2026-12-21');
        assert.deepEqual(h.asks, ['2026-03-01', '2026-12-21']);
        assert.deepEqual(withReviewDefaults(null),
            { firstSeen: null, asks: [] });
        assert.deepEqual(withReviewDefaults({
            firstSeen: 'yesterday',
            asks: ['2026-05-01', 3, '2026-02-01']
        }), { firstSeen: null, asks: ['2026-02-01', '2026-05-01'] });
        assert.equal(daysBetween('2026-12-01', '2027-01-01'), 31);
    });
});
