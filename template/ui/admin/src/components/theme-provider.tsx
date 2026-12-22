import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode
} from 'react';

type Theme = 'dark' | 'light' | 'system';

const SYSTEM_DARK = '(prefers-color-scheme: dark)';

interface ThemeProviderState {
    theme: Theme;
    /** What is on the screen: 'system' already decided. */
    isDark: boolean;
    setTheme: (theme: Theme) => void;
}

const ThemeProviderContext = createContext<ThemeProviderState>({
    theme: 'system',
    isDark: false,
    setTheme: () => null
});

interface ThemeProviderProps {
    children: ReactNode;
    defaultTheme?: Theme;
    storageKey?: string;
}

export function ThemeProvider({
    children,
    defaultTheme = 'system',
    storageKey = 'ui-theme'
}: ThemeProviderProps) {
    const [theme, setTheme] = useState<Theme>(
        () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
    );

    const [systemDark, setSystemDark] = useState(
        () => window.matchMedia(SYSTEM_DARK).matches
    );
    const isDark = theme === 'system' ? systemDark : theme === 'dark';

    // The computer may change at sunset, with the page open.
    useEffect(() => {
        const query = window.matchMedia(SYSTEM_DARK);
        const follow = () => setSystemDark(query.matches);
        query.addEventListener('change', follow);
        return () => query.removeEventListener('change', follow);
    }, []);

    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
    }, [isDark]);

    const value = {
        theme,
        isDark,
        setTheme: (newTheme: Theme) => {
            localStorage.setItem(storageKey, newTheme);
            setTheme(newTheme);
        }
    };

    return (
        <ThemeProviderContext.Provider value={value}>
            {children}
        </ThemeProviderContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeProviderContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}
