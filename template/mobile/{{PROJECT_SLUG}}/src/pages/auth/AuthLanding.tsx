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
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '@/contexts/ThemeContext';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import type { AuthStackParamList } from '@/routes/types';
//: if social
import SocialButtons from './SocialButtons';
import { useSocialSignIn } from './useSocialSignIn';
//: end

type Props = NativeStackScreenProps<AuthStackParamList, 'AuthLanding'>;

export default function AuthLandingScreen({ navigation }: Props) {
    const { colors } = useTheme();
    const reduceMotion = useReduceMotion();
    const { t } = useTranslation();
    //: if social
    const social = useSocialSignIn(dismiss);
    //: end

    const fade  = useRef(new Animated.Value(0)).current;
    const slide = useRef(new Animated.Value(28)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fade, {
                toValue: 1, duration: 480, delay: 80,
                useNativeDriver: true
            }),
            Animated.timing(slide, {
                toValue: 0, duration: 400, delay: 80,
                useNativeDriver: true
            })
        ]).start();
    }, []);

    function dismiss() {
        const parent = navigation.getParent();
        if (parent) {
            parent.goBack();
            return;
        }
        navigation.goBack();
    }

    return (
        <SafeAreaView
            style={[s.safe, { backgroundColor: colors.bg }]}
            //: if social
            pointerEvents={social.running ? 'none' : 'auto'}
            //: end
        >
            <StatusBar barStyle={colors.statusBar} />

            <TouchableOpacity
                style={[
                    s.closeBtn,
                    {
                        backgroundColor: colors.card,
                        borderColor: colors.border
                    }
                ]}
                onPress={dismiss}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
            >
                <Text style={[s.closeX, { color: colors.textMuted }]}>
                    ✕
                </Text>
            </TouchableOpacity>

            <Animated.View
                style={[
                    s.content,
                    {
                        opacity: fade,
                        transform: reduceMotion
                            ? []
                            : [{ translateY: slide }]
                    }
                ]}
            >
                <View style={s.mark}>
                    <View
                        style={[
                            s.ring,
                            { borderColor: colors.primary + '30' }
                        ]}
                    >
                        <Text style={[s.dot, { color: colors.primary }]}>
                            ●
                        </Text>
                    </View>
                    <Text
                        style={[s.wordmark, { color: colors.textMuted }]}
                    >
                        {t('auth.landing.wordmark')}
                    </Text>
                </View>
                <Text style={[s.headline, { color: colors.text }]}>
                    {t('auth.landing.title')}
                </Text>
                <Text style={[s.sub, { color: colors.textSec }]}>
                    {t('auth.landing.subtitle')}
                </Text>
            </Animated.View>

            <Animated.View style={[s.footer, { opacity: fade }]}>
                //: if social
                <SocialButtons {...social} />
                //: end

                <TouchableOpacity
                    style={[
                        s.emailBtn,
                        {
                            backgroundColor: colors.primary + '12',
                            borderColor: colors.primary + '30'
                        }
                    ]}
                    onPress={() => navigation.navigate('Signup')}
                    activeOpacity={0.82}
                >
                    <Text
                        style={[s.emailTxt, { color: colors.primary }]}
                    >
                        {t('auth.landing.createWithEmail')}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={s.loginLink}
                    onPress={() => navigation.navigate('Login')}
                    activeOpacity={0.75}
                >
                    <Text
                        style={[s.loginTxt, { color: colors.textSec }]}
                    >
                        {t('auth.landing.loginWithEmail')}
                    </Text>
                </TouchableOpacity>

                <Text style={[s.terms, { color: colors.textMuted }]}>
                    {t('auth.landing.terms')}
                </Text>
            </Animated.View>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    safe: { flex: 1 },
    closeBtn: {
        position: 'absolute',
        top: 56,
        right: 24,
        zIndex: 10,
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center'
    },
    closeX: {
        fontSize: 13,
        fontWeight: '600'
    },
    content: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 36
    },
    mark: { marginBottom: 40 },
    ring: {
        width: 64,
        height: 64,
        borderRadius: 32,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 14
    },
    dot: { fontSize: 22 },
    wordmark: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 7
    },
    headline: {
        fontSize: 36,
        fontWeight: '300',
        lineHeight: 46,
        marginBottom: 14
    },
    sub: { fontSize: 14, lineHeight: 22 },

    footer: {
        paddingHorizontal: 28,
        paddingBottom: 44,
        gap: 10
    },
    emailBtn: {
        borderRadius: 16,
        height: 52,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1
    },
    emailTxt: { fontSize: 15, fontWeight: '600' },
    loginLink: {
        alignItems: 'center',
        paddingVertical: 8
    },
    loginTxt: { fontSize: 14 },
    terms: {
        fontSize: 11,
        textAlign: 'center',
        lineHeight: 17,
        marginTop: 2
    }
});
