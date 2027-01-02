import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import Sheet from '../Sheet';
import T from './Text';

export interface PickerOption<V extends string> {
    value: V;
    label: string;
    caption?: string;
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
    testID?: string;
}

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
                    const isSelected = option.value === value;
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
                            accessibilityState={{ checked: isSelected }}
                            style={({ pressed }) => ({
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 14,
                                minHeight: 56,
                                paddingVertical: 12,
                                paddingHorizontal: 16,
                                borderRadius: 16,
                                borderWidth: 1,
                                borderColor: isSelected
                                    ? colors.primary
                                    : colors.border,
                                backgroundColor: isSelected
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
                            {isSelected && (
                                <Check size={18} color={colors.primary} />
                            )}
                        </Pressable>
                    );
                })}
            </View>
        </Sheet>
    );
}
