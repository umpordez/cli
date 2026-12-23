import { {{DATE_FNS_NAMES}}, type DayPickerLocale } from 'react-day-picker/locale';
import { useTranslation } from 'react-i18next';
import { matchLocale, type Locale } from './locales';

const DATE_LOCALES: Record<Locale, DayPickerLocale> = {
    {{DATE_FNS_ENTRIES}}
};

export function useDateLocale(): DayPickerLocale {
    const { i18n } = useTranslation();
    return DATE_LOCALES[matchLocale(i18n.language)];
}
