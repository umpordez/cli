import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, Screen, T } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { OnboardingStackParamList, Start } from '@/routes/types';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Onboarding'>;

type Tone = 'primary' | 'accent' | 'success' | 'warning';

const START_OPTIONS: Array<{ id: Start; tone: Tone }> = [
    { id: 'work', tone: 'primary' },
    { id: 'learn', tone: 'accent' },
    { id: 'life', tone: 'success' },
    { id: 'other', tone: 'warning' }
];

export default function OnboardingScreen({ navigation }: Props) {
    const { colors } = useTheme();
    const { completeOnboarding } = useAuth();
    const { t } = useTranslation();

    function skipOnboarding() {
        completeOnboarding().catch(err => {
            console.error('[onboarding] not completed:', err);
        });
    }

    return (
        <Screen
            title={t('onboarding.question.title')}
            subtitle={t('onboarding.question.sub')}
            right={(
                <Button
                    title={t('common.skip')}
                    variant="ghost"
                    size="sm"
                    onPress={skipOnboarding}
                    testID="onboarding-skip"
                />
            )}
            contentStyle={s.content}
        >
            {START_OPTIONS.map(({ id, tone }) => (
                <Card
                    key={id}
                    style={s.option}
                    onPress={() => navigation.navigate(
                        'FirstAction', { start: id }
                    )}
                    accessibilityLabel={t(`onboarding.starts.${id}.label`)}
                    testID={`onboarding-option-${id}`}
                >
                    <View
                        style={[s.dot, { backgroundColor: colors[tone] }]}
                    />
                    <View style={s.optionText}>
                        <T variant="bodyStrong">
                            {t(`onboarding.starts.${id}.label`)}
                        </T>
                        <T variant="small" tone="textSec">
                            {t(`onboarding.starts.${id}.sub`)}
                        </T>
                    </View>
                </Card>
            ))}
        </Screen>
    );
}

const s = StyleSheet.create({
    content: { paddingTop: 20 },
    option: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16
    },
    optionText: { flex: 1, gap: 2 },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4
    }
});
