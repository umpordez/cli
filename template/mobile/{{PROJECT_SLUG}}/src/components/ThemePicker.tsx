import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';
import type { Skin, ThemeMode } from '../theme/colors';
import { SKINS } from '../theme/colors';
import { Card, PickerSheet, Row, Segmented } from './ui';

const MODES: ThemeMode[] = ['light', 'dark', 'system'];

export default function ThemePicker() {
    const { t } = useTranslation();
    const { isDark, mode, setMode, skin, setSkin } = useTheme();
    const [skinsOpen, setSkinsOpen] = useState<boolean>(false);

    function swatch(s: Skin) {
        const p = isDark ? s.dark : s.light;
        return (
            <View
                style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: p.primary
                }}
            >
                <View
                    style={{
                        position: 'absolute',
                        right: 3,
                        bottom: 3,
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        borderWidth: 1.5,
                        borderColor: p.card,
                        backgroundColor: p.accent
                    }}
                />
            </View>
        );
    }

    return (
        <Card style={{ gap: 12 }}>
            <Row
                left={swatch(skin)}
                title={t(`skins.${skin.id}`)}
                subtitle={t('theme.skin')}
                onPress={() => setSkinsOpen(true)}
                testID="skin-row"
            />
            <Segmented<ThemeMode>
                value={mode}
                onChange={setMode}
                testID="theme"
                options={MODES.map(m => ({
                    value: m,
                    label: t(`theme.${m}`)
                }))}
            />
            <PickerSheet
                visible={skinsOpen}
                title={t('theme.skin')}
                value={skin.id}
                onPick={setSkin}
                onClose={() => setSkinsOpen(false)}
                testID="skin"
                options={SKINS.map(s => ({
                    value: s.id,
                    label: t(`skins.${s.id}`),
                    left: swatch(s)
                }))}
            />
        </Card>
    );
}
