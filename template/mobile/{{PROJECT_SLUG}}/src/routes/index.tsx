import React, { useCallback, useEffect } from 'react';
import {
    NavigationContainer,
    DefaultTheme,
    DarkTheme
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
    ActivityIndicator,
    AppState,
    View,
    StatusBar
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, User } from 'lucide-react-native';

import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { backupToCloud } from '../services/backup';
import {
    AuthStackParamList,
    AppStackParamList,
    MainTabsParamList
} from './types';

import AuthLandingScreen from '../pages/auth/AuthLanding';
import LoginScreen from '../pages/auth/Login';
import SignupScreen from '../pages/auth/Signup';
import ForgotPasswordScreen from '../pages/auth/ForgotPassword';

import HomeScreen from '../pages/main/Home';
import ProfileScreen from '../pages/main/Profile';

const AuthStackNav = createNativeStackNavigator<AuthStackParamList>();
const AppStackNav  = createNativeStackNavigator<AppStackParamList>();
const TabsNav      = createBottomTabNavigator<MainTabsParamList>();

function AuthStack() {
    return (
        <AuthStackNav.Navigator
            screenOptions={{
                headerShown: false,
                animation: 'slide_from_right'
            }}
        >
            <AuthStackNav.Screen
                name="AuthLanding"
                component={AuthLandingScreen}
                options={{ animation: 'fade' }}
            />
            <AuthStackNav.Screen
                name="Login"
                component={LoginScreen}
            />
            <AuthStackNav.Screen
                name="Signup"
                component={SignupScreen}
            />
            <AuthStackNav.Screen
                name="ForgotPassword"
                component={ForgotPasswordScreen}
            />
        </AuthStackNav.Navigator>
    );
}

function MainTabs() {
    const insets = useSafeAreaInsets();
    const { colors } = useTheme();

    const tabBarHeight = 64 + Math.max(insets.bottom, 8);

    return (
        <TabsNav.Navigator
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.textMuted,
                tabBarShowLabel: true,
                tabBarStyle: {
                    backgroundColor: colors.tabBg,
                    borderTopWidth: 0.5,
                    borderTopColor: colors.tabBorder,
                    paddingBottom: Math.max(insets.bottom, 6),
                    paddingTop: 8,
                    height: tabBarHeight
                },
                tabBarLabelStyle: {
                    fontSize: 10,
                    fontWeight: '600',
                    letterSpacing: 0.3,
                    marginTop: 0
                }
            }}
        >
            <TabsNav.Screen
                name="Home"
                component={HomeScreen}
                options={{
                    title: 'Início',
                    tabBarIcon: ({ focused, color }) => (
                        <Home
                            size={22}
                            color={color}
                            strokeWidth={focused ? 2 : 1.6}
                            opacity={focused ? 1 : 0.6}
                        />
                    )
                }}
            />
            <TabsNav.Screen
                name="Profile"
                component={ProfileScreen}
                options={{
                    title: 'Perfil',
                    tabBarIcon: ({ focused, color }) => (
                        <User
                            size={22}
                            color={color}
                            strokeWidth={focused ? 2 : 1.6}
                            opacity={focused ? 1 : 0.6}
                        />
                    )
                }}
            />
        </TabsNav.Navigator>
    );
}

function AppStack() {
    const { colors } = useTheme();
    return (
        <AppStackNav.Navigator
            screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg }
            }}
        >
            <AppStackNav.Screen
                name="MainTabs"
                component={MainTabs}
            />
        </AppStackNav.Navigator>
    );
}

// Re-check premium status on every foreground transition — catches
// cancellations the user did externally (App Store / Play Store /
// settings). Apple and Google never push us a webhook so we poll.
function PremiumStatusRefresher() {
    const { refreshPremiumStatus } = useAuth();
    const ref = React.useRef(refreshPremiumStatus);
    ref.current = refreshPremiumStatus;

    useEffect(() => {
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                ref.current().catch(() => { /* swallow — silent */ });
            }
        });
        return () => sub.remove();
    }, []);

    return null;
}

// Premium-gated cloud backup. Runs silently on cold-start and on every
// foreground return. Throttled to at most once per hour. Errors are
// swallowed — backup is best-effort and must never block the UI.
const AUTO_BACKUP_INTERVAL_MS = 60 * 60 * 1000;
let _lastAutoBackupAt = 0;

function useAutoBackup() {
    const { signed, user, ensureFreshToken } = useAuth();
    const isPremium = !!user?.is_premium;

    const tryBackup = useCallback(async () => {
        if (!signed || !isPremium) {
            return;
        }
        const now = Date.now();
        if (now - _lastAutoBackupAt < AUTO_BACKUP_INTERVAL_MS) {
            return;
        }
        _lastAutoBackupAt = now;
        try {
            const t = await ensureFreshToken();
            if (t) {
                await backupToCloud(t);
            }
        } catch (err) {
            console.warn(
                '[auto-backup] error:',
                (err as Error).message
            );
        }
    }, [signed, isPremium, ensureFreshToken]);

    useEffect(() => { tryBackup(); }, [tryBackup]);

    useEffect(() => {
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                tryBackup();
            }
        });
        return () => sub.remove();
    }, [tryBackup]);
}

export default function Routes() {
    const { signed, loading } = useAuth();
    const { colors, isDark, ready } = useTheme();
    useAutoBackup();

    if (loading || !ready) {
        return (
            <View
                style={{
                    flex: 1,
                    justifyContent: 'center',
                    alignItems: 'center',
                    backgroundColor: colors.bg
                }}
            >
                <ActivityIndicator
                    size="small"
                    color={colors.primary}
                />
            </View>
        );
    }

    // React Navigation theme — keeps the modal animations and screen
    // backgrounds aligned with our palette.
    const navTheme = isDark
        ? {
            ...DarkTheme,
            colors: {
                ...DarkTheme.colors,
                background: colors.bg,
                card: colors.card,
                primary: colors.primary,
                text: colors.text,
                border: colors.border
            }
        }
        : {
            ...DefaultTheme,
            colors: {
                ...DefaultTheme.colors,
                background: colors.bg,
                card: colors.card,
                primary: colors.primary,
                text: colors.text,
                border: colors.border
            }
        };

    return (
        <>
            <StatusBar
                barStyle={colors.statusBar}
                backgroundColor={colors.bg}
            />
            <NavigationContainer theme={navTheme}>
                {signed ? <AppStack /> : <AuthStack />}
            </NavigationContainer>
            <PremiumStatusRefresher />
        </>
    );
}
