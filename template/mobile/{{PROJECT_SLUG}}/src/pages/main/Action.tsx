import { Sparkles } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, IconBadge, Screen, T } from '@/components/ui';
import { useTheme } from '@/contexts/ThemeContext';
import { noteHappyMoment } from '@/services/review-prompt';

export default function ActionScreen() {
    const { colors } = useTheme();
    const { t } = useTranslation();

    function handleStart() {
        console.info('[action] start');
        noteHappyMoment();
    }

    return (
        <Screen
            scroll={false}
            contentStyle={{
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14
            }}
        >
            <IconBadge background={colors.primaryLight} size={80}>
                <Sparkles size={32} color={colors.primary} />
            </IconBadge>
            <T variant="title" center>{t('action.title')}</T>
            <T tone="textSec" center>{t('action.body')}</T>
            <Button
                title={t('action.cta')}
                variant="gradient"
                size="lg"
                onPress={handleStart}
                style={{ marginTop: 10, minWidth: 200 }}
            />
        </Screen>
    );
}
