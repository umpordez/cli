/**
 * The app's own dialogs, instead of the system Alert: same colors,
 * type and buttons as the rest of the app.
 *
 *     const dialog = useDialog();
 *     const ok = await dialog.confirm({
 *         title: t('things.deleteTitle'),          // a question
 *         message: t('things.deleteText'),         // what happens
 *         confirmLabel: t('things.deleteConfirm'), // a verb
 *         destructive: true
 *     });
 *     await dialog.alert({ title, message });
 *     const choice = await dialog.choose({ title, actions: [...] });
 *
 * How to write one (iOS HIG, Material, NN/g):
 * - Don't ask when it can be undone: do it and offer `showUndo()`
 *   (components/ToastConfig). Confirm only what can't come back.
 * - Title asks the question ("Reset all progress?"); the message says
 *   what is lost, `details` lists it when there are several things.
 * - Buttons are verbs that repeat the title ("Reset progress",
 *   "Delete list"), never "OK"/"Yes". Cancel stays "Cancel".
 * - `destructive` paints the action red and buzzes once. The safe way
 *   out is always there: Cancel, backdrop tap and Android back never
 *   run the action.
 *
 * One dialog at a time; later calls wait in a queue.
 */

import {
    ComponentRef,
    createContext,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState
} from 'react';
import {
    AccessibilityInfo,
    Animated,
    Easing,
    Modal,
    Pressable,
    ScrollView,
    useWindowDimensions,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { Button, T } from '@/components/ui';
import { useTheme } from '@/contexts/ThemeContext';

export type DialogTone = 'default' | 'danger' | 'success' | 'warning';

export interface DialogAction<V extends string = string> {
    value: V;
    // A verb: "Export first", "Reset progress".
    label: string;
    variant?: 'gradient' | 'primary' | 'secondary' | 'ghost' | 'danger';
}

interface BaseOptions {
    title: string;
    message?: string;
    // Short lines shown as a list under the message: what is lost, or
    // what stays.
    details?: string[];
    // An icon shown in a soft circle above the title.
    icon?: ReactNode;
    tone?: DialogTone;
}

export interface ConfirmOptions extends BaseOptions {
    // A verb naming the action ("Delete list"); defaults to "Confirm".
    confirmLabel?: string;
    cancelLabel?: string;
    // The action can't be undone: red button, warning haptic. Implied
    // by tone 'danger'.
    destructive?: boolean;
}

export interface AlertOptions extends BaseOptions {
    okLabel?: string;
}

export interface ChooseOptions<V extends string> extends BaseOptions {
    // Shown stacked, first on top. Cancel is added at the end.
    actions: DialogAction<V>[];
    cancelLabel?: string;
}

export interface DialogApi {
    confirm: (o: ConfirmOptions) => Promise<boolean>;
    alert: (o: AlertOptions) => Promise<void>;
    // Resolves with the action's value, or null when cancelled.
    choose: <V extends string>(o: ChooseOptions<V>) => Promise<V | null>;
}

interface Pending {
    id: number;
    options: BaseOptions;
    actions: DialogAction[];
    cancel: string | null;
    warn: boolean;
    resolve: (value: string | null) => void;
}

const DialogContext = createContext<DialogApi | null>(null);

export function useDialog(): DialogApi {
    const api = useContext(DialogContext);
    if (!api) {
        throw new Error('useDialog must be used inside DialogProvider');
    }
    return api;
}

export function DialogProvider({ children }: { children: ReactNode }) {
    const { t } = useTranslation();
    const queue = useRef<Pending[]>([]);
    const ids = useRef(0);
    const [current, setCurrent] = useState<Pending | null>(null);
    // Mirrors `current` so opening never shifts the queue inside a
    // state updater (StrictMode runs those twice).
    const shown = useRef<Pending | null>(null);

    const showNext = useCallback(() => {
        shown.current = queue.current.shift() ?? null;
        setCurrent(shown.current);
    }, []);

    const open = useCallback((p: Omit<Pending, 'id'>) => {
        ids.current += 1;
        queue.current.push({ ...p, id: ids.current });
        if (!shown.current) {
            showNext();
        }
    }, [showNext]);

    const api = useMemo<DialogApi>(() => ({
        confirm: o => new Promise<boolean>(resolve => {
            const destructive = !!o.destructive || o.tone === 'danger';
            open({
                options: o,
                actions: [{
                    value: 'ok',
                    label: o.confirmLabel ?? t('common.confirm'),
                    variant: destructive ? 'danger' : 'gradient'
                }],
                cancel: o.cancelLabel ?? t('common.cancel'),
                warn: destructive || o.tone === 'warning',
                resolve: v => resolve(v === 'ok')
            });
        }),
        alert: o => new Promise<void>(resolve => {
            open({
                options: o,
                actions: [{
                    value: 'ok',
                    label: o.okLabel ?? t('common.ok'),
                    variant: 'gradient'
                }],
                cancel: null,
                warn: o.tone === 'danger' || o.tone === 'warning',
                resolve: () => resolve()
            });
        }),
        choose: <V extends string>(o: ChooseOptions<V>) => {
            return new Promise<V | null>(resolve => {
                open({
                    options: o,
                    actions: o.actions,
                    cancel: o.cancelLabel ?? t('common.cancel'),
                    warn: o.tone === 'danger'
                        || o.actions.some(a => a.variant === 'danger'),
                    resolve: v => resolve(v as V | null)
                });
            });
        }
    }), [open, t]);

    // Called after the close animation, so the next dialog (or the
    // screen change the caller makes) doesn't jump over this one.
    const settle = useCallback((p: Pending, value: string | null) => {
        p.resolve(value);
        showNext();
    }, [showNext]);

    return (
        <DialogContext.Provider value={api}>
            {children}
            {current && (
                <DialogView
                    key={current.id}
                    pending={current}
                    onSettle={value => settle(current, value)}
                />
            )}
        </DialogContext.Provider>
    );
}

function DialogView({
    pending,
    onSettle
}: {
    pending: Pending;
    onSettle: (value: string | null) => void;
}) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const { height } = useWindowDimensions();
    const { options, actions, cancel, warn } = pending;
    const anim = useRef(new Animated.Value(0)).current;
    const titleRef = useRef<ComponentRef<typeof View>>(null);
    const closing = useRef(false);
    const [reduceMotion, setReduceMotion] = useState(false);

    useEffect(() => {
        AccessibilityInfo.isReduceMotionEnabled()
            .then(setReduceMotion)
            .catch(err => console.error('[dialog] reduce motion', err));
        if (warn) {
            Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Warning
            ).catch(err => console.error('[dialog] haptics', err));
        }
        Animated.timing(anim, {
            toValue: 1,
            duration: 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
        }).start(() => {
            // Screen readers start on the question, not on whatever
            // was focused behind the dialog.
            if (titleRef.current) {
                AccessibilityInfo.sendAccessibilityEvent(
                    titleRef.current,
                    'focus'
                );
            }
        });
    }, [anim, warn]);

    // A double tap or a tap during the fade must not answer twice.
    const close = (value: string | null) => {
        if (closing.current) {
            return;
        }
        closing.current = true;
        Animated.timing(anim, {
            toValue: 0,
            duration: reduceMotion ? 90 : 140,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true
        }).start(() => onSettle(value));
    };

    const tone = options.tone ?? 'default';
    const toneColor = {
        default: colors.primary,
        danger: colors.danger,
        success: colors.success,
        warning: colors.warning
    }[tone];
    const toneBg = {
        default: colors.primaryLight,
        danger: colors.dangerLight,
        success: colors.successLight,
        warning: colors.warningLight
    }[tone];

    // Dismissing means "cancel"; an alert has only OK, so it means OK.
    const dismiss = () => close(cancel !== null ? null : 'ok');
    const details = options.details ?? [];

    return (
        <Modal
            transparent
            visible
            animationType="none"
            statusBarTranslucent
            navigationBarTranslucent
            supportedOrientations={['portrait', 'landscape']}
            onRequestClose={dismiss}
        >
            <Animated.View
                style={{
                    flex: 1,
                    justifyContent: 'center',
                    paddingTop: insets.top + 16,
                    paddingBottom: insets.bottom + 16,
                    paddingHorizontal: 20,
                    backgroundColor: colors.scrim,
                    opacity: anim
                }}
            >
                <Pressable
                    style={{ position: 'absolute', inset: 0 }}
                    onPress={dismiss}
                    accessible={false}
                    importantForAccessibility="no"
                />
                <Animated.View
                    accessibilityViewIsModal
                    style={{
                        alignSelf: 'center',
                        width: '100%',
                        maxWidth: 400,
                        maxHeight: height - insets.top - insets.bottom - 32,
                        borderRadius: 24,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        shadowColor: '#000',
                        shadowOpacity: 0.25,
                        shadowRadius: 24,
                        shadowOffset: { width: 0, height: 12 },
                        elevation: 16,
                        transform: reduceMotion ? [] : [{
                            scale: anim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.94, 1]
                            })
                        }]
                    }}
                >
                    {/* Long texts and big Dynamic Type scroll; the
                        buttons stay put below. */}
                    <ScrollView
                        style={{ flexShrink: 1 }}
                        contentContainerStyle={{
                            alignItems: 'center',
                            gap: 10,
                            padding: 22,
                            paddingBottom: 8
                        }}
                        bounces={false}
                        showsVerticalScrollIndicator={false}
                    >
                        {options.icon && (
                            <View
                                style={{
                                    width: 56,
                                    height: 56,
                                    borderRadius: 28,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: toneBg
                                }}
                            >
                                {options.icon}
                            </View>
                        )}
                        <View
                            ref={titleRef}
                            accessible
                            accessibilityRole="header"
                        >
                            <T
                                variant="h2"
                                style={{ textAlign: 'center' }}
                                color={options.icon ? undefined : toneColor}
                            >
                                {options.title}
                            </T>
                        </View>
                        {!!options.message && (
                            <T
                                variant="body"
                                tone="textSec"
                                style={{ textAlign: 'center' }}
                            >
                                {options.message}
                            </T>
                        )}
                        {details.length > 0 && (
                            <Details items={details} dot={toneColor} />
                        )}
                    </ScrollView>
                    <View style={{ gap: 8, padding: 22, paddingTop: 12 }}>
                        {actions.map(a => (
                            <Button
                                key={a.value}
                                title={a.label}
                                variant={a.variant ?? 'secondary'}
                                full
                                onPress={() => close(a.value)}
                            />
                        ))}
                        {cancel !== null && (
                            <Button
                                title={cancel}
                                variant="ghost"
                                full
                                onPress={() => close(null)}
                            />
                        )}
                    </View>
                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

function Details({ items, dot }: { items: string[]; dot: string }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                alignSelf: 'stretch',
                gap: 8,
                marginTop: 4,
                padding: 14,
                borderRadius: 16,
                backgroundColor: colors.cardAlt
            }}
        >
            {items.map(item => (
                <View
                    key={item}
                    style={{ flexDirection: 'row', gap: 10 }}
                >
                    <View
                        style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            marginTop: 8,
                            backgroundColor: dot
                        }}
                    />
                    <T variant="small" style={{ flex: 1 }}>
                        {item}
                    </T>
                </View>
            ))}
        </View>
    );
}
