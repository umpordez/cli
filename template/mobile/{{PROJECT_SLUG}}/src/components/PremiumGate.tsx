import type { ReactNode } from 'react';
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

export default function PremiumGate({
    children,
    onUpgrade,
    headline,
    description
}: Props) {
    const { user } = useAuth();
    const { colors } = useTheme();
    const { t } = useTranslation();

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
