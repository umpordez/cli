import { ReactNode, useContext, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleProp,
    View,
    ViewStyle
} from 'react-native';
import {
    SafeAreaView,
    useSafeAreaInsets
} from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { ChevronLeft } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/contexts/ThemeContext';
import { useLayout } from '@/utils/responsive';
import T from './Text';

interface Props {
    children?: ReactNode;
    title?: string;
    subtitle?: string;
    // Shows a back arrow (stack screens).
    back?: boolean;
    right?: ReactNode;
    scroll?: boolean;
    // Sticky area under the scroll view (e.g. the main button).
    footer?: ReactNode;
    contentStyle?: StyleProp<ViewStyle>;
    // While data loads: a spinner instead of a blank page.
    loading?: boolean;
}

/** Page frame: safe area, header, scrolling body, optional footer. */
export default function Screen({
    children,
    title,
    subtitle,
    back,
    right,
    scroll = true,
    footer,
    contentStyle,
    loading
}: Props) {
    const { colors } = useTheme();
    const navigation = useNavigation();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    // Inside the tabs the tab bar already sits above the home
    // indicator; stack screens must keep clear of it themselves.
    const inTabs = useContext(BottomTabBarHeightContext) !== undefined;
    // With the keyboard up the home indicator is covered: the inset
    // would only leave a gap above the keys.
    const [keyboard, setKeyboard] = useState(false);
    useEffect(() => {
        const show = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
            () => setKeyboard(true)
        );
        const hide = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
            () => setKeyboard(false)
        );
        return () => {
            show.remove();
            hide.remove();
        };
    }, []);
    const bottomInset = inTabs || keyboard ? 0 : insets.bottom;
    // On a tablet the page stays a centered column: header, body and
    // footer share it, so they line up.
    const { column } = useLayout();
    const inColumn: ViewStyle = {
        width: '100%',
        maxWidth: column,
        alignSelf: 'center'
    };

    const header = (title || back || right) ? (
        <View
            style={[inColumn, {
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 20,
                paddingTop: 8,
                paddingBottom: 8,
                gap: 8
            }]}
        >
            {back && (
                <Pressable
                    onPress={() => navigation.goBack()}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.back')}
                    hitSlop={6}
                    style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.cardAlt,
                        marginLeft: -4
                    }}
                >
                    <ChevronLeft size={22} color={colors.text} />
                </Pressable>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
                {!!title && (
                    <T
                        variant={back ? 'h3' : 'title'}
                        numberOfLines={2}
                        ellipsizeMode="tail"
                    >
                        {title}
                    </T>
                )}
                {!!subtitle && (
                    <T variant="small" tone="textSec" numberOfLines={2}>
                        {subtitle}
                    </T>
                )}
            </View>
            {right}
        </View>
    ) : null;

    const pad: ViewStyle = {
        paddingHorizontal: 20,
        // Without a header the first line (a greeting, a big title)
        // would touch the status bar.
        paddingTop: header ? 4 : 12,
        paddingBottom: footer ? 20 : 32 + bottomInset
    };

    return (
        <SafeAreaView
            style={{ flex: 1, backgroundColor: colors.bg }}
            edges={['top', 'left', 'right']}
        >
            {header}
            {/* Inputs stay above the keyboard. */}
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {loading ? (
                    <View
                        style={{
                            flex: 1,
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}
                        accessibilityLabel={t('common.loading')}
                    >
                        <ActivityIndicator color={colors.primary} />
                    </View>
                ) : scroll ? (
                    <ScrollView
                        contentContainerStyle={[
                            inColumn,
                            pad,
                            { gap: 14 },
                            contentStyle
                        ]}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="interactive"
                        showsVerticalScrollIndicator={false}
                    >
                        {children}
                    </ScrollView>
                ) : (
                    <View style={[inColumn, { flex: 1 }, pad, contentStyle]}>
                        {children}
                    </View>
                )}
                {footer && !loading && (
                    <View
                        style={{
                            borderTopWidth: 1,
                            borderTopColor: colors.border,
                            backgroundColor: colors.bg
                        }}
                    >
                        <View
                            style={[inColumn, {
                                paddingHorizontal: 20,
                                paddingTop: 10,
                                paddingBottom: 12 + bottomInset
                            }]}
                        >
                            {footer}
                        </View>
                    </View>
                )}
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
