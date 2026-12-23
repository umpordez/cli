import { Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { useTheme, type Theme } from './theme-provider';

const THEMES: { theme: Theme; icon: typeof Sun }[] = [
    { theme: 'light', icon: Sun },
    { theme: 'dark', icon: Moon },
    { theme: 'system', icon: Monitor }
];

export function ThemeToggle() {
    const { t } = useTranslation();
    const { theme: current, setTheme } = useTheme();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
                    aria-label={t('common.theme')}
                >
                    <Sun className="dark:hidden" />
                    <Moon className="hidden dark:block" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {THEMES.map(({ theme, icon: Icon }) => (
                    <DropdownMenuItem
                        key={theme}
                        onClick={() => setTheme(theme)}
                        className={theme === current ? 'font-semibold' : undefined}
                    >
                        <Icon className="mr-2 h-4 w-4" aria-hidden="true" />
                        {t(`common.themes.${theme}`)}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
