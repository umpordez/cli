import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, LOCALES, setLocale, type Locale } from '../i18n';
import { PickerSheet } from './ui';

interface Props {
    visible: boolean;
    currentLocale: Locale;
    onClose: () => void;
}

export default function LanguagePicker({
    visible,
    currentLocale,
    onClose
}: Props) {
    const { t } = useTranslation();

    function pick(locale: Locale) {
        if (locale === currentLocale) {
            return;
        }
        setLocale(locale).catch(err => {
            console.error('[language-picker] setLocale failed', err);
        });
    }

    return (
        <PickerSheet<Locale>
            visible={visible}
            title={t('profile.languagePicker.title')}
            subtitle={t('profile.languagePicker.subtitle')}
            value={currentLocale}
            onPick={pick}
            onClose={onClose}
            testID="language"
            options={LOCALES.map(locale => ({
                value: locale,
                label: LANGUAGES[locale].name,
                left: (
                    <Text style={{ fontSize: 26, lineHeight: 30 }}>
                        {LANGUAGES[locale].flag}
                    </Text>
                )
            }))}
        />
    );
}
