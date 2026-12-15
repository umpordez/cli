import { Outlet } from 'react-router-dom';
import { LanguageMenu } from '@/components/language-menu';

export default function PublicLayout() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
            <div className="absolute right-4 top-4">
                <LanguageMenu />
            </div>
            <Outlet />
        </div>
    );
}
