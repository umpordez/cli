import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    StatusBar,
    TouchableOpacity,
    ScrollView,
    Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LogOut, Moon, Sun } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';

export default function ProfileScreen() {
    const { colors, isDark, toggle } = useTheme();
    const { user, signOut } = useAuth();

    function confirmSignOut() {
        Alert.alert(
            'Sair da conta',
            'Tem certeza que deseja sair?',
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Sair',
                    style: 'destructive',
                    onPress: () => {
                        signOut().catch(err => {
                            console.warn('[profile] signOut error:', err);
                        });
                    }
                }
            ]
        );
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
                    CONTA
                </Text>
                <Text style={[s.title, { color: colors.text }]}>
                    Perfil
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
                    <View style={s.row}>
                        <Text
                            style={[
                                s.label,
                                { color: colors.textMuted }
                            ]}
                        >
                            Nome
                        </Text>
                        <Text
                            style={[s.value, { color: colors.text }]}
                        >
                            {user?.display_name ?? user?.name ?? '—'}
                        </Text>
                    </View>
                    <View style={[s.row, s.rowDivider, {
                        borderTopColor: colors.border
                    }]}>
                        <Text
                            style={[
                                s.label,
                                { color: colors.textMuted }
                            ]}
                        >
                            E-mail
                        </Text>
                        <Text
                            style={[s.value, { color: colors.text }]}
                        >
                            {user?.email ?? '—'}
                        </Text>
                    </View>
                </View>

                <TouchableOpacity
                    style={[
                        s.button,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border
                        }
                    ]}
                    onPress={toggle}
                    activeOpacity={0.85}
                >
                    {isDark
                        ? <Sun size={18} color={colors.text} />
                        : <Moon size={18} color={colors.text} />
                    }
                    <Text
                        style={[s.buttonText, { color: colors.text }]}
                    >
                        Tema {isDark ? 'claro' : 'escuro'}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[
                        s.button,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border
                        }
                    ]}
                    onPress={confirmSignOut}
                    activeOpacity={0.85}
                >
                    <LogOut size={18} color="#F87171" />
                    <Text
                        style={[s.buttonText, { color: '#F87171' }]}
                    >
                        Sair
                    </Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const s = StyleSheet.create({
    content: {
        paddingHorizontal: 28,
        paddingTop: 24,
        paddingBottom: 48,
        gap: 16
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        marginBottom: 8
    },
    title: {
        fontSize: 32,
        fontWeight: '300',
        marginBottom: 12
    },
    card: {
        borderWidth: 1,
        borderRadius: 16,
        paddingHorizontal: 20,
        paddingVertical: 8
    },
    row: {
        paddingVertical: 14,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center'
    },
    rowDivider: {
        borderTopWidth: StyleSheet.hairlineWidth
    },
    label: {
        fontSize: 13,
        fontWeight: '500',
        letterSpacing: 0.3
    },
    value: {
        fontSize: 14,
        fontWeight: '500'
    },
    button: {
        borderWidth: 1,
        borderRadius: 14,
        paddingVertical: 16,
        paddingHorizontal: 18,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12
    },
    buttonText: {
        fontSize: 15,
        fontWeight: '500'
    }
});
