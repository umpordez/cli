import { useEffect } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Sparkles, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { showUndo } from '@/components/ToastConfig';
import {
    Button,
    Card,
    EmptyState,
    IconBadge,
    IconButton,
    Screen,
    T
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useQuery } from '@/hooks/useQuery';
import type { MainTabsParamList } from '@/routes/types';
import {
    deleteItem,
    type Item,
    listItems,
    restoreItem
} from '@/services/items';

type Props = BottomTabScreenProps<MainTabsParamList, 'Home'>;

export default function HomeScreen({ navigation }: Props) {
    const { colors } = useTheme();
    const { user, signed, dataVersion } = useAuth();
    const { t } = useTranslation();
    const { data: items, mutate, reload } = useQuery(listItems);

    const name = user?.display_name ?? user?.name ?? user?.email ?? '';

    useEffect(() => {
        void reload();
    }, [dataVersion, reload]);

    async function handleDelete(item: Item) {
        if (await mutate(() => deleteItem(item.id))) {
            showUndo(t('home.deleted'), () => {
                void mutate(() => restoreItem(item));
            });
        }
    }

    function renderItem({ item }: { item: Item }) {
        return (
            <Card style={s.row}>
                <T style={s.rowText}>{item.title}</T>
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

    const empty = (
        <EmptyState
            icon={(
                <IconBadge background={colors.primaryLight} size={56}>
                    <Sparkles size={26} color={colors.primary} />
                </IconBadge>
            )}
            title={t('home.emptyTitle')}
            text={t('home.empty')}
            action={(
                <Button
                    title={t('home.add')}
                    onPress={() => navigation.navigate('Action')}
                    style={s.add}
                />
            )}
        />
    );

    return (
        <Screen
            title={signed
                ? t('home.greetingSigned', { name })
                : t('home.greetingAnonymous')}
            scroll={false}
            contentStyle={s.content}
        >
            <FlatList
                data={items ?? []}
                keyExtractor={item => item.id}
                renderItem={renderItem}
                contentContainerStyle={s.list}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={items ? empty : undefined}
            />
        </Screen>
    );
}

const s = StyleSheet.create({
    content: { paddingBottom: 0 },
    list: { gap: 10, paddingBottom: 40 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12
    },
    rowText: { flex: 1 },
    add: { marginTop: 10 }
});
