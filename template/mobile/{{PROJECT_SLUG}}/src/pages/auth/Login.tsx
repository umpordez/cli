import { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    StatusBar
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { ChevronLeft } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { AuthStackParamList } from '../../routes/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export default function LoginScreen({ navigation }: Props) {
    const { signIn } = useAuth();
    const { colors, isDark } = useTheme();
    const { t } = useTranslation();
    const [email,    setEmail]    = useState<string>('');
    const [password, setPassword] = useState<string>('');
    const [loading,  setLoading]  = useState<boolean>(false);
    const [error,    setError]    = useState<string>('');

    async function handleLogin() {
        if (!email || !password) {
            setError(t('auth.login.allFieldsRequired'));
            return;
        }
        setLoading(true);
        setError('');
        const result = await signIn(email, password);
        setLoading(false);
        if (!result.success) {
            setError(result.error);
            Toast.show({
                type: 'error',
                text1: t('auth.login.failedTitle'),
                text2: result.error,
                position: 'top'
            });
            return;
        }
        Toast.show({
            type: 'success',
            text1: t('auth.login.success'),
            position: 'top',
            visibilityTime: 2000
        });
        // AuthStack is presented as a modal from AppStack — dismiss
        // back to MainTabs. getParent() walks up to the AppStack
        // navigator which owns the modal.
        navigation.getParent()?.goBack();
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <StatusBar barStyle={colors.statusBar} />
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ flex: 1 }}
            >
                <TouchableOpacity
                    style={s.back}
                    onPress={() => navigation.goBack()}
                >
                    <ChevronLeft
                        size={20}
                        color={colors.textMuted}
                        strokeWidth={2}
                    />
                </TouchableOpacity>

                <View style={s.content}>
                    <Text
                        style={[s.eyebrow, { color: colors.textMuted }]}
                    >
                        {t('auth.login.eyebrow')}
                    </Text>
                    <Text style={[s.title, { color: colors.text }]}>
                        {t('auth.login.title')}
                    </Text>
                    <Text style={[s.sub, { color: colors.textSec }]}>
                        {t('auth.login.sub')}
                    </Text>

                    <View style={s.form}>
                        <View style={s.field}>
                            <Text
                                style={[
                                    s.label,
                                    { color: colors.textSec }
                                ]}
                            >
                                {t('auth.login.emailLabel')}
                            </Text>
                            <TextInput
                                style={[
                                    s.input,
                                    {
                                        backgroundColor: colors.card,
                                        borderColor: colors.border,
                                        color: colors.text
                                    }
                                ]}
                                value={email}
                                onChangeText={setEmail}
                                placeholder={t(
                                    'auth.login.emailPlaceholder'
                                )}
                                placeholderTextColor={colors.textMuted}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardAppearance={
                                    isDark ? 'dark' : 'light'
                                }
                            />
                        </View>

                        <View style={s.field}>
                            <View style={s.labelRow}>
                                <Text
                                    style={[
                                        s.label,
                                        { color: colors.textSec }
                                    ]}
                                >
                                    {t('auth.login.passwordLabel')}
                                </Text>
                                <TouchableOpacity
                                    onPress={() =>
                                        navigation.navigate(
                                            'ForgotPassword'
                                        )
                                    }
                                >
                                    <Text
                                        style={[
                                            s.forgotLink,
                                            { color: colors.primary }
                                        ]}
                                    >
                                        {t('auth.login.forgot')}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                            <TextInput
                                style={[
                                    s.input,
                                    {
                                        backgroundColor: colors.card,
                                        borderColor: colors.border,
                                        color: colors.text
                                    }
                                ]}
                                value={password}
                                onChangeText={setPassword}
                                placeholder={t(
                                    'auth.login.passwordPlaceholder'
                                )}
                                placeholderTextColor={colors.textMuted}
                                secureTextEntry
                                keyboardAppearance={
                                    isDark ? 'dark' : 'light'
                                }
                            />
                        </View>

                        {!!error && (
                            <Text style={[s.error, { color: colors.danger }]}>
                                {error}
                            </Text>
                        )}

                        <TouchableOpacity
                            style={[
                                s.btn,
                                { backgroundColor: colors.primary },
                                loading && s.btnDisabled
                            ]}
                            onPress={handleLogin}
                            activeOpacity={0.85}
                            disabled={loading}
                        >
                            {loading
                                ? <ActivityIndicator color={colors.onPrimary} />
                                : (
                                    <Text
                                        style={[
                                            s.btnText,
                                            { color: colors.onPrimary }
                                        ]}
                                    >
                                        {t('auth.login.cta')}
                                    </Text>
                                )
                            }
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    back: {
        paddingHorizontal: 24,
        paddingTop: 16
    },
    content: {
        flex: 1,
        paddingHorizontal: 28,
        paddingTop: 40
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 12
    },
    title: {
        fontSize: 34,
        fontWeight: '300',
        marginBottom: 8
    },
    sub: {
        fontSize: 15,
        marginBottom: 40
    },
    form: { gap: 20 },
    field: { gap: 8 },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center'
    },
    label: {
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 0.5
    },
    forgotLink: {
        fontSize: 12,
        fontWeight: '500'
    },
    input: {
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 18,
        paddingVertical: 16,
        fontSize: 16
    },
    error: {
        fontSize: 13,
        marginTop: -4
    },
    btn: {
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8
    },
    btnDisabled: { opacity: 0.6 },
    btnText: {
        fontSize: 16,
        fontWeight: '700'
    }
});
