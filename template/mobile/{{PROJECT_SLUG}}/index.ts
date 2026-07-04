// Polyfill browser globals that Metro / third-party packages expect but
// don't exist in the React Native / Hermes environment.
if (typeof globalThis.location === 'undefined') {
    globalThis.location = {
        protocol: 'https:',
        hostname: 'localhost',
        host: 'localhost:8081',
        port: '8081',
        pathname: '/',
        href: 'https://localhost:8081/',
        origin: 'https://localhost:8081'
    } as unknown as Location;
}

if (typeof globalThis.document === 'undefined') {
    globalThis.document = {
        createElement: () => ({}),
        getElementById: () => null
    } as unknown as Document;
}

import { registerRootComponent } from 'expo';
import { createElement, ComponentType } from 'react';
import { ScrollView, Text } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

// Boot-crash catcher: if ANY module in the app's import graph
// throws at load time, render the error on screen instead of
// hanging forever on the native splash. In Release there is no
// red box — without this, a load-time crash is invisible.
let App: ComponentType;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    App = (require('./App') as { default: ComponentType }).default;
} catch (err) {
    const message = err instanceof Error
        ? `${err.message}\n\n${err.stack ?? ''}`
        : String(err);
    App = function BootError() {
        SplashScreen.hideAsync().catch(() => { /* best-effort */ });
        return createElement(
            ScrollView,
            {
                style: { flex: 1, backgroundColor: '#0F1416' },
                contentContainerStyle: {
                    padding: 24,
                    paddingTop: 100
                }
            },
            createElement(
                Text,
                {
                    style: {
                        color: '#f87171',
                        fontSize: 16,
                        fontWeight: '700',
                        marginBottom: 12
                    }
                },
                'Erro ao iniciar o aplicativo'
            ),
            createElement(
                Text,
                { style: { color: '#e4e8f2', fontSize: 12 } },
                message
            )
        );
    };
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately.
registerRootComponent(App);
