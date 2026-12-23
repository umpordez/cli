import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import T from './Text';

interface Props {
    title: string;
    subtitle?: string;
    icon: (color: string) => ReactNode;
    onPress: () => void;
    variant?: 'default' | 'hero';
    tone?: 'primary' | 'accent' | 'success' | 'warning';
    testID?: string;
}

export default function Tile({
    title,
    subtitle,
    icon,
    onPress,
    variant = 'default',
    tone = 'primary',
    testID
}: Props) {
    const { colors } = useTheme();
    const hero = variant === 'hero';
    const badge = (
        <View
            style={{
                width: hero ? 48 : 40,
                height: hero ? 48 : 40,
                borderRadius: hero ? 24 : 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: hero
                    ? colors.heroGlass
                    : colors[`${tone}Light`]
            }}
        >
            {icon(hero ? colors.onHero : colors[tone])}
        </View>
    );
    const texts = (
        <View style={{ flexShrink: 1, flexGrow: hero ? 1 : 0, gap: 2 }}>
            <T
                variant={hero ? 'h3' : 'bodyStrong'}
                tone={hero ? 'onHero' : 'text'}
                numberOfLines={2}
            >
                {title}
            </T>
            {!!subtitle && (
                <T
                    variant="small"
                    color={hero ? colors.onHeroSoft : colors.textSec}
                    numberOfLines={2}
                >
                    {subtitle}
                </T>
            )}
        </View>
    );
    return (
        <Pressable
            onPress={onPress}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityHint={subtitle}
            style={({ pressed }) => ({
                flexGrow: 1,
                flexBasis: hero ? '100%' : '45%',
                borderRadius: 20,
                overflow: 'hidden',
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.98 : 1 }]
            })}
        >
            {hero ? (
                <LinearGradient
                    colors={colors.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 14,
                        minHeight: 84,
                        padding: 18
                    }}
                >
                    {badge}
                    {texts}
                    <ChevronRight size={20} color={colors.onHero} />
                </LinearGradient>
            ) : (
                <View
                    style={{
                        flex: 1,
                        gap: 10,
                        minHeight: 112,
                        padding: 14,
                        borderRadius: 20,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.card
                    }}
                >
                    {badge}
                    {texts}
                </View>
            )}
        </Pressable>
    );
}
