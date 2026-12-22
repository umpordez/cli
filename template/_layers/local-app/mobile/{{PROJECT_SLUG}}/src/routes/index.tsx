import { StatusBar } from 'react-native';
import {
    NavigationContainer,
    DefaultTheme,
    DarkTheme
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Home, Settings } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';
import { hideSplash } from '../services/splash';
import HomeScreen from '../pages/Home';
import SettingsScreen from '../pages/Settings';
import { flushPendingTarget, navigationRef } from './navigation';
import { AppStackParamList, TabsParamList } from './types';

const Stack = createNativeStackNavigator<AppStackParamList>();
const TabsNav = createBottomTabNavigator<TabsParamList>();

function Tabs() {
    const { colors } = useTheme();
    const { t } = useTranslation();

    return (
        <TabsNav.Navigator
            screenOptions={({ route }) => ({
                headerShown: false,
                // Stable ids for e2e and screenshot flows (any language).
                tabBarButtonTestID: `tab-${route.name}`,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.textMuted,
                tabBarStyle: {
                    backgroundColor: colors.tabBg,
                    borderTopColor: colors.tabBorder
                }
            })}
        >
            <TabsNav.Screen
                name="Home"
                component={HomeScreen}
                options={{
                    title: t('tabs.home'),
                    tabBarIcon: ({ color }) => (
                        <Home size={22} color={color} />
                    )
                }}
            />
            <TabsNav.Screen
                name="Settings"
                component={SettingsScreen}
                options={{
                    title: t('tabs.settings'),
                    tabBarIcon: ({ color }) => (
                        <Settings size={22} color={color} />
                    )
                }}
            />
        </TabsNav.Navigator>
    );
}

export default function Routes() {
    const { colors, isDark, ready } = useTheme();

    if (!ready) {
        return null;
    }

    const base = isDark ? DarkTheme : DefaultTheme;

    return (
        <NavigationContainer
            ref={navigationRef}
            onReady={() => {
                // The first screen is mounted: fade the splash into it.
                hideSplash();
                flushPendingTarget();
            }}
            theme={{
                ...base,
                colors: {
                    ...base.colors,
                    background: colors.bg,
                    card: colors.card,
                    primary: colors.primary,
                    text: colors.text,
                    border: colors.border
                }
            }}
        >
            <StatusBar barStyle={colors.statusBar} />
            <Stack.Navigator
                screenOptions={{
                    headerShown: false,
                    // iOS: each native screen owns the status bar, and
                    // its default follows the system, not the app's
                    // theme: dark text on the dark skin.
                    statusBarStyle: colors.statusBar === 'light-content'
                        ? 'light'
                        : 'dark'
                }}
            >
                <Stack.Screen name="Tabs" component={Tabs} />
            </Stack.Navigator>
        </NavigationContainer>
    );
}
