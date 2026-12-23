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
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { AuthStackParamList } from '@/routes/types';

type Props = NativeStackScreenProps<
    AuthStackParamList,
    'ForgotPassword'
>;

export default function ForgotPasswordScreen({ navigation }: Props) {
    const { forgotPassword } = useAuth();
    const { colors, isDark } = useTheme();
    const { t } = useTranslation();
    const [email,   setEmail]   = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);
    const [sent,    setSent]    = useState<boolean>(false);
    const [error,   setError]   = useState<string>('');

    async function handleSubmit() {
        if (!email) {
            setError(t('auth.forgot.emptyEmail'));
            return;
        }
        setLoading(true);
        setError('');
        const result = await forgotPassword(email);
        setLoading(false);
        if (!result.success) {
            setError(result.error);
            Toast.show({
                type: 'error',
                text1: t('auth.forgot.errorTitle'),
                text2: result.error,
                position: 'top'
            });
            return;
        }
        setSent(true);
        Toast.show({
            type: 'success',
            text1: t('auth.forgot.successTitle'),
            text2: t('auth.forgot.successBody'),
            position: 'top'
        });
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
                    accessibilityRole="button"
                    accessibilityLabel={t('common.back')}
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
                        {t('auth.forgot.eyebrow')}
                    </Text>
                    <Text style={[s.title, { color: colors.text }]}>
                        {t('auth.forgot.title')}
                    </Text>
                    <Text style={[s.sub, { color: colors.textSec }]}>
                        {t('auth.forgot.sub')}
                    </Text>

                    <View style={s.form}>
                        <View style={s.field}>
                            <Text
                                style={[
                                    s.label,
                                    { color: colors.textSec }
                                ]}
                            >
                                {t('auth.forgot.emailLabel')}
                            </Text>
                            <TextInput
                                style={[
                                    s.input,
                                    {
                                        backgroundColor: colors.card,
                                        borderColor: colors.borderStrong,
                                        color: colors.text
                                    }
                                ]}
                                value={email}
                                onChangeText={setEmail}
                                placeholder={t(
                                    'auth.forgot.emailPlaceholder'
                                )}
                                placeholderTextColor={colors.textMuted}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                editable={!sent}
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
                                (loading || sent) && s.btnDisabled
                            ]}
                            onPress={handleSubmit}
                            activeOpacity={0.85}
                            disabled={loading || sent}
                        >
                            {loading ? (
                                <ActivityIndicator color={colors.onPrimary} />
                            ) : (
                                <Text
                                    style={[
                                        s.btnText,
                                        { color: colors.onPrimary }
                                    ]}
                                >
                                    {sent
                                        ? t('auth.forgot.ctaSent')
                                        : t('auth.forgot.cta')}
                                </Text>
                            )}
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
        marginBottom: 8,
        lineHeight: 42
    },
    sub: {
        fontSize: 15,
        marginBottom: 40
    },
    form: { gap: 20 },
    field: { gap: 8 },
    label: {
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 0.5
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
