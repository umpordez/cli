/**
 * Toasts in the app's look: a card with a tone icon, the same radius
 * and shadow family as dialogs and sheets. Quiet confirmations
 * ("Saved", "Copied") and the undo snackbar:
 *
 *     showToast('success', t('things.saved'));
 *     showUndo(t('things.deleted'), () => restoreThing(thing));
 */

import { Pressable, View } from 'react-native';
import Toast, { ToastConfigParams } from 'react-native-toast-message';
import * as Haptics from 'expo-haptics';
import {
    CircleAlert,
    CircleCheck,
    Info,
    RotateCcw
} from 'lucide-react-native';
import { T } from '@/components/ui';
import { useTheme } from '@/contexts/ThemeContext';
import i18n from '@/i18n';

type ToastType = 'success' | 'error' | 'info' | 'undo';

interface UndoProps {
    onUndo?: () => void;
    actionLabel?: string;
}

interface ToastProps {
    text1?: string;
    text2?: string;
    type: ToastType;
    undo?: UndoProps;
}

// Long enough to read and reach the button, short enough to forget.
const UNDO_MS = 5000;

/** A calm toast: success after a save, error when a write failed. */
export function showToast(
    type: 'success' | 'error' | 'info',
    text1: string,
    text2?: string
) {
    Toast.show({ type, text1, text2 });
}

/**
 * Did it already, offers to take it back: better than asking first
 * for anything that can be restored (deleting an item, clearing a mark).
 */
export function showUndo(message: string, onUndo: () => void) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        .catch(err => console.error('[toast] haptics', err));
    const props: UndoProps = {
        onUndo,
        actionLabel: i18n.t('common.undo')
    };
    Toast.show({
        type: 'undo',
        text1: message,
        position: 'bottom',
        bottomOffset: 56,
        visibilityTime: UNDO_MS,
        props
    });
}

function AppToast({ text1, text2, type, undo }: ToastProps) {
    const { colors } = useTheme();

    const tone = {
        success: { fg: colors.success, bg: colors.successLight },
        error: { fg: colors.danger, bg: colors.dangerLight },
        info: { fg: colors.primary, bg: colors.primaryLight },
        undo: { fg: colors.success, bg: colors.successLight }
    }[type];
    const Icon = {
        success: CircleCheck,
        error: CircleAlert,
        info: Info,
        undo: CircleCheck
    }[type];
    const onUndo = undo?.onUndo;

    return (
        <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                marginHorizontal: 16,
                alignSelf: 'stretch',
                maxWidth: 520,
                minHeight: 56,
                paddingVertical: 10,
                paddingLeft: 12,
                paddingRight: onUndo ? 6 : 16,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.16,
                shadowRadius: 18,
                elevation: 10
            }}
        >
            <View
                style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: tone.bg
                }}
            >
                <Icon size={18} color={tone.fg} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
                {!!text1 && (
                    <T variant="bodyStrong" numberOfLines={2}>
                        {text1}
                    </T>
                )}
                {!!text2 && (
                    <T variant="small" tone="textSec" numberOfLines={3}>
                        {text2}
                    </T>
                )}
            </View>
            {onUndo && (
                <Pressable
                    onPress={() => {
                        Toast.hide();
                        Haptics.selectionAsync()
                            .catch(err => console.error('[toast]', err));
                        onUndo();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={undo.actionLabel}
                    hitSlop={6}
                    style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        minHeight: 44,
                        paddingHorizontal: 14,
                        borderRadius: 14,
                        backgroundColor: pressed
                            ? colors.primaryLight
                            : 'transparent'
                    })}
                >
                    <RotateCcw size={16} color={colors.primary} />
                    <T variant="bodyStrong" tone="primary">
                        {undo.actionLabel}
                    </T>
                </Pressable>
            )}
        </View>
    );
}

type Params = ToastConfigParams<UndoProps | undefined>;

export const toastConfig = {
    success: ({ text1, text2 }: Params) => (
        <AppToast text1={text1} text2={text2} type="success" />
    ),
    error: ({ text1, text2 }: Params) => (
        <AppToast text1={text1} text2={text2} type="error" />
    ),
    info: ({ text1, text2 }: Params) => (
        <AppToast text1={text1} text2={text2} type="info" />
    ),
    undo: ({ text1, props }: Params) => (
        <AppToast text1={text1} type="undo" undo={props} />
    )
};
