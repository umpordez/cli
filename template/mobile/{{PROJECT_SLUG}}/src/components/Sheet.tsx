import { ReactNode, useEffect, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    useWindowDimensions,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/contexts/ThemeContext';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useLayout } from '@/utils/responsive';
// Not from the ui index: PickerSheet, which is in it, imports this.
import IconButton from './ui/IconButton';
import T from './ui/Text';

interface Props {
    visible: boolean;
    onClose: () => void;
    title?: string;
    children: ReactNode;
    // Sticky buttons under the content.
    footer?: ReactNode;
}

/**
 * A bottom sheet: the backdrop fades while the sheet slides up, so the
 * dim never travels with it; backdrop tap, the X and Android back
 * close it. Same backdrop and family of radius as the dialogs.
 */
export default function Sheet({
    visible,
    onClose,
    title,
    children,
    footer
}: Props) {
    const { colors } = useTheme();
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const { height } = useWindowDimensions();
    const anim = useRef(new Animated.Value(0)).current;
    // Stays mounted while it slides out after `visible` turns false.
    const [mounted, setMounted] = useState(visible);
    const reduceMotion = useReduceMotion();
    const { column } = useLayout();

    useEffect(() => {
        if (visible) {
            setMounted(true);
        }
        Animated.timing(anim, {
            toValue: visible ? 1 : 0,
            duration: visible ? 260 : 180,
            easing: visible
                ? Easing.out(Easing.cubic)
                : Easing.in(Easing.cubic),
            useNativeDriver: true
        }).start(({ finished }) => {
            if (finished && !visible) {
                setMounted(false);
            }
        });
    }, [visible, anim]);

    const slide = reduceMotion ? [] : [{
        translateY: anim.interpolate({
            inputRange: [0, 1],
            outputRange: [height, 0]
        })
    }];

    return (
        <Modal
            visible={mounted}
            animationType="none"
            transparent
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <Animated.View
                    style={{
                        position: 'absolute',
                        inset: 0,
                        backgroundColor: colors.scrim,
                        opacity: anim
                    }}
                />
                <Pressable
                    style={{ flex: 1 }}
                    onPress={onClose}
                    accessible={false}
                    importantForAccessibility="no"
                />
                <Animated.View
                    accessibilityViewIsModal
                    style={{
                        transform: slide,
                        opacity: reduceMotion ? anim : 1,
                        maxHeight: '92%',
                        // On a tablet: as wide as the page behind.
                        width: '100%',
                        maxWidth: column,
                        alignSelf: 'center',
                        backgroundColor: colors.bg,
                        borderTopLeftRadius: 28,
                        borderTopRightRadius: 28,
                        paddingBottom: Math.max(insets.bottom, 16)
                    }}
                >
                    <View style={{ alignItems: 'center', paddingTop: 8 }}>
                        <View
                            style={{
                                width: 40,
                                height: 5,
                                borderRadius: 3,
                                backgroundColor: colors.border
                            }}
                        />
                    </View>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                            paddingHorizontal: 20,
                            paddingTop: 8,
                            paddingBottom: 4
                        }}
                    >
                        <View style={{ flex: 1 }}>
                            {!!title && <T variant="h3">{title}</T>}
                        </View>
                        <IconButton
                            icon={<X size={20} color={colors.textSec} />}
                            label={t('common.close')}
                            onPress={onClose}
                            background={colors.cardAlt}
                            size={36}
                        />
                    </View>
                    <ScrollView
                        contentContainerStyle={{
                            paddingHorizontal: 20,
                            paddingTop: 8,
                            paddingBottom: 16,
                            gap: 16
                        }}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {children}
                    </ScrollView>
                    {footer && (
                        <View style={{ paddingHorizontal: 20, gap: 8 }}>
                            {footer}
                        </View>
                    )}
                </Animated.View>
            </KeyboardAvoidingView>
        </Modal>
    );
}
