import { ReactNode } from 'react';
import { Lock } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import config from '../config';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Button, Card, IconBadge, T } from './ui';

interface Props {
    children: ReactNode;
    onUpgrade?: () => void;
    headline?: string;
    description?: string;
}

/**
 * Renders `children` if the user is premium; otherwise a gentle
 * paywall card with an "Upgrade" button. Wrap any premium feature in
 * this: it keeps the gating out of the feature's own code.
 *
 * Headline and description default to the texts under `premiumGate.*`,
 * so most callers don't pass them.
 */
export default function PremiumGate({
    children,
    onUpgrade,
    headline,
    description
}: Props) {
    const { user } = useAuth();
    const { colors } = useTheme();
    const { t } = useTranslation();

    // Projects scaffolded without in-app purchases have nothing to
    // sell: every feature renders unlocked.
    if (!config.iap || user?.is_premium) {
        return <>{children}</>;
    }

    return (
        <Card style={{ alignItems: 'center', gap: 10, padding: 24 }}>
            <IconBadge background={colors.primaryLight} size={44}>
                <Lock size={20} color={colors.primary} />
            </IconBadge>
            <T variant="h3" center>
                {headline ?? t('premiumGate.defaultHeadline')}
            </T>
            <T variant="small" tone="textSec" center>
                {description ?? t('premiumGate.defaultDescription')}
            </T>
            {onUpgrade && (
                <Button
                    title={t('premiumGate.cta')}
                    onPress={onUpgrade}
                    style={{ marginTop: 4 }}
                />
            )}
        </Card>
    );
}
