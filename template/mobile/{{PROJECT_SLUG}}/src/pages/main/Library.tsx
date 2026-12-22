import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import PremiumGate from '../../components/PremiumGate';
import { Card, Screen, Section, T } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { AppStackParamList } from '../../routes/types';

type Nav = NativeStackNavigationProp<AppStackParamList>;

/**
 * Mixed free + premium content. The library tab is the canonical
 * place to surface premium features alongside free ones, so people
 * see what they are missing without being walled off from the rest
 * of the app.
 */
export default function LibraryScreen() {
    const { signed, isPremium } = useAuth();
    const { t } = useTranslation();
    const navigation = useNavigation<Nav>();

    return (
        <Screen title={t('library.title')} subtitle={t('library.sub')}>
            <Section title={t('library.sectionFree')}>
                <Card style={{ gap: 4 }}>
                    <T variant="bodyStrong">
                        {t('library.freeCard.title')}
                    </T>
                    <T variant="small" tone="textSec">
                        {t('library.freeCard.body')}
                    </T>
                </Card>
            </Section>

            <Section title={t('library.sectionPremium')}>
                <PremiumGate
                    headline={t('library.gateHeadline')}
                    description={signed
                        ? t('library.gateDescriptionSigned')
                        : t('library.gateDescriptionAnonymous')}
                    onUpgrade={() => navigation.navigate('AuthStack')}
                >
                    <Card style={{ gap: 4 }}>
                        <T variant="bodyStrong">
                            {t('library.premiumCard.title')}
                        </T>
                        <T variant="small" tone="textSec">
                            {t('library.premiumCard.body')}
                        </T>
                    </Card>
                </PremiumGate>
            </Section>

            {!isPremium && (
                <T variant="small" tone="textMuted" center>
                    {signed
                        ? t('library.freeAccountNote')
                        : t('library.anonymousNote')}
                </T>
            )}
        </Screen>
    );
}
