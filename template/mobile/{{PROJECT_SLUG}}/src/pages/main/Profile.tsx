import { useState } from 'react';
import { LogIn, LogOut, Sparkles, Star } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import LanguagePicker from '../../components/LanguagePicker';
import ThemePicker from '../../components/ThemePicker';
import {
    Button,
    Card,
    Chip,
    IconBadge,
    Row,
    RowGroup,
    Screen,
    Section,
    T
} from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useDialog } from '../../contexts/DialogContext';
import { useTheme } from '../../contexts/ThemeContext';
import { getCurrentLocale, LANGUAGES } from '../../i18n';
import { AppStackParamList } from '../../routes/types';
import { openStorePage, storePageUrl } from '../../services/review-prompt';

type Nav = NativeStackNavigationProp<AppStackParamList>;

export default function ProfileScreen() {
    const { colors } = useTheme();
    const { signed, user, signOut, isPremium } = useAuth();
    const { t } = useTranslation();
    const dialog = useDialog();
    // useTranslation re-renders on locale change so reading directly
    // here always yields the current locale.
    const locale = getCurrentLocale();
    const [languageOpen, setLanguageOpen] = useState<boolean>(false);
    const navigation = useNavigation<Nav>();

    async function handleSignOut() {
        const ok = await dialog.confirm({
            title: t('common.signOutConfirmTitle'),
            message: t('common.signOutConfirmBody'),
            confirmLabel: t('common.signOut'),
            destructive: true
        });
        if (!ok) {
            return;
        }
        try {
            await signOut();
        } catch (err) {
            console.warn('[profile] signOut error:', err);
        }
    }

    return (
        <Screen title={t('profile.title')}>
            {!signed && (
                <Card variant="hero" style={{ gap: 8 }}>
                    <IconBadge background={colors.heroGlass}>
                        <Sparkles size={20} color={colors.onHero} />
                    </IconBadge>
                    <T variant="h3" tone="onHero" style={{ marginTop: 4 }}>
                        {t('profile.signInCard.title')}
                    </T>
                    <T variant="small" tone="onHeroSoft">
                        {t('profile.signInCard.body')}
                    </T>
                    <Button
                        title={t('profile.signInCard.cta')}
                        variant="light"
                        icon={<LogIn size={16} color={colors.gradient[0]} />}
                        onPress={() => navigation.navigate('AuthStack')}
                        style={{ marginTop: 6 }}
                        full
                    />
                </Card>
            )}

            {signed && (
                <RowGroup>
                    <Row
                        title={user?.display_name ?? user?.name ?? '—'}
                        subtitle={t('profile.nameLabel')}
                    />
                    <Row
                        title={user?.email ?? '—'}
                        subtitle={t('profile.emailLabel')}
                        titleLines={1}
                    />
                    <Row
                        title={t('profile.planLabel')}
                        right={(
                            <Chip
                                label={isPremium
                                    ? t('profile.planPremium')
                                    : t('profile.planFree')}
                                selected={isPremium}
                                size="sm"
                            />
                        )}
                    />
                </RowGroup>
            )}

            <Section title={t('profile.appearance')}>
                <ThemePicker />
            </Section>

            <Section title={t('profile.languageLabel')}>
                <RowGroup>
                    <Row
                        left={<T variant="h2">{LANGUAGES[locale].flag}</T>}
                        title={LANGUAGES[locale].name}
                        onPress={() => setLanguageOpen(true)}
                        testID="language-row"
                    />
                </RowGroup>
            </Section>

            {/* Shows once the store ids are in src/config.ts. */}
            {!!storePageUrl() && (
                <RowGroup>
                    <Row
                        left={<Star size={20} color={colors.primary} />}
                        title={t('profile.rateApp')}
                        onPress={() => {
                            void openStorePage();
                        }}
                        testID="rate-row"
                    />
                </RowGroup>
            )}

            {signed && (
                <Button
                    title={t('profile.signOut')}
                    variant="ghost"
                    icon={<LogOut size={18} color={colors.textSec} />}
                    onPress={() => {
                        void handleSignOut();
                    }}
                    style={{ marginTop: 8 }}
                    full
                />
            )}

            <LanguagePicker
                visible={languageOpen}
                currentLocale={locale}
                onClose={() => setLanguageOpen(false)}
            />
        </Screen>
    );
}
