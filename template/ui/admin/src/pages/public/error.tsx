import { Link, useRouteError } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export default function ErrorPage() {
    const { t } = useTranslation();
    const error = useRouteError() as { status?: number } | null;
    // No error, or a 404 from the router: the page doesn't exist.
    const notFound = !error || error.status === 404;

    return (
        <div className="min-h-screen flex items-center justify-center bg-background">
            <div className="text-center space-y-4">
                <h1 className="text-4xl font-bold">
                    {notFound ? 404 : error.status ?? 500}
                </h1>
                <p className="text-muted-foreground">
                    {t(notFound ? 'errors.pageNotFound' : 'errors.generic')}
                </p>
                <Button asChild>
                    <Link to="/">{t('errors.backHome')}</Link>
                </Button>
            </div>
        </div>
    );
}
