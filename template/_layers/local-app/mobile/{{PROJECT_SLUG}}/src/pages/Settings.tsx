import { useState } from 'react';
import {
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import LanguagePicker from '../components/LanguagePicker';
import { useTheme } from '../contexts/ThemeContext';
import { getCurrentLocale, LANGUAGES } from '../i18n';

export default function SettingsScreen() {
    const { colors, isDark, toggle } = useTheme();
    // useTranslation re-renders on locale change, so reading the
    // locale directly always yields the current one.
    const { t } = useTranslation();
    const locale = getCurrentLocale();
    const [languageOpen, setLanguageOpen] = useState<boolean>(false);

    const row = [
        s.row,
        { backgroundColor: colors.card, borderColor: colors.border }
    ];

    return (
        <SafeAreaView
            style={[s.screen, { backgroundColor: colors.bg }]}
            edges={['top', 'left', 'right']}
        >
            <Text style={[s.title, { color: colors.text }]}>
                {t('settings.title')}
            </Text>

            <View style={row}>
                <Text style={[s.label, { color: colors.text }]}>
                    {t('settings.darkTheme')}
                </Text>
                <Switch
                    style={s.switch}
                    value={isDark}
                    onValueChange={toggle}
                    trackColor={{ true: colors.primary }}
                    accessibilityLabel={t('settings.darkTheme')}
                />
            </View>

            <TouchableOpacity
                style={row}
                onPress={() => setLanguageOpen(true)}
                accessibilityRole="button"
            >
                <Text style={[s.label, { color: colors.text }]}>
                    {t('settings.language')}
                </Text>
                <Text style={{ color: colors.textSec }}>
                    {LANGUAGES[locale].name}
                </Text>
                <ChevronRight size={18} color={colors.textSec} />
            </TouchableOpacity>

            <LanguagePicker
                visible={languageOpen}
                currentLocale={locale}
                onClose={() => setLanguageOpen(false)}
            />
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    screen: { flex: 1, paddingHorizontal: 20 },
    title: {
        fontSize: 28,
        fontWeight: '700',
        marginTop: 16,
        marginBottom: 20
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 56,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderRadius: 12,
        marginBottom: 10
    },
    label: { flex: 1, fontSize: 16 },
    // iOS switches default to alignSelf: 'flex-start'.
    switch: { alignSelf: 'center' }
});
