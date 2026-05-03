import {
    View,
    Text,
    StyleSheet,
    StatusBar,
    ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Lock } from 'lucide-react-native';
import PremiumGate from '../../components/PremiumGate';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppStackParamList } from '../../routes/types';

type Nav = NativeStackNavigationProp<AppStackParamList>;

/**
 * Mixed free + premium content. The library tab is the canonical
 * place to surface premium features alongside free ones, so users
 * see "what they're missing" without being walled off from the rest
 * of the app.
 */
export default function LibraryScreen() {
    const { colors } = useTheme();
    const { signed, isPremium } = useAuth();
    const navigation = useNavigation<Nav>();

    function openAuth() {
        navigation.navigate('AuthStack');
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <StatusBar
                barStyle={colors.statusBar}
                backgroundColor={colors.bg}
            />
            <ScrollView contentContainerStyle={s.content}>
                <Text
                    style={[s.eyebrow, { color: colors.textMuted }]}
                >
                    BIBLIOTECA
                </Text>
                <Text style={[s.title, { color: colors.text }]}>
                    Sua coleção
                </Text>
                <Text style={[s.sub, { color: colors.textSec }]}>
                    Itens livres + alguns recursos premium.
                </Text>

                <Text
                    style={[
                        s.sectionLabel,
                        { color: colors.textMuted }
                    ]}
                >
                    LIVRE
                </Text>
                <View
                    style={[
                        s.card,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border
                        }
                    ]}
                >
                    <Text
                        style={[s.cardTitle, { color: colors.text }]}
                    >
                        Item de exemplo (livre)
                    </Text>
                    <Text
                        style={[
                            s.cardBody,
                            { color: colors.textSec }
                        ]}
                    >
                        Funcionalidades base, sempre disponíveis sem
                        login.
                    </Text>
                </View>

                <Text
                    style={[
                        s.sectionLabel,
                        { color: colors.textMuted, marginTop: 24 }
                    ]}
                >
                    <Lock
                        size={11}
                        color={colors.textMuted}
                    />
                    {'  '}PREMIUM
                </Text>

                <PremiumGate
                    headline="Sincronização entre dispositivos"
                    description={signed
                        ? 'Faça upgrade para sincronizar seus dados.'
                        : 'Entre e faça upgrade para sincronizar.'}
                    onUpgrade={openAuth}
                >
                    <View
                        style={[
                            s.card,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.border
                            }
                        ]}
                    >
                        <Text
                            style={[
                                s.cardTitle,
                                { color: colors.text }
                            ]}
                        >
                            Backup ativo
                        </Text>
                        <Text
                            style={[
                                s.cardBody,
                                { color: colors.textSec }
                            ]}
                        >
                            Seus dados estão salvos na nuvem.
                            Próximo backup automático: em até 1h.
                        </Text>
                    </View>
                </PremiumGate>

                {!signed && (
                    <Text
                        style={[
                            s.note,
                            { color: colors.textMuted }
                        ]}
                    >
                        Você ainda pode usar o app sem entrar.
                        Recursos com cadeado ficam disponíveis após
                        upgrade.
                    </Text>
                )}
                {signed && !isPremium && (
                    <Text
                        style={[
                            s.note,
                            { color: colors.textMuted }
                        ]}
                    >
                        Conta gratuita ativa. Toque em "Fazer upgrade"
                        para desbloquear recursos premium.
                    </Text>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    content: {
        paddingHorizontal: 28,
        paddingTop: 24,
        paddingBottom: 48
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 12
    },
    title: {
        fontSize: 32,
        fontWeight: '300',
        marginBottom: 8
    },
    sub: {
        fontSize: 15,
        lineHeight: 22,
        marginBottom: 28
    },
    sectionLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 10
    },
    card: {
        borderWidth: 1,
        borderRadius: 16,
        padding: 18,
        gap: 6
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: '500'
    },
    cardBody: {
        fontSize: 13,
        lineHeight: 18
    },
    note: {
        fontSize: 13,
        lineHeight: 18,
        marginTop: 24,
        textAlign: 'center'
    }
});
