import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import T from './Text';

interface Props {
    title: string;
    subtitle?: string;
    // Receives the ink of the tile, so the icon matches its text.
    icon: (color: string) => ReactNode;
    onPress: () => void;
    // 'hero': the one main action, on the brand gradient, full width.
    // Default: a compact tile for a grid of secondary actions.
    variant?: 'default' | 'hero';
    // Tint of the icon badge of a default tile.
    tone?: 'primary' | 'accent' | 'success' | 'warning';
    testID?: string;
}

/** A big tap target that starts something: icon, short title, a line. */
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
                // Two default tiles share a row; a hero takes it all.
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
