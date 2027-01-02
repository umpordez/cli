import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import ItemForm from '@/components/ItemForm';
import { Screen, T } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import type { OnboardingStackParamList } from '@/routes/types';

type Props = NativeStackScreenProps<
    OnboardingStackParamList,
    'FirstAction'
>;

export default function FirstActionScreen({ route }: Props) {
    const { completeOnboarding } = useAuth();
    const { t } = useTranslation();

    function finishOnboarding() {
        completeOnboarding().catch(err => {
            console.error('[onboarding] not completed:', err);
        });
    }

    return (
        <Screen back>
            <T variant="title">{t('onboarding.firstAction.title')}</T>
            <T tone="textSec">{t('onboarding.firstAction.body')}</T>
            <ItemForm
                initialTitle={t(
                    `onboarding.starts.${route.params.start}.first`
                )}
                cta={t('onboarding.firstAction.cta')}
                onSaved={finishOnboarding}
                testID="onboarding-finish"
            />
        </Screen>
    );
}
