import {
    createContext,
    useState,
    useContext,
    useEffect,
    type ReactNode
} from 'react';
import { Appearance, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    getSkin,
    type Skin,
    type SkinId,
    type ThemeMode,
    type ThemePalette
} from '../theme/colors';

const MODE_KEY = '@{{PROJECT_SLUG}}:theme';
const SKIN_KEY = '@{{PROJECT_SLUG}}:skin';
const DEFAULT_MODE: ThemeMode = '{{DEFAULT_THEME}}';

interface ThemeContextValue {
    isDark: boolean;
    mode: ThemeMode;
    skin: Skin;
    colors: ThemePalette;
    setMode: (mode: ThemeMode) => void;
    setSkin: (id: SkinId) => void;
    ready: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isMode(value: string | null): value is ThemeMode {
    return value === 'light' || value === 'dark' || value === 'system';
}

function save(key: string, value: string): void {
    AsyncStorage.setItem(key, value).catch(err => {
        console.error('[theme] save failed', err);
    });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const system = useColorScheme();
    const [mode, setModeState] = useState<ThemeMode>(DEFAULT_MODE);
    const [skin, setSkinState] = useState<Skin>(getSkin(null));
    const [ready, setReady] = useState<boolean>(false);

    useEffect(() => {
        AsyncStorage.multiGet([MODE_KEY, SKIN_KEY])
            .then(pairs => {
                const saved = new Map(pairs);
                const savedMode = saved.get(MODE_KEY) ?? null;
                if (isMode(savedMode)) {
                    setModeState(savedMode);
                }
                setSkinState(getSkin(saved.get(SKIN_KEY) ?? null));
            })
            .catch(err => console.error('[theme] load failed', err))
            .finally(() => setReady(true));
    }, []);

    useEffect(() => {
        if (ready) {
            Appearance.setColorScheme(mode === 'system' ? 'auto' : mode);
        }
    }, [mode, ready]);

    const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';

    function setMode(next: ThemeMode) {
        setModeState(next);
        save(MODE_KEY, next);
    }

    function setSkin(id: SkinId) {
        setSkinState(getSkin(id));
        save(SKIN_KEY, id);
    }

    const colors = isDark ? skin.dark : skin.light;

    return (
        <ThemeContext.Provider
            value={{ isDark, mode, skin, colors, setMode, setSkin, ready }}
        >
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme(): ThemeContextValue {
    const ctx = useContext(ThemeContext);
    if (!ctx) {
        throw new Error('useTheme must be used within ThemeProvider');
    }
    return ctx;
}

export default ThemeContext;
