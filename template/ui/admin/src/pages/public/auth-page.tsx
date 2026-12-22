import type { FormEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

/** Centered column of the signed-out pages; a form when it submits. */
export function AuthPage({ title, subtitle, submit, loading, onSubmit, children, footer }: {
    title: string;
    subtitle: string;
    /** Button label. */
    submit?: string;
    loading?: boolean;
    onSubmit?: () => void;
    children?: ReactNode;
    footer?: ReactNode;
}) {
    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        onSubmit?.();
    }

    return (
        <div className="w-full max-w-sm mx-auto space-y-6">
            <div className="text-center">
                <h1 className="text-2xl font-bold">{title}</h1>
                <p className="text-muted-foreground mt-2">{subtitle}</p>
            </div>
            {onSubmit && (
                <form onSubmit={handleSubmit} className="space-y-4">
                    {children}
                    <Button
                        type="submit"
                        disabled={loading}
                        aria-busy={loading}
                        className="w-full"
                    >
                        {submit}
                    </Button>
                </form>
            )}
            <div className="text-center text-sm text-muted-foreground space-y-2">
                {footer}
            </div>
        </div>
    );
}

export function TextLink({ to, children }: {
    to: string;
    children: ReactNode;
}) {
    return (
        <Link to={to} className="text-primary hover:underline">{children}</Link>
    );
}
