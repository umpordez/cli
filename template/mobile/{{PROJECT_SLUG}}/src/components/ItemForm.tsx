import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { showToast } from '@/components/ToastConfig';
import { useTheme } from '@/contexts/ThemeContext';
import { createItem } from '@/services/items';

interface Props {
    initialTitle?: string;
    cta: string;
    onSaved: () => void;
    testID?: string | undefined;
}

export default function ItemForm({
    initialTitle = '',
    cta,
    onSaved,
    testID
}: Props) {
    const { colors } = useTheme();
    const { t } = useTranslation();
    const [title, setTitle] = useState<string>(initialTitle);
    const [saving, setSaving] = useState<boolean>(false);

    const value = title.trim();

    async function handleSave() {
        if (!value || saving) {
            return;
        }
        setSaving(true);
        try {
            await createItem(value);
            setTitle('');
            onSaved();
        } catch (err) {
            console.error('[items] not saved:', err);
            showToast('error', t('errors.generic'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <TextInput
                style={[
                    s.input,
                    {
                        backgroundColor: colors.card,
                        borderColor: colors.borderStrong,
                        color: colors.text
                    }
                ]}
                value={title}
                onChangeText={setTitle}
                onSubmitEditing={() => void handleSave()}
                returnKeyType="done"
                accessibilityLabel={t('action.placeholder')}
                placeholder={t('action.placeholder')}
                placeholderTextColor={colors.textMuted}
            />
            <Button
                title={cta}
                variant="gradient"
                size="lg"
                onPress={() => void handleSave()}
                disabled={!value}
                loading={saving}
                {...testID !== undefined && { testID }}
                full
            />
        </>
    );
}

const s = StyleSheet.create({
    input: {
        minHeight: 56,
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 16,
        fontSize: 17
    }
});
