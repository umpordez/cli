import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LanguagePicker from '../components/LanguagePicker';
import ThemePicker from '../components/ThemePicker';
import { Row, RowGroup, Screen, Section, T } from '../components/ui';
import { getCurrentLocale, LANGUAGES } from '../i18n';

export default function SettingsScreen() {
    // useTranslation re-renders on locale change, so reading the
    // locale directly always yields the current one.
    const { t } = useTranslation();
    const locale = getCurrentLocale();
    const [languageOpen, setLanguageOpen] = useState<boolean>(false);

    return (
        <Screen title={t('settings.title')}>
            <Section title={t('settings.appearance')}>
                <ThemePicker />
            </Section>

            <Section title={t('settings.language')}>
                <RowGroup>
                    <Row
                        left={<T variant="h2">{LANGUAGES[locale].flag}</T>}
                        title={LANGUAGES[locale].name}
                        onPress={() => setLanguageOpen(true)}
                        testID="language-row"
                    />
                </RowGroup>
            </Section>

            <LanguagePicker
                visible={languageOpen}
                currentLocale={locale}
                onClose={() => setLanguageOpen(false)}
            />
        </Screen>
    );
}
