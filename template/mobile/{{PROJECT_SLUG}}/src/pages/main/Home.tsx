
import {
    View,
    Text,
    StyleSheet,
    StatusBar,
    ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';

export default function HomeScreen() {
    const { colors } = useTheme();
    const { user, signed } = useAuth();

    // Greet the user only if we know who they are. Anonymous mode is
    // first-class — the home screen reads fine without a sign-in.
    const greeting = user?.display_name
        ?? user?.name
        ?? user?.email;

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
            <StatusBar
                barStyle={colors.statusBar}
                backgroundColor={colors.bg}
            />
            <ScrollView
                contentContainerStyle={s.content}
                showsVerticalScrollIndicator={false}
            >
                <Text
                    style={[s.eyebrow, { color: colors.textMuted }]}
                >
                    INÍCIO
                </Text>
                <Text style={[s.title, { color: colors.text }]}>
                    {signed ? `Olá, ${greeting}.` : 'Olá.'}
                </Text>
                <Text style={[s.sub, { color: colors.textSec }]}>
                    Esta é a tela inicial. Edite{' '}
                    <Text
                        style={{
                            fontFamily: 'Menlo',
                            color: colors.text
                        }}
                    >
                        src/pages/main/Home.tsx
                    </Text>
                    {' '}para começar.{signed
                        ? ''
                        : ' Você está usando o app sem entrar.'}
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
                        style={[s.cardLabel, { color: colors.textMuted }]}
                    >
                        BARE BONES PRONTO
                    </Text>
                    <Text
                        style={[s.cardTitle, { color: colors.text }]}
                    >
                        Auth + Theme + Routes wired.
                    </Text>
                    <Text
                        style={[s.cardBody, { color: colors.textSec }]}
                    >
                        Próximas fases trazem SQLite offline-first,
                        backup/restore, content sync, IAP, push e
                        integração com Apple Health / Health Connect.
                    </Text>
                </View>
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
        marginBottom: 32
    },
    card: {
        borderWidth: 1,
        borderRadius: 16,
        padding: 20,
        gap: 8
    },
    cardLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: '500'
    },
    cardBody: {
        fontSize: 14,
        lineHeight: 20
    }
});
