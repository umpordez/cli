import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ComponentRef,
    type ReactNode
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
import { useTranslation } from 'react-i18next';
import { Button, T } from '@/components/ui';
import { useTheme } from '@/contexts/ThemeContext';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { haptic } from '@/utils/haptics';

export type DialogTone = 'default' | 'danger' | 'success' | 'warning';

export interface DialogAction<V extends string = string> {
    value: V;
    label: string;
    variant?: 'gradient' | 'primary' | 'secondary' | 'ghost' | 'danger';
}

interface BaseOptions {
    title: string;
    message?: string;
    details?: string[];
    icon?: ReactNode;
    tone?: DialogTone;
}

export interface ConfirmOptions extends BaseOptions {
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
}

export interface AlertOptions extends BaseOptions {
    okLabel?: string;
}

export interface ChooseOptions<V extends string> extends BaseOptions {
    actions: DialogAction<V>[];
    cancelLabel?: string;
}

export interface DialogApi {
    confirm: (o: ConfirmOptions) => Promise<boolean>;
    alert: (o: AlertOptions) => Promise<void>;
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
    const reduceMotion = useReduceMotion();

    useEffect(() => {
        if (warn) {
            haptic('warning');
        }
        Animated.timing(anim, {
            toValue: 1,
            duration: 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
        }).start(() => {
            if (titleRef.current) {
                AccessibilityInfo.sendAccessibilityEvent(
                    titleRef.current,
                    'focus'
                );
            }
        });
    }, [anim, warn]);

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
