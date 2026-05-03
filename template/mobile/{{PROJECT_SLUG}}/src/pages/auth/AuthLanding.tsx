import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    StatusBar,
    Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme } from '../../contexts/ThemeContext';
import { AuthStackParamList } from '../../routes/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'AuthLanding'>;

export default function AuthLandingScreen({ navigation }: Props) {
    const { colors } = useTheme();

    const fade  = useRef(new Animated.Value(0)).current;
    const slide = useRef(new Animated.Value(28)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fade, {
                toValue: 1,
                duration: 480,
                delay: 80,
                useNativeDriver: true
            }),
            Animated.timing(slide, {
                toValue: 0,
                duration: 400,
                delay: 80,
                useNativeDriver: true
            })
        ]).start();
    }, []);

    return (
        <SafeAreaView style={[s.safe, { backgroundColor: colors.bg }]}>
            <StatusBar
                barStyle={colors.statusBar}
                backgroundColor={colors.bg}
            />

            <Animated.View
                style={[
                    s.content,
                    {
                        opacity: fade,
                        transform: [{ translateY: slide }]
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
                        <Text
                            style={[s.dot, { color: colors.primary }]}
                        >
                            ●
                        </Text>
                    </View>
                    <Text
                        style={[s.wordmark, { color: colors.textMuted }]}
                    >
                        {{PROJECT_NAME_UPPER}}
                    </Text>
                </View>
                <Text style={[s.headline, { color: colors.text }]}>
                    Bem-vindo.
                </Text>
                <Text style={[s.sub, { color: colors.textSec }]}>
                    Entre ou crie sua conta para começar.
                </Text>
            </Animated.View>

            <Animated.View style={[s.footer, { opacity: fade }]}>
                <TouchableOpacity
                    style={[
                        s.primaryBtn,
                        { backgroundColor: colors.primary }
                    ]}
                    onPress={() => navigation.navigate('Signup')}
                    activeOpacity={0.85}
                >
                    <Text style={s.primaryTxt}>Criar conta</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[
                        s.secondaryBtn,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border
                        }
                    ]}
                    onPress={() => navigation.navigate('Login')}
                    activeOpacity={0.85}
                >
                    <Text
                        style={[s.secondaryTxt, { color: colors.text }]}
                    >
                        Já tenho conta
                    </Text>
                </TouchableOpacity>

                <Text style={[s.terms, { color: colors.textMuted }]}>
                    Ao continuar, você aceita nossos termos de uso e
                    política de privacidade.
                </Text>
            </Animated.View>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    safe: { flex: 1 },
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
    sub: {
        fontSize: 14,
        lineHeight: 22
    },
    footer: {
        paddingHorizontal: 28,
        paddingBottom: 44,
        gap: 12
    },
    primaryBtn: {
        borderRadius: 16,
        height: 56,
        justifyContent: 'center',
        alignItems: 'center'
    },
    primaryTxt: {
        color: '#0B0D0F',
        fontSize: 16,
        fontWeight: '700'
    },
    secondaryBtn: {
        borderRadius: 16,
        height: 56,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1
    },
    secondaryTxt: {
        fontSize: 16,
        fontWeight: '500'
    },
    terms: {
        fontSize: 11,
        textAlign: 'center',
        lineHeight: 17,
        marginTop: 6
    }
});
