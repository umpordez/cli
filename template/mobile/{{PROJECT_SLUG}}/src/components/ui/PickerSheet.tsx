import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import Sheet from '../Sheet';
import T from './Text';

export interface PickerOption<V extends string> {
    value: V;
    label: string;
    // A second line: what the option means.
    caption?: string;
    // Before the label: a flag, a swatch, an icon.
    left?: ReactNode;
}

interface Props<V extends string> {
    visible: boolean;
    title: string;
    subtitle?: string;
    options: PickerOption<V>[];
    value: V;
    onPick: (value: V) => void;
    onClose: () => void;
    // Each option gets `<testID>-<value>`.
    testID?: string;
}

/**
 * Picks one thing from a list, in a bottom sheet: for a choice made
 * rarely (language, skin, a unit). One made all the time, or between
 * two or three short words, reads better as a `Segmented`.
 */
export default function PickerSheet<V extends string>({
    visible,
    title,
    subtitle,
    options,
    value,
    onPick,
    onClose,
    testID
}: Props<V>) {
    const { colors } = useTheme();

    return (
        <Sheet visible={visible} onClose={onClose} title={title}>
            {!!subtitle && <T tone="textSec">{subtitle}</T>}
            <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
                {options.map(option => {
                    const on = option.value === value;
                    return (
                        <Pressable
                            key={option.value}
                            onPress={() => {
                                onPick(option.value);
                                onClose();
                            }}
                            testID={testID && `${testID}-${option.value}`}
                            accessibilityRole="radio"
                            accessibilityLabel={option.label}
                            accessibilityHint={option.caption}
                            accessibilityState={{ checked: on }}
                            style={({ pressed }) => ({
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 14,
                                minHeight: 56,
                                paddingVertical: 12,
                                paddingHorizontal: 16,
                                borderRadius: 16,
                                borderWidth: 1,
                                borderColor: on
                                    ? colors.primary
                                    : colors.border,
                                backgroundColor: on
                                    ? colors.primaryLight
                                    : colors.card,
                                opacity: pressed ? 0.6 : 1
                            })}
                        >
                            {option.left}
                            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                                <T variant="bodyStrong">{option.label}</T>
                                {!!option.caption && (
                                    <T variant="small" tone="textSec">
                                        {option.caption}
                                    </T>
                                )}
                            </View>
                            {on && (
                                <Check size={18} color={colors.primary} />
                            )}
                        </Pressable>
                    );
                })}
            </View>
        </Sheet>
    );
}
