import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/field';
import fetchApi from '@/lib/fetch-api';
import { returnTo } from '@/lib/return-to';
import type { Role } from '@/lib/types';
import { AuthPage, TextLink } from './auth-page';

export default function LoginPage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const login = useMutation({
        mutationFn: () => fetchApi<{ user: { role: Role } }>(
            'login', { email, password }, 'POST'
        ),
        onSuccess: ({ user }) => {
            localStorage.setItem('user', JSON.stringify(user));
            const last = localStorage.getItem('lastAccountId');
            const home = user.role === 'admin'
                ? '/admin/dashboard'
                : last ? `/account/${last}` : '/user/select-account';
            // Sent here by a page that needs a login: back to it.
            navigate(returnTo() ?? home, { replace: true });
        }
    });

    return (
        <AuthPage
            title={t('login.title')}
            subtitle={t('login.subtitle')}
            submit={t(login.isPending ? 'login.submitting' : 'login.submit')}
            loading={login.isPending}
            onSubmit={() => login.mutate()}
            footer={(
                <>
                    <TextLink to="/forgot-password">{t('login.forgot')}</TextLink>
                    <p>
                        {t('login.noAccount')}{' '}
                        <TextLink to="/signup">{t('login.signup')}</TextLink>
                    </p>
                </>
            )}
        >
            <Field
                label={t('common.email')}
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={t('common.emailPlaceholder')}
                required
            />
            <Field
                label={t('common.password')}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t('login.passwordPlaceholder')}
                required
            />
        </AuthPage>
    );
}
