import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field } from '@/components/field';
import fetchApi from '@/lib/fetch-api';
import type { Role } from '@/lib/types';
import { AuthPage, TextLink } from './auth-page';

// With an email that already has a user, the API only creates the
// account and asks them to sign in.
type SignupResponse =
    | { existingUser: true; message: string }
    | {
        existingUser?: false;
        user: { id: string; role: Role };
        account: { id: string };
    };

export default function SignupPage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [accountName, setAccountName] = useState('');

    const signup = useMutation({
        mutationFn: () => fetchApi<SignupResponse>('signup', {
            name,
            email,
            password,
            account_name: accountName || name
        }, 'POST'),
        onSuccess: res => {
            if (res.existingUser) {
                toast.info(res.message);
                navigate('/login');
                return;
            }
            localStorage.setItem('user', JSON.stringify(res.user));
            navigate(`/account/${res.account.id}`);
        }
    });

    return (
        <AuthPage
            title={t('signup.title')}
            subtitle={t('signup.subtitle')}
            submit={t(signup.isPending ? 'signup.submitting' : 'signup.submit')}
            loading={signup.isPending}
            onSubmit={() => signup.mutate()}
            footer={(
                <p>
                    {t('signup.hasAccount')}{' '}
                    <TextLink to="/login">{t('signup.login')}</TextLink>
                </p>
            )}
        >
            <Field
                label={t('common.name')}
                autoComplete="name"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder={t('signup.namePlaceholder')}
                required
            />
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
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t('common.passwordHint')}
                minLength={6}
                required
            />
            <Field
                label={t('signup.organization')}
                autoComplete="organization"
                value={accountName}
                onChange={e => setAccountName(e.target.value)}
                placeholder={t('signup.organizationPlaceholder')}
            />
        </AuthPage>
    );
}
