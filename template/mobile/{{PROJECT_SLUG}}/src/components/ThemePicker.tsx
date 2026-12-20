import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';
import { SKINS, ThemeMode } from '../theme/colors';
import { Card, Segmented, T } from './ui';

const MODES: ThemeMode[] = ['light', 'dark', 'system'];

/** Skin swatches + light / dark / system. Both are saved. */
export default function ThemePicker() {
    const { t } = useTranslation();
    const { colors, isDark, mode, setMode, skin, setSkin } = useTheme();

    return (
        <Card style={{ gap: 16 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
                {SKINS.map(s => {
                    const p = isDark ? s.dark : s.light;
                    const on = s.id === skin.id;
                    return (
                        <Pressable
                            key={s.id}
                            onPress={() => setSkin(s.id)}
                            accessibilityRole="button"
                            accessibilityLabel={s.name}
                            accessibilityState={{ selected: on }}
                            style={{ flex: 1, alignItems: 'center', gap: 6 }}
                        >
                            <View
                                style={{
                                    padding: 3,
                                    borderRadius: 17,
                                    borderWidth: 2,
                                    borderColor: on
                                        ? colors.primary
                                        : 'transparent'
                                }}
                            >
                                <View
                                    style={{
                                        width: 44,
                                        height: 44,
                                        borderRadius: 12,
                                        backgroundColor: p.primary,
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}
                                >
                                    {on && (
                                        <Check size={18} color={p.onPrimary} />
                                    )}
                                    <View
                                        style={{
                                            position: 'absolute',
                                            right: 4,
                                            bottom: 4,
                                            width: 12,
                                            height: 12,
                                            borderRadius: 6,
                                            borderWidth: 1.5,
                                            borderColor: p.card,
                                            backgroundColor: p.accent
                                        }}
                                    />
                                </View>
                            </View>
                            <T
                                variant="caption"
                                tone={on ? 'text' : 'textSec'}
                                numberOfLines={1}
                            >
                                {s.name}
                            </T>
                        </Pressable>
                    );
                })}
            </View>
            <Segmented<ThemeMode>
                value={mode}
                onChange={setMode}
                testID="theme"
                options={MODES.map(m => ({
                    value: m,
                    label: t(`theme.${m}`)
                }))}
            />
        </Card>
    );
}
