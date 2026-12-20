import { Pressable, View } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import T from './Text';

interface Props<V extends string> {
    options: Array<{ value: V; label: string }>;
    value: V;
    onChange: (value: V) => void;
    // Each option gets `<testID>-<value>`, for e2e and screenshot flows.
    testID?: string;
}

/** One choice out of a few, side by side. */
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
                const on = o.value === value;
                return (
                    <Pressable
                        key={o.value}
                        onPress={() => onChange(o.value)}
                        testID={testID && `${testID}-${o.value}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        style={{
                            flex: 1,
                            paddingVertical: 8,
                            borderRadius: 10,
                            alignItems: 'center',
                            backgroundColor: on ? colors.card : 'transparent'
                        }}
                    >
                        <T
                            variant="small"
                            tone={on ? 'text' : 'textSec'}
                            style={{ fontWeight: on ? '700' : '500' }}
                        >
                            {o.label}
                        </T>
                    </Pressable>
                );
            })}
        </View>
    );
}
