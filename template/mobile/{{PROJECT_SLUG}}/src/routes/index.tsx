import { useCallback, useEffect, useRef } from 'react';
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
    StyleSheet,
    View,
    StatusBar
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    Home,
    Compass,
    BookOpen,
    User,
    Sparkles
} from 'lucide-react-native';

import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { backupToCloud } from '../services/backup';
import { hideSplash } from '../services/splash';
import { flushPendingTarget, navigationRef } from './navigation';
import type {
    AuthStackParamList,
    AppStackParamList,
    MainTabsParamList,
    OnboardingStackParamList
} from './types';

import WelcomeScreen from '../pages/onboarding/Welcome';
import OnboardingScreen from '../pages/onboarding/Onboarding';
import FirstActionScreen from '../pages/onboarding/FirstAction';

import AuthLandingScreen from '../pages/auth/AuthLanding';
import LoginScreen from '../pages/auth/Login';
import SignupScreen from '../pages/auth/Signup';
import ForgotPasswordScreen from '../pages/auth/ForgotPassword';

import HomeScreen from '../pages/main/Home';
import ExploreScreen from '../pages/main/Explore';
import ActionScreen from '../pages/main/Action';
import LibraryScreen from '../pages/main/Library';
import ProfileScreen from '../pages/main/Profile';

const OnboardingNav = createNativeStackNavigator<OnboardingStackParamList>();
const AuthStackNav = createNativeStackNavigator<AuthStackParamList>();
const AppStackNav  = createNativeStackNavigator<AppStackParamList>();
const TabsNav      = createBottomTabNavigator<MainTabsParamList>();

function useStatusBarStyle(): 'light' | 'dark' {
    const { colors } = useTheme();
    return colors.statusBar === 'light-content' ? 'light' : 'dark';
}

function OnboardingStack() {
    const statusBarStyle = useStatusBarStyle();
    return (
        <OnboardingNav.Navigator
            screenOptions={{
                headerShown: false,
                statusBarStyle,
                animation: 'slide_from_right'
            }}
        >
            <OnboardingNav.Screen
                name="Welcome"
                component={WelcomeScreen}
                options={{ animation: 'fade' }}
            />
            <OnboardingNav.Screen
                name="Onboarding"
                component={OnboardingScreen}
            />
            <OnboardingNav.Screen
                name="FirstAction"
                component={FirstActionScreen}
                options={{ animation: 'fade' }}
            />
        </OnboardingNav.Navigator>
    );
}

function AuthStack() {
    const statusBarStyle = useStatusBarStyle();
    return (
        <AuthStackNav.Navigator
            screenOptions={{
                headerShown: false,
                statusBarStyle,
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

function CenterButton() {
    const { colors } = useTheme();
    return (
        <View
            style={[
                tabStyles.centerBtn,
                {
                    backgroundColor: colors.primary,
                    shadowColor: colors.primary
                }
            ]}
        >
            <Sparkles
                size={22}
                color={colors.onPrimary}
                strokeWidth={1.8}
            />
        </View>
    );
}

function TabIcon({
    Icon,
    focused,
    color
}: {
    Icon: typeof Home;
    focused: boolean;
    color: string;
}) {
    return (
        <Icon
            size={22}
            color={color}
            strokeWidth={focused ? 2 : 1.6}
        />
    );
}

function MainTabs() {
    const insets = useSafeAreaInsets();
    const { colors } = useTheme();
    const { t } = useTranslation();

    const tabBarHeight = 64 + Math.max(insets.bottom, 8);

    return (
        <TabsNav.Navigator
            screenOptions={({ route }) => ({
                headerShown: false,
                tabBarButtonTestID: `tab-${route.name}`,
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
            })}
        >
            <TabsNav.Screen
                name="Home"
                component={HomeScreen}
                options={{
                    title: t('tabs.home'),
                    tabBarIcon: props => (
                        <TabIcon Icon={Home} {...props} />
                    )
                }}
            />
            <TabsNav.Screen
                name="Explore"
                component={ExploreScreen}
                options={{
                    title: t('tabs.explore'),
                    tabBarIcon: props => (
                        <TabIcon Icon={Compass} {...props} />
                    )
                }}
            />
            <TabsNav.Screen
                name="Action"
                component={ActionScreen}
                options={{
                    title: '',
                    tabBarLabel: () => null,
                    tabBarIcon: () => <CenterButton />
                }}
            />
            <TabsNav.Screen
                name="Library"
                component={LibraryScreen}
                options={{
                    title: t('tabs.library'),
                    tabBarIcon: props => (
                        <TabIcon Icon={BookOpen} {...props} />
                    )
                }}
            />
            <TabsNav.Screen
                name="Profile"
                component={ProfileScreen}
                options={{
                    title: t('tabs.profile'),
                    tabBarIcon: props => (
                        <TabIcon Icon={User} {...props} />
                    )
                }}
            />
        </TabsNav.Navigator>
    );
}

const tabStyles = StyleSheet.create({
    centerBtn: {
        position: 'absolute',
        top: -22,
        width: 58,
        height: 58,
        borderRadius: 29,
        justifyContent: 'center',
        alignItems: 'center',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.5,
        shadowRadius: 18,
        elevation: 14
    }
});

function AppStack() {
    const { colors } = useTheme();
    const statusBarStyle = useStatusBarStyle();
    return (
        <AppStackNav.Navigator
            screenOptions={{
                headerShown: false,
                statusBarStyle,
                contentStyle: { backgroundColor: colors.bg }
            }}
        >
            <AppStackNav.Screen
                name="MainTabs"
                component={MainTabs}
            />
            <AppStackNav.Screen
                name="AuthStack"
                component={AuthStack}
                options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom'
                }}
            />
        </AppStackNav.Navigator>
    );
}

function PremiumStatusRefresher() {
    const { refreshPremiumStatus, signed } = useAuth();
    const ref = useRef(refreshPremiumStatus);
    ref.current = refreshPremiumStatus;

    useEffect(() => {
        if (!signed) {
            return;
        }
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                ref.current().catch(err => {
                    console.warn('[premium] refresh error:', err);
                });
            }
        });
        return () => sub.remove();
    }, [signed]);

    return null;
}

const AUTO_BACKUP_INTERVAL_MS = 60 * 60 * 1000;
let _lastAutoBackupAt = 0;

function useAutoBackup() {
    const { signed, user, ensureFreshToken, bumpDataVersion } = useAuth();
    const bumpRef = useRef(bumpDataVersion);
    bumpRef.current = bumpDataVersion;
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
                const { restored } = await backupToCloud(t);
                if (restored) {
                    bumpRef.current();
                }
            }
        } catch (err) {
            console.warn(
                '[auto-backup] error:',
                (err as Error).message
            );
        }
    }, [signed, isPremium, ensureFreshToken]);

    useEffect(() => {
        void tryBackup();
    }, [tryBackup]);

    useEffect(() => {
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active') {
                void tryBackup();
            }
        });
        return () => sub.remove();
    }, [tryBackup]);
}

export default function Routes() {
    const { loading, hasCompletedOnboarding } = useAuth();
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
            <StatusBar barStyle={colors.statusBar} />
            <NavigationContainer
                ref={navigationRef}
                onReady={() => {
                    hideSplash();
                    flushPendingTarget();
                }}
                theme={navTheme}
            >
                {hasCompletedOnboarding ? <AppStack /> : <OnboardingStack />}
            </NavigationContainer>
            <PremiumStatusRefresher />
        </>
    );
}
