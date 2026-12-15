import { useState } from 'react';
import {
    FlatList,
    Keyboard,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Plus, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';
import { useQuery } from '../hooks/useQuery';
import {
    createItem,
    deleteItem,
    Item,
    listItems,
    setItemDone
} from '../services/items';

export default function HomeScreen() {
    const { colors } = useTheme();
    const { t } = useTranslation();
    const { data: items, mutate } = useQuery(listItems);
    const [title, setTitle] = useState<string>('');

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

    function renderItem({ item }: { item: Item }) {
        return (
            <View
                style={[
                    s.row,
                    {
                        backgroundColor: colors.card,
                        borderColor: colors.border
                    }
                ]}
            >
                <TouchableOpacity
                    style={s.rowMain}
                    onPress={() => {
                        void mutate(() => setItemDone(item.id, !item.done));
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.done }}
                    accessibilityLabel={item.title}
                >
                    <View
                        style={[
                            s.check,
                            { borderColor: colors.primary },
                            item.done && { backgroundColor: colors.primary }
                        ]}
                    >
                        {item.done && <Check size={14} color="#FFFFFF" />}
                    </View>
                    <Text
                        style={[
                            s.rowText,
                            { color: colors.text },
                            item.done && s.rowTextDone
                        ]}
                    >
                        {item.title}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    onPress={() => {
                        void mutate(() => deleteItem(item.id));
                    }}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={t('home.delete')}
                >
                    <Trash2 size={18} color={colors.textSec} />
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <SafeAreaView
            style={[s.screen, { backgroundColor: colors.bg }]}
            edges={['top', 'left', 'right']}
        >
            <Text style={[s.title, { color: colors.text }]}>
                {'{{PROJECT_NAME}}'}
            </Text>

            <View style={s.form}>
                <TextInput
                    style={[
                        s.input,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                            color: colors.text
                        }
                    ]}
                    value={title}
                    onChangeText={setTitle}
                    onSubmitEditing={handleAdd}
                    submitBehavior="submit"
                    returnKeyType="done"
                    placeholder={t('home.placeholder')}
                    placeholderTextColor={colors.textSec}
                />
                <TouchableOpacity
                    style={[s.add, { backgroundColor: colors.primary }]}
                    onPress={handleAdd}
                    accessibilityRole="button"
                    accessibilityLabel={t('home.add')}
                >
                    <Plus size={22} color="#FFFFFF" />
                </TouchableOpacity>
            </View>

            <FlatList
                data={items ?? []}
                keyExtractor={item => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={s.list}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                ListEmptyComponent={items ? (
                    <Text style={[s.empty, { color: colors.textSec }]}>
                        {t('home.empty')}
                    </Text>
                ) : undefined}
            />
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    screen: { flex: 1, paddingHorizontal: 20 },
    title: {
        fontSize: 28,
        fontWeight: '700',
        marginTop: 16,
        marginBottom: 20
    },
    form: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    input: {
        flex: 1,
        height: 48,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        fontSize: 16
    },
    add: {
        width: 48,
        height: 48,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center'
    },
    list: { gap: 10, paddingBottom: 24 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderWidth: 1,
        borderRadius: 12
    },
    rowMain: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12
    },
    rowText: { flex: 1, fontSize: 16 },
    rowTextDone: { textDecorationLine: 'line-through', opacity: 0.5 },
    check: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center'
    },
    empty: { textAlign: 'center', marginTop: 48, fontSize: 15 }
});
