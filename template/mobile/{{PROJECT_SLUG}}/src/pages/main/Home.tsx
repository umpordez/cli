import { View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Card, IconBadge, Screen, T } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

export default function HomeScreen() {
    const { colors } = useTheme();
    const { user, signed } = useAuth();
    const { t } = useTranslation();

    const name = user?.display_name ?? user?.name ?? user?.email ?? '';

    return (
        <Screen>
            <View style={{ gap: 4 }}>
                <T variant="label">{t('home.eyebrow')}</T>
                <T variant="display">
                    {signed
                        ? t('home.greetingSigned', { name })
                        : t('home.greetingAnonymous')}
                </T>
            </View>
            <T tone="textSec">
                {t('home.body')}
                <T variant="mono">src/pages/main/Home.tsx</T>
                {!signed && t('home.bodyAnonymousSuffix')}
            </T>

            <Card variant="hero" style={{ gap: 6 }}>
                <IconBadge background={colors.heroGlass}>
                    <Sparkles size={20} color={colors.onHero} />
                </IconBadge>
                <T
                    variant="label"
                    tone="onHeroSoft"
                    style={{ marginTop: 6 }}
                >
                    {t('home.cardLabel')}
                </T>
                <T variant="h2" tone="onHero">{t('home.cardTitle')}</T>
                <T variant="small" tone="onHeroSoft">
                    {t('home.cardBody')}
                </T>
            </Card>
        </Screen>
    );
}
