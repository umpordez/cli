import { useState } from 'react';
import { View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import LanguagePicker from '../components/LanguagePicker';
import ThemePicker from '../components/ThemePicker';
import { Card, Screen, Section, T } from '../components/ui';
import { useTheme } from '../contexts/ThemeContext';
import { getCurrentLocale, LANGUAGES } from '../i18n';

export default function SettingsScreen() {
    const { colors } = useTheme();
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
                <Card
                    onPress={() => setLanguageOpen(true)}
                    accessibilityLabel={t('settings.language')}
                    testID="language-row"
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10
                        }}
                    >
                        <T variant="h3">{LANGUAGES[locale].flag}</T>
                        <T style={{ flex: 1 }}>{LANGUAGES[locale].name}</T>
                        <ChevronRight size={18} color={colors.textSec} />
                    </View>
                </Card>
            </Section>

            <LanguagePicker
                visible={languageOpen}
                currentLocale={locale}
                onClose={() => setLanguageOpen(false)}
            />
        </Screen>
    );
}
