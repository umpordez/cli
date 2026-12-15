/**
 * i18n setup. Which languages exist: ./locales/index.ts.
 *
 * The first render uses the device language (or the default one, when
 * the app doesn't speak it). A choice made in the app — setLocale() —
 * is saved and wins on the next boots.
 */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    DEFAULT_LOCALE,
    matchLocale,
    resources,
    type Locale,
    type Messages
} from './locales';

const STORAGE_KEY = '@{{PROJECT_SLUG}}:locale';

void i18n
    .use(initReactI18next)
    .init({
        resources,
        lng: matchLocale(Localization.getLocales()[0]?.languageTag),
        fallbackLng: DEFAULT_LOCALE,
        interpolation: { escapeValue: false }
    });

// Not awaited at boot — the wrong language for one frame is preferable
// to delaying first paint.
AsyncStorage.getItem(STORAGE_KEY)
    .then(async saved => {
        if (saved) {
            await i18n.changeLanguage(matchLocale(saved));
        }
    })
    .catch(err => console.warn('[i18n] saved locale error:', err));

export async function setLocale(locale: Locale): Promise<void> {
    await i18n.changeLanguage(locale);
    await AsyncStorage.setItem(STORAGE_KEY, locale);
}

export function getCurrentLocale(): Locale {
    return matchLocale(i18n.language);
}

export default i18n;

export * from './locales';

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        resources: { translation: Messages };
    }
}
