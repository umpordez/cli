import { {{DATE_FNS_NAMES}}, type Locale as DateLocale } from 'date-fns/locale';
import { useTranslation } from 'react-i18next';
import { matchLocale, type Locale } from './locales';

// One date-fns locale per language in ./locales.
const DATE_LOCALES: Record<Locale, DateLocale> = {
    {{DATE_FNS_ENTRIES}}
};

/** date-fns locale of the current language, for the date pickers. */
export function useDateLocale(): DateLocale {
    const { i18n } = useTranslation();
    return DATE_LOCALES[matchLocale(i18n.language)];
}
