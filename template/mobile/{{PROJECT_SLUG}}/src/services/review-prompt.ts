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

const STORAGE_KEY = '@{{PROJECT_SLUG}}:review-prompt';
const ASK_DELAY_MS = 1500;

let happyAt: number | null = null;
let troubleAt: number | null = null;
let asking = false;

async function load(): Promise<ReviewHistory> {
    try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        return withReviewDefaults(raw ? JSON.parse(raw) : null);
    } catch (err) {
        console.error('[review] read failed', err);
        return withReviewDefaults(null);
    }
}

async function save(history: ReviewHistory): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

function shouldAsk(history: ReviewHistory): boolean {
    return shouldAskForReview(history, {
        now: Date.now(),
        happyAt,
        troubleAt
    });
}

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

export function noteTrouble(): void {
    troubleAt = Date.now();
}

export function noteHappyMoment(): void {
    happyAt = Date.now();
    maybeAskForReview().catch(err => {
        console.error('[review] check failed', err);
    });
}

async function show(): Promise<void> {
    try {
        const history = await load();
        if (!shouldAsk(history)) {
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
    if (asking || !shouldAsk(history)) {
        return;
    }
    asking = true;
    setTimeout(() => {
        void show();
    }, ASK_DELAY_MS);
}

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
