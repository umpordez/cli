import { Pressable, View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import T from './Text';

interface Props<V extends string> {
    options: Array<{ value: V; label: string }>;
    value: V;
    onChange: (value: V) => void;
    testID?: string;
}

export default function Segmented<V extends string>({
    options,
    value,
    onChange,
    testID
}: Props<V>) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                backgroundColor: colors.bgSoft,
                borderRadius: 12,
                padding: 3
            }}
        >
            {options.map(o => {
                const isSelected = o.value === value;
                return (
                    <Pressable
                        key={o.value}
                        onPress={() => onChange(o.value)}
                        testID={testID && `${testID}-${o.value}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        style={{
                            flex: 1,
                            minHeight: 36,
                            justifyContent: 'center',
                            paddingVertical: 8,
                            paddingHorizontal: 4,
                            borderRadius: 10,
                            alignItems: 'center',
                            backgroundColor: isSelected
                                ? colors.card
                                : 'transparent'
                        }}
                    >
                        <T
                            variant="small"
                            tone={isSelected ? 'text' : 'textSec'}
                            style={{ fontWeight: isSelected ? '700' : '500' }}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                        >
                            {o.label}
                        </T>
                    </Pressable>
                );
            })}
        </View>
    );
}
