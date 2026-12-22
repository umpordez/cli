import { View } from 'react-native';
import { Compass, Layers, LockOpen } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Card, IconBadge, Screen, T } from '../../components/ui';
import { useTheme } from '../../contexts/ThemeContext';

// One look per card, the same in every language.
const LOOKS = [
    { Icon: Compass, tone: 'primary' },
    { Icon: Layers, tone: 'accent' },
    { Icon: LockOpen, tone: 'success' }
] as const;

export default function ExploreScreen() {
    const { colors } = useTheme();
    const { t } = useTranslation();

    // returnObjects gives the array itself, not a string.
    const cards = t('explore.cards', { returnObjects: true }) as
        unknown as Array<{ title: string; body: string }>;

    return (
        <Screen title={t('explore.title')} subtitle={t('explore.sub')}>
            {cards.map((card, i) => {
                const { Icon, tone } = LOOKS[i % LOOKS.length];
                return (
                    <Card
                        key={card.title}
                        style={{ flexDirection: 'row', gap: 14 }}
                    >
                        <IconBadge background={colors[`${tone}Light`]}>
                            <Icon size={20} color={colors[tone]} />
                        </IconBadge>
                        <View style={{ flex: 1, gap: 2 }}>
                            <T variant="bodyStrong">{card.title}</T>
                            <T variant="small" tone="textSec">
                                {card.body}
                            </T>
                        </View>
                    </Card>
                );
            })}
        </Screen>
    );
}
