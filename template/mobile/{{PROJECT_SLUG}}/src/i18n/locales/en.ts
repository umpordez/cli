export default {
    common: {
        continue: 'continue',
        back: 'back',
        skip: 'skip',
        ok: 'ok',
        cancel: 'cancel',
        close: 'close',
        confirm: 'confirm',
        undo: 'undo',
        loading: 'loading',
        save: 'save',
        done: 'done',
        retry: 'retry',
        signIn: 'sign in',
        signOut: 'sign out',
        signOutConfirmTitle: 'sign out',
        signOutConfirmBody:
            'you can keep using the app, but you lose sync.',
        upgrade: 'upgrade'
    },
    onboarding: {
        welcome: {
            wordmark: '{{PROJECT_NAME_UPPER}}',
            title: '{{PROJECT_NAME}}',
            subtitle: '{{PROJECT_DESCRIPTION}}',
            cta: 'get started',
            hint: 'no account needed'
        },
        question: {
            title: 'where do you want to start?',
            sub: 'your answer sets up the first thing for you.'
        },
        starts: {
            work: {
                label: 'work',
                sub: 'a project or a task',
                first: 'write down the next step of my project'
            },
            learn: {
                label: 'learning',
                sub: 'a topic or a course',
                first: 'read for 15 minutes'
            },
            life: {
                label: 'daily life',
                sub: 'home, health, plans',
                first: 'go for a walk'
            },
            other: {
                label: 'something else',
                sub: 'start from a blank page',
                first: ''
            }
        },
        firstAction: {
            title: 'your first one',
            body: 'keep it or write your own. it will be waiting for you on '
                + 'the home screen.',
            cta: 'save and start'
        }
    },
    auth: {
        landing: {
            wordmark: '{{PROJECT_NAME_UPPER}}',
            title: 'welcome.',
            subtitle: 'sign in or create an account to begin.',
            apple: 'continue with apple',
            google: 'continue with google',
            createWithEmail: 'create account with email',
            loginWithEmail: 'sign in with email',
            terms: 'by continuing, you accept our terms and privacy.',
            divider: 'or',
            errors: {
                tokenMissing: "couldn't get a token.",
                appleNoToken: "apple didn't return an identity token.",
                appleGeneric: 'failed to sign in with apple.',
                googleStart: 'failed to start google sign-in.'
            },
            success: 'welcome!',
            signInFailed: 'sign-in failed'
        },
        login: {
            eyebrow: 'EXISTING ACCOUNT',
            title: 'sign in',
            sub: 'pick up where you left off.',
            emailLabel: 'email',
            emailPlaceholder: 'you@email.com',
            passwordLabel: 'password',
            passwordPlaceholder: '••••••••',
            forgot: 'forgot password',
            cta: 'sign in',
            success: 'welcome back!',
            failedTitle: 'sign-in failed',
            allFieldsRequired: 'fill in all fields.'
        },
        signup: {
            eyebrow: 'NEW ACCOUNT',
            title: 'create account',
            sub: 'start in seconds.',
            nameLabel: 'name',
            namePlaceholder: 'your name',
            emailLabel: 'email',
            emailPlaceholder: 'you@email.com',
            passwordLabel: 'password',
            passwordPlaceholder: 'at least {{count}} characters',
            cta: 'create account',
            success: 'account created!',
            failedTitle: 'sign-up failed',
            allFieldsRequired: 'fill in all fields.',
            passwordTooShort:
                'password must be at least {{count}} characters.'
        },
        forgot: {
            eyebrow: 'RECOVERY',
            title: 'forgot\npassword',
            sub: "we'll send you a reset link.",
            emailLabel: 'email',
            emailPlaceholder: 'you@email.com',
            cta: 'send link',
            ctaSent: 'sent',
            successTitle: 'email sent',
            successBody: 'check your inbox.',
            errorTitle: 'error',
            emptyEmail: 'enter your email.'
        }
    },
    home: {
        greetingSigned: 'hi, {{name}}.',
        greetingAnonymous: 'hi.',
        delete: 'delete',
        deleted: 'item deleted',
        emptyTitle: 'nothing here yet',
        empty: 'add the first one, it takes a few seconds.',
        add: 'add the first one'
    },
    explore: {
        title: 'content',
        sub: 'everything here is free for everyone.',
        cards: [
            {
                title: 'sample feature 1',
                body: 'free for everyone. edit '
                    + 'src/pages/main/Explore.tsx.'
            },
            {
                title: 'sample feature 2',
                body: 'mix free and premium content. wrap premium '
                    + 'ones in <PremiumGate />.'
            },
            {
                title: 'sample feature 3',
                body: 'auth is reached via profile or any premium gate.'
            }
        ]
    },
    action: {
        title: 'new item',
        body: 'it goes to the top of your home screen.',
        placeholder: 'what do you want to do?',
        cta: 'save'
    },
    library: {
        title: 'your collection',
        sub: 'free items + a few premium features.',
        sectionFree: 'FREE',
        sectionPremium: 'PREMIUM',
        freeCard: {
            title: 'sample item (free)',
            body: 'core features, always available without sign-in.'
        },
        premiumCard: {
            title: 'backup active',
            body: 'your data is saved to the cloud when the app opens, at '
                + 'most once an hour.'
        },
        gateHeadline: 'cross-device sync',
        gateDescriptionAnonymous:
            'sign in and upgrade to sync.',
        gateDescriptionSigned:
            'upgrade to sync your data across devices.',
        anonymousNote:
            'you can still use the app without signing in. locked '
            + 'features unlock after upgrading.',
        freeAccountNote:
            'free account active. tap "upgrade" to unlock premium '
            + 'features.'
    },
    skins: {
        brand: '{{PROJECT_NAME}}',
        violet: 'violet',
        mint: 'mint',
        sunset: 'sunset',
        rose: 'rose'
    },
    theme: {
        skin: 'color',
        light: 'light',
        dark: 'dark',
        system: 'system'
    },
    profile: {
        title: 'profile',
        signInCard: {
            title: 'create your account',
            body: 'sync across devices, recover your data anywhere, '
                + 'and unlock premium features.',
            cta: 'sign in / create account'
        },
        nameLabel: 'name',
        emailLabel: 'email',
        planLabel: 'plan',
        planFree: 'free',
        planPremium: 'premium',
        appearance: 'appearance',
        languageLabel: 'language',
        rateApp: 'rate the app',
        languagePicker: {
            title: 'language',
            subtitle: 'pick the app language.'
        },
        signOut: 'sign out'
    },
    premiumGate: {
        defaultHeadline: 'premium feature',
        defaultDescription: 'upgrade to unlock this feature.',
        cta: 'upgrade'
    },
    tabs: {
        home: 'home',
        explore: 'explore',
        library: 'library',
        profile: 'profile'
    },
    errors: {
        network: 'connection error. check your internet.',
        generic: 'something went wrong. try again.',
        signIn: 'couldn\'t sign you in. try again.',
        iapUnavailable: 'purchases aren\'t available in this build.',
        iapConnection: 'couldn\'t reach the store. check your account.',
        iapOwned:
            'you already have an active subscription. tap "restore purchase".',
        iapTimeout: 'the store took too long. close it and try again.',
        iapFailed: 'the purchase wasn\'t completed.'
    }
};
