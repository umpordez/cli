export default {
    meta: {
        siteTitle: '{{PROJECT_NAME}}',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'What it does',
        howItWorks: 'How it works',
        contact: 'Contact',
        login: 'Sign in',
        ctaPrimary: 'Create account',
        skip: 'Skip to content',
        main: 'Main',
        menu: 'Menu',
        language: 'Language',
        theme: 'Theme',
        themes: {
            light: 'Light',
            dark: 'Dark',
            system: 'System'
        }
    },
    hero: {
        badge: 'TODO: what matters most, like "free for up to 3 people"',
        title: '{{PROJECT_NAME}}',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaPrimary: 'Create account',
        ctaSecondary: 'See what it does'
    },
    features: {
        eyebrow: 'What it does',
        title: 'TODO: what someone gets done with {{PROJECT_NAME}}',
        sub: 'TODO: one sentence on who it is for and the problem they have '
            + 'today.',
        items: [
            {
                title: 'TODO: the main thing',
                body: 'TODO: what the person does and what happens next. A '
                    + 'number or a detail only you know says more than '
                    + '"fast" or "simple".'
            },
            {
                title: 'TODO: the second thing',
                body: 'TODO: what changes compared with the spreadsheet, or '
                    + 'the other tool, they use today.'
            },
            {
                title: 'TODO: the third thing',
                body: 'TODO: only if it is true and it matters. Two good items'
                    + ' are better than six that fit any product: delete '
                    + 'this one if you have nothing to say.'
            }
        ]
    },
    howItWorks: {
        eyebrow: 'How it works',
        title: 'TODO: from signing up to the first result',
        sub: 'TODO: how long that takes, honestly.',
        steps: [
            {
                title: 'Create your account',
                body: 'A name, an email and a password.'
            },
            {
                title: 'TODO: the first thing to do',
                body: 'TODO: what the person adds or sets up first, and how '
                    + 'long it takes.'
            },
            {
                title: 'TODO: the first result',
                body: 'TODO: what they see when it works. This is the part '
                    + 'worth describing well.'
            }
        ]
    },
    cta: {
        title: 'Try {{PROJECT_NAME}}',
        body: 'TODO: what it costs and what happens after signing up. If there'
            + ' is a free plan or a trial, say for how long and whether it '
            + 'asks for a card.',
        primary: 'Create account',
        secondary: 'Write to us'
    },
    footer: {
        product: 'Product',
        support: 'Support',
        contact: 'Contact',
        terms: 'Terms of Use',
        privacy: 'Privacy'
    },
    legal: {
        updated: 'Last updated:',
        more: 'Legal pages'
    },
    privacy: {
        title: 'Privacy Policy',
        lead: 'What {{PROJECT_NAME}} knows about you, why, and how '
            + 'to see, fix or delete it.',
        sections: [
            {
                title: 'Who is responsible',
                body: '{{PROJECT_NAME}} is the service published '
                    + 'at {{DOMAIN}}. This policy covers '
                    + 'this site and the service. To talk to us about your '
                    + 'data, write to '
                    + 'contact@{{DOMAIN}}.'
            },
            {
                title: 'What we collect',
                body: 'If you create an account, we keep the name and email '
                    + 'address you give us and a hash of your password, never '
                    + 'the password itself. We also keep what you add while '
                    + 'using the service. Like any server, ours records the IP '
                    + 'address, date and address of each request, to keep the '
                    + 'service running and safe.'
            },
            {
                title: 'What we use it for',
                body: 'To provide the service, to keep it secure and to answer '
                    + 'you when you write to us. We do not sell personal data '
                    + 'and we do not hand it over for advertising.'
            },
            {
                title: 'Cookies',
                body: 'When you sign in, one cookie keeps your session open. '
                    + 'The service does not work without it. This site sets no '
                    + 'advertising cookies. '
                    + 'The language you pick is kept in a cookie too.'
            },
            {
                title: 'Who else sees it',
                body: 'The companies that host the service and deliver its '
                    + 'emails process data on our behalf and only to do that '
                    + 'work. We also hand data over when the law requires us '
                    + 'to.'
            },
            {
                title: 'How long we keep it',
                body: 'Account data stays while the account exists. After you '
                    + 'ask us to delete it, we remove it, except for what the '
                    + 'law requires us to keep.'
            },
            {
                title: 'Your rights',
                body: 'You can ask to see, correct, export or delete your '
                    + 'data, and to withdraw a consent you gave. Laws such as '
                    + 'the LGPD (Brazil) and the GDPR (European Union) '
                    + 'guarantee this. Write to '
                    + 'contact@{{DOMAIN}} and we will '
                    + 'answer.'
            },
            {
                title: 'Changes',
                body: 'When this policy changes, this page changes with it, '
                    + 'and so does the date at the top.'
            }
        ]
    },
    terms: {
        title: 'Terms of Use',
        lead: 'The rules for using {{PROJECT_NAME}}. By using the '
            + 'service, you agree to them.',
        sections: [
            {
                title: 'Using it',
                body: 'Use the service within the law. Do not try to break it, '
                    + 'overload it or reach data that is not yours, and do not '
                    + 'use it to harm other people.'
            },
            {
                title: 'Your account',
                body: 'If you create an account, keep your password to '
                    + 'yourself: what is done with your account is your '
                    + 'responsibility. Tell us if you think someone else got '
                    + 'in.'
            },
            {
                title: 'What is yours',
                body: 'What you add stays yours. You give us only the '
                    + 'permission needed to store it and show it back to you, '
                    + 'so that the service can work.'
            },
            {
                title: 'What is ours',
                body: 'The name {{PROJECT_NAME}}, the software and '
                    + 'its design belong to us. Using the service does not '
                    + 'give you the right to copy or resell them.'
            },
            {
                title: 'Payments',
                body: 'If something is paid, the price and the conditions are '
                    + 'shown before you pay.'
            },
            {
                title: 'No guarantees',
                body: 'We work to keep the service available and correct, but '
                    + 'it is provided as it is, with no promise that it will '
                    + 'never fail, as far as the law allows.'
            },
            {
                title: 'Ending',
                body: 'You can stop using the service whenever you want. We '
                    + 'may suspend whoever breaks these terms.'
            },
            {
                title: 'Changes and contact',
                body: 'When these terms change, this page and the date at the '
                    + 'top change with them. Questions: '
                    + 'contact@{{DOMAIN}}.'
            }
        ]
    },
    notFound: {
        title: 'Page not found',
        body: 'The content you\'re looking for isn\'t here.',
        cta: 'Back to home'
    }
};
