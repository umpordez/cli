import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register({
    url: 'http://localhost:5173/',
    settings: { navigation: { disableMainFrameNavigation: true } }
});

interface FakeBrowser {
    happyDOM: {
        settings: { navigation: { disableFallbackToSetURL: boolean } };
    };
}

export function keepAddressUntilReload(): void {
    const { happyDOM } = window as unknown as FakeBrowser;
    happyDOM.settings.navigation.disableFallbackToSetURL = true;
}

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
