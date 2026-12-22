/**
 * The store rating: the system review sheet at a happy moment, and
 * the store page behind "Rate the app" in the settings.
 *
 *   noteHappyMoment();  // a goal reached, a list finished
 *   noteTrouble();      // an error the person saw (error toasts
 *                       // already call it)
 *
 * Call noteHappyMoment() where your app made someone's day better;
 * the rules in ./review-prompt-plan.ts decide whether to ask. There
 * is no "rate us" screen of our own: when the platform can't show its
 * sheet, nothing happens, and the stores may also show nothing.
 */

import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import config from '../config';
import { today } from '../utils/date';
import {
    recordAsk,
    shouldAskForReview,
    withReviewDefaults,
    type ReviewHistory
} from './review-prompt-plan';

const KEY = '@{{PROJECT_SLUG}}:review-prompt';
// A beat after the result, so the person has seen it.
const ASK_DELAY_MS = 1500;

let happyAt: number | null = null;
let troubleAt: number | null = null;
let asking = false;

async function load(): Promise<ReviewHistory> {
    try {
        const raw = await AsyncStorage.getItem(KEY);
        return withReviewDefaults(raw ? JSON.parse(raw) : null);
    } catch (err) {
        console.error('[review] read failed', err);
        return withReviewDefaults(null);
    }
}

async function save(history: ReviewHistory): Promise<void> {
    await AsyncStorage.setItem(KEY, JSON.stringify(history));
}

function due(history: ReviewHistory): boolean {
    return shouldAskForReview(history, {
        now: Date.now(),
        happyAt,
        troubleAt
    });
}

/** On start: remembers the first day the app was opened. */
export async function initReviewPrompt(): Promise<void> {
    const history = await load();
    if (history.firstSeen) {
        return;
    }
    try {
        await save({ ...history, firstSeen: today() });
    } catch (err) {
        console.error('[review] first day not saved', err);
    }
}

/** Something went wrong: no ask for a while. */
export function noteTrouble(): void {
    troubleAt = Date.now();
}

/** A good result the person can feel: asks, if the rules allow. */
export function noteHappyMoment(): void {
    happyAt = Date.now();
    maybeAskForReview().catch(err => {
        console.error('[review] check failed', err);
    });
}

async function show(): Promise<void> {
    try {
        // Checked again: an error may have come while waiting.
        const history = await load();
        if (!due(history)) {
            return;
        }
        if (
            !await StoreReview.isAvailableAsync()
            || !await StoreReview.hasAction()
        ) {
            return;
        }
        await save(recordAsk(history, today()));
        await StoreReview.requestReview();
    } catch (err) {
        console.error('[review] ask failed', err);
    } finally {
        asking = false;
    }
}

async function maybeAskForReview(): Promise<void> {
    if (asking) {
        return;
    }
    const history = await load();
    if (asking || !due(history)) {
        return;
    }
    asking = true;
    setTimeout(() => {
        void show();
    }, ASK_DELAY_MS);
}

/**
 * The app's page in this platform's store, or null while its id in
 * src/config.ts is empty: the "Rate the app" row hides itself.
 */
export function storePageUrl(): string | null {
    const { appStoreId, playPackage } = config.store;
    if (Platform.OS === 'ios' && appStoreId) {
        return `https://apps.apple.com/app/id${appStoreId}`
            + '?action=write-review';
    }
    if (Platform.OS === 'android' && playPackage) {
        return 'https://play.google.com/store/apps/details'
            + `?id=${playPackage}`;
    }
    return null;
}

/** Opens the store page, where a rating can always be left. */
export async function openStorePage(): Promise<void> {
    const url = storePageUrl();
    if (!url) {
        return;
    }
    try {
        await Linking.openURL(url);
    } catch (err) {
        console.error('[review] store page not opened', err);
    }
}
