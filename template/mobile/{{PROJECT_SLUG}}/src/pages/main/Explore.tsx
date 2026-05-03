import {
    View,
    Text,
    StyleSheet,
    StatusBar,
    ScrollView,
    TouchableOpacity
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';

interface FeatureCard {
    title: string;
    body: string;
    accent: string;
}

// Free content — show value before asking for sign-in. Tranqs's
// Filosofar/Explore tab works the same way: the user can browse and
// taste everything; some items are gated behind premium when tapped.
const FEATURES: FeatureCard[] = [
    {
        title: 'Sample feature 1',
        body: 'Free for everyone. Edit src/pages/main/Explore.tsx.',
        accent: '#6EE7B7'
    },
    {
        title: 'Sample feature 2',
        body: 'Mix free and premium content. Wrap premium ones in '
            + '<PremiumGate />.',
        accent: '#60A5FA'
    },
    {
        title: 'Sample feature 3',
        body: 'Auth is reached via Profile or any premium gate.',
        accent: '#8B5CF6'
    }
];

export default function ExploreScreen() {
    const { colors } = useTheme();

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
                    EXPLORE
                </Text>
                <Text style={[s.title, { color: colors.text }]}>
                    Conteúdo
                </Text>
                <Text style={[s.sub, { color: colors.textSec }]}>
                    Tudo aqui é livre para qualquer pessoa.
                </Text>

                <View style={s.grid}>
                    {FEATURES.map(f => (
                        <TouchableOpacity
                            key={f.title}
                            style={[
                                s.card,
                                {
                                    backgroundColor: colors.card,
                                    borderColor: colors.border
                                }
                            ]}
                            activeOpacity={0.85}
                        >
                            <View
                                style={[
                                    s.dot,
                                    { backgroundColor: f.accent }
                                ]}
                            />
                            <Text
                                style={[
                                    s.cardTitle,
                                    { color: colors.text }
                                ]}
                            >
                                {f.title}
                            </Text>
                            <Text
                                style={[
                                    s.cardBody,
                                    { color: colors.textSec }
                                ]}
                            >
                                {f.body}
                            </Text>
                        </TouchableOpacity>
                    ))}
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
    grid: { gap: 12 },
    card: {
        borderWidth: 1,
        borderRadius: 16,
        padding: 20,
        gap: 8
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginBottom: 4
    },
    cardTitle: {
        fontSize: 17,
        fontWeight: '500'
    },
    cardBody: {
        fontSize: 14,
        lineHeight: 20
    }
});
