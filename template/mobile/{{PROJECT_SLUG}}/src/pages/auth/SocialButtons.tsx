//: if apple
import { useEffect, useState } from 'react';
//: end
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/contexts/ThemeContext';
//: if apple
import { appleSignIn } from '@/services/sign-in/apple-sign-in';
import AppleButton from './AppleButton';
//: end
//: if google
import GoogleButton from './GoogleButton';
//: end
import type { SocialSignIn } from './useSocialSignIn';

export default function SocialButtons(social: SocialSignIn) {
    const { colors } = useTheme();
    const { t } = useTranslation();
    //: if apple
    const [hasApple, setHasApple] = useState<boolean>(false);

    useEffect(() => {
        appleSignIn.isAvailable().then(setHasApple).catch(err => {
            console.warn('[auth] apple not available:', err);
        });
    }, []);
    //: end
    //: if apple !google

    if (!hasApple) {
        return null;
    }
    //: end

    return (
        <>
            {!!social.error && (
                <View
                    style={[
                        s.errorBox,
                        {
                            backgroundColor: colors.dangerLight,
                            borderColor: colors.danger
                        }
                    ]}
                >
                    <Text style={[s.errorText, { color: colors.danger }]}>
                        {social.error}
                    </Text>
                </View>
            )}
            //: if apple google
            {hasApple && <AppleButton {...social} />}
            //: end
            //: if apple !google
            <AppleButton {...social} />
            //: end
            //: if google
            <GoogleButton {...social} />
            //: end
            <View style={s.divider}>
                <View style={[s.line, { backgroundColor: colors.border }]} />
                <Text style={[s.label, { color: colors.textMuted }]}>
                    {t('auth.landing.divider')}
                </Text>
                <View style={[s.line, { backgroundColor: colors.border }]} />
            </View>
        </>
    );
}

const s = StyleSheet.create({
    errorBox: {
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10
    },
    errorText: {
        fontSize: 13,
        textAlign: 'center'
    },
    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginVertical: 2
    },
    line: { flex: 1, height: 1 },
    label: { fontSize: 12, fontWeight: '500' }
});
