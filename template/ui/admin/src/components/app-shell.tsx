import { useEffect, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageMenu } from '@/components/language-menu';
import { NavUser } from '@/components/nav-user';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarRail,
    SidebarTrigger,
    useSidebar
} from '@/components/ui/sidebar';
import { useUser } from '@/hooks/use-user';

export interface NavSection {
    title: string;
    items: { label: string; href: string; icon: LucideIcon }[];
}

interface AppShellProps {
    /** Top of the sidebar: where you are, and a link out of it. */
    brand: { icon: ReactNode; title: string; subtitle: string; href: string };
    sections: NavSection[];
}

/** Sidebar + header around the routed page. */
export function AppShell({ brand, sections }: AppShellProps) {
    return (
        <SidebarProvider>
            <SkipToContent />
            <AppSidebar brand={brand} sections={sections} />
            <SidebarInset className="min-w-0">
                <AppHeader />
                {/* SidebarInset is the <main>. */}
                <div id={MAIN_ID} tabIndex={-1} className="flex-1 p-4 sm:p-6 outline-none">
                    <Outlet />
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}

const MAIN_ID = 'main';

// First stop of the Tab key, off screen until then: jumps over the
// menu, straight to the page.
function SkipToContent() {
    const { t } = useTranslation();
    return (
        <a
            href={`#${MAIN_ID}`}
            className="fixed left-2 top-2 z-50 -translate-y-16 rounded-md border bg-background px-3 py-2 text-sm shadow-sm focus:translate-y-0"
        >
            {t('common.skipToContent')}
        </a>
    );
}

function AppSidebar({ brand, sections }: AppShellProps) {
    const { pathname } = useLocation();
    const { setOpenMobile } = useSidebar();

    // On a phone the menu covers the page: picking one closes it.
    useEffect(() => {
        setOpenMobile(false);
    }, [pathname, setOpenMobile]);

    const isActive = (href: string) => `${pathname}/`.startsWith(`${href}/`);

    return (
        <Sidebar collapsible="icon">
            <SidebarHeader className="border-b">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link to={brand.href}>
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground text-sm font-bold">
                                    {brand.icon}
                                </div>
                                <div className="grid flex-1 text-left text-sm leading-tight">
                                    <span className="truncate font-semibold">{brand.title}</span>
                                    <span className="truncate text-xs text-muted-foreground">
                                        {brand.subtitle}
                                    </span>
                                </div>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>
            <SidebarContent>
                {sections.map(({ title, items }) => (
                    <SidebarGroup key={title}>
                        <SidebarGroupLabel>{title}</SidebarGroupLabel>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                {items.map(({ label, href, icon: Icon }) => (
                                    <SidebarMenuItem key={href}>
                                        <SidebarMenuButton
                                            asChild
                                            isActive={isActive(href)}
                                            tooltip={label}
                                        >
                                            <Link
                                                to={href}
                                                aria-current={isActive(href) ? 'page' : undefined}
                                            >
                                                <Icon />
                                                <span>{label}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                ))}
            </SidebarContent>
            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    );
}

function AppHeader() {
    const { t } = useTranslation();
    const { user } = useUser();
    const { toggleSidebar, isMobile } = useSidebar();

    return (
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            {isMobile ? (
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={t('common.toggleMenu')}
                    onClick={toggleSidebar}
                >
                    <Menu />
                </Button>
            ) : (
                <SidebarTrigger className="-ml-1" />
            )}
            <Separator orientation="vertical" className="mr-2 h-4" />
            <span className="min-w-0 truncate text-sm text-muted-foreground">
                {user?.name}
            </span>
            <div className="ml-auto flex shrink-0 gap-2">
                <LanguageMenu />
                <ThemeToggle />
            </div>
        </header>
    );
}
