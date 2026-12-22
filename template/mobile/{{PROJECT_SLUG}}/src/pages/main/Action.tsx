import { Sparkles } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, IconBadge, Screen, T } from '../../components/ui';
import { useTheme } from '../../contexts/ThemeContext';
import { noteHappyMoment } from '../../services/review-prompt';

/**
 * The center-tab CTA screen. Replace this with the primary action of
 * your product: start a session, create an entry, scan something.
 *
 * Free for everyone. Premium gates apply to specific *features* of
 * the action, not the action itself: keep the front door open so
 * people get value before they pay.
 */
export default function ActionScreen() {
    const { colors } = useTheme();
    const { t } = useTranslation();

    // Where your product's main flow starts.
    function handleStart() {
        console.info('[action] start');
        // Move this to where the flow ends well (a goal reached, a
        // session finished): it is the moment a store rating may be
        // asked for, by the rules in services/review-prompt-plan.ts.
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
