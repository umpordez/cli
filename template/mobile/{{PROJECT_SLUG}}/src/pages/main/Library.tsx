//: if iap
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
//: end
import { useTranslation } from 'react-i18next';
//: if iap
import PremiumGate from '@/components/PremiumGate';
//: end
import { Card, Screen, Section, T } from '@/components/ui';
//: if iap
import { useAuth } from '@/contexts/AuthContext';
import type { AppStackParamList } from '@/routes/types';

type Nav = NativeStackNavigationProp<AppStackParamList>;
//: end

export default function LibraryScreen() {
    //: if iap
    const { signed, isPremium } = useAuth();
    const navigation = useNavigation<Nav>();
    //: end
    const { t } = useTranslation();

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
            //: if iap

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
            //: end
        </Screen>
    );
}
