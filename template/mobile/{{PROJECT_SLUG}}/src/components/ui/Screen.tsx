import { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import T from './Text';

interface Props {
    children: ReactNode;
    title?: string;
    // false when the page has its own list (FlatList).
    scroll?: boolean;
}

/** Page frame: safe area, title, padded body that scrolls. */
export default function Screen({ children, title, scroll = true }: Props) {
    const { colors } = useTheme();
    const pad = { paddingHorizontal: 20, paddingBottom: 32, gap: 14 };

    return (
        <SafeAreaView
            style={{ flex: 1, backgroundColor: colors.bg }}
            edges={['top', 'left', 'right']}
        >
            {!!title && (
                <T
                    variant="title"
                    numberOfLines={1}
                    style={{ paddingHorizontal: 20, paddingVertical: 12 }}
                >
                    {title}
                </T>
            )}
            {scroll ? (
                <ScrollView
                    contentContainerStyle={pad}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {children}
                </ScrollView>
            ) : (
                <View style={[{ flex: 1 }, pad]}>{children}</View>
            )}
        </SafeAreaView>
    );
}
