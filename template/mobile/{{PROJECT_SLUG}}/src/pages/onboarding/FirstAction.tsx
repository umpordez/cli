import { useEffect, useRef } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    StatusBar,
    Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Sparkles } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '@/contexts/ThemeContext';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useAuth } from '@/contexts/AuthContext';
import type { OnboardingStackParamList } from '@/routes/types';

type Props = NativeStackScreenProps<
    OnboardingStackParamList,
    'FirstAction'
>;

export default function FirstActionScreen(_props: Props) {
    const { colors } = useTheme();
    const reduceMotion = useReduceMotion();
    const { completeOnboarding } = useAuth();
    const { t } = useTranslation();

    const fade  = useRef(new Animated.Value(0)).current;
    const scale = useRef(new Animated.Value(0.92)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fade, {
                toValue: 1, duration: 600,
                useNativeDriver: true
            }),
            Animated.spring(scale, {
                toValue: 1, friction: 7, tension: 40,
                useNativeDriver: true
            })
        ]).start();
    }, []);

    function handleStart() {
        completeOnboarding({ source: 'first-action' }).catch(err => {
            console.warn(
                '[onboarding] complete error:',
                (err as Error).message
            );
        });
    }

    return (
        <SafeAreaView
            style={[s.safe, { backgroundColor: colors.bg }]}
        >
            <StatusBar barStyle={colors.statusBar} />
            <Animated.View
                style={[
                    s.content,
                    {
                        opacity: fade,
                        transform: reduceMotion
                            ? []
                            : [{ scale }]
                    }
                ]}
            >
                <View
                    style={[
                        s.bubble,
                        {
                            backgroundColor: colors.primary + '15',
                            borderColor: colors.primary + '40'
                        }
                    ]}
                >
                    <Sparkles size={28} color={colors.primary} />
                </View>

                <Text style={[s.title, { color: colors.text }]}>
                    {t('onboarding.firstAction.title')}
                </Text>
                <Text style={[s.body, { color: colors.textSec }]}>
                    {t('onboarding.firstAction.body')}
                </Text>
            </Animated.View>

            <View style={s.footer}>
                <TouchableOpacity
                    style={[
                        s.btn,
                        {
                            backgroundColor: colors.primary,
                            shadowColor: colors.primary
                        }
                    ]}
                    onPress={handleStart}
                    testID="onboarding-finish"
                    activeOpacity={0.87}
                >
                    <Text
                        style={[s.btnText, { color: colors.onPrimary }]}
                    >
                        {t('onboarding.firstAction.cta')}
                    </Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    safe: { flex: 1 },
    content: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 36,
        gap: 14
    },
    bubble: {
        width: 80,
        height: 80,
        borderRadius: 40,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12
    },
    title: {
        fontSize: 32,
        fontWeight: '300'
    },
    body: {
        fontSize: 15,
        lineHeight: 22,
        textAlign: 'center'
    },
    footer: {
        paddingHorizontal: 32,
        paddingBottom: 52
    },
    btn: {
        borderRadius: 16,
        paddingVertical: 18,
        alignItems: 'center',
        shadowOpacity: 0.3,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 6 }
    },
    btnText: {
        fontSize: 16,
        fontWeight: '700',
        letterSpacing: 0.3
    }
});
