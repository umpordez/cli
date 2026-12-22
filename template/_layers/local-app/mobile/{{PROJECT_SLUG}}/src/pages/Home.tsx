import { useState } from 'react';
import {
    FlatList,
    Keyboard,
    Pressable,
    StyleSheet,
    TextInput,
    View
} from 'react-native';
import { Check, ListChecks, Plus, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { showUndo } from '../components/ToastConfig';
import {
    Card,
    EmptyState,
    IconBadge,
    IconButton,
    ProgressBar,
    Screen,
    T
} from '../components/ui';
import { useTheme } from '../contexts/ThemeContext';
import { useQuery } from '../hooks/useQuery';
import {
    createItem,
    deleteItem,
    Item,
    listItems,
    restoreItem,
    setItemDone
} from '../services/items';
import { noteHappyMoment } from '../services/review-prompt';

export default function HomeScreen() {
    const { colors } = useTheme();
    const { t } = useTranslation();
    const { data: items, mutate } = useQuery(listItems);
    const [title, setTitle] = useState<string>('');

    const total = items?.length ?? 0;
    const done = items?.filter(item => item.done).length ?? 0;

    async function handleAdd() {
        const value = title.trim();
        if (!value) {
            // "Done" on an empty field means done typing.
            Keyboard.dismiss();
            return;
        }
        if (await mutate(() => createItem(value))) {
            setTitle('');
        }
    }

    // It can come back, so no "are you sure?": delete, then offer undo.
    async function handleDelete(item: Item) {
        if (await mutate(() => deleteItem(item.id))) {
            showUndo(t('home.deleted'), () => {
                void mutate(() => restoreItem(item));
            });
        }
    }

    async function handleToggle(item: Item) {
        const saved = await mutate(() => setItemDone(item.id, !item.done));
        // The happy moment of this starter: the last item of a real
        // list gets its check. Move the call to yours; the rules in
        // services/review-prompt-plan.ts decide whether to ask.
        if (saved && !item.done && total >= 3 && done === total - 1) {
            noteHappyMoment();
        }
    }

    function renderItem({ item }: { item: Item }) {
        return (
            <Card style={s.row}>
                <Pressable
                    style={s.rowMain}
                    onPress={() => {
                        void handleToggle(item);
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.done }}
                    accessibilityLabel={item.title}
                >
                    <View
                        style={[
                            s.check,
                            { borderColor: colors.borderStrong },
                            item.done && {
                                borderColor: colors.primary,
                                backgroundColor: colors.primary
                            }
                        ]}
                    >
                        {item.done && (
                            <Check size={14} color={colors.onPrimary} />
                        )}
                    </View>
                    <T
                        tone={item.done ? 'textMuted' : 'text'}
                        style={[s.rowText, item.done && s.rowTextDone]}
                    >
                        {item.title}
                    </T>
                </Pressable>
                <IconButton
                    icon={<Trash2 size={18} color={colors.textSec} />}
                    onPress={() => {
                        void handleDelete(item);
                    }}
                    label={t('home.delete')}
                    background="transparent"
                    size={32}
                />
            </Card>
        );
    }

    return (
        <Screen
            title={'{{PROJECT_NAME}}'}
            subtitle={total > 0
                ? t('home.progress', { done, total })
                : undefined}
            scroll={false}
            contentStyle={s.content}
        >
            {total > 0 && <ProgressBar value={done / total} />}
            <View style={s.form}>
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
                    onSubmitEditing={handleAdd}
                    submitBehavior="submit"
                    returnKeyType="done"
                    placeholder={t('home.placeholder')}
                    placeholderTextColor={colors.textMuted}
                />
                <IconButton
                    icon={<Plus size={22} color={colors.onPrimary} />}
                    onPress={handleAdd}
                    label={t('home.add')}
                    background={colors.primary}
                    size={48}
                />
            </View>

            <FlatList
                data={items ?? []}
                keyExtractor={item => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={s.list}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
                // Only once loaded: no flash of "nothing here" at boot.
                ListEmptyComponent={items ? (
                    <EmptyState
                        icon={(
                            <IconBadge
                                background={colors.primaryLight}
                                size={56}
                            >
                                <ListChecks
                                    size={26}
                                    color={colors.primary}
                                />
                            </IconBadge>
                        )}
                        title={t('home.emptyTitle')}
                        text={t('home.empty')}
                    />
                ) : undefined}
            />
        </Screen>
    );
}

const s = StyleSheet.create({
    content: { gap: 14, paddingBottom: 0 },
    form: { flexDirection: 'row', gap: 10 },
    input: {
        flex: 1,
        height: 48,
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 14,
        fontSize: 16
    },
    list: { gap: 10, paddingBottom: 24 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10
    },
    rowMain: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12
    },
    rowText: { flex: 1 },
    rowTextDone: { textDecorationLine: 'line-through' },
    check: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center'
    }
});
