export default {
    meta: {
        siteTitle: '{{PROJECT_NAME}}',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'Features',
        howItWorks: 'How It Works',
        contact: 'Contact',
        login: 'Sign In',
        ctaPrimary: 'Get Started',
        skip: 'Skip to content',
        main: 'Main',
        menu: 'Menu',
        language: 'Language'
    },
    hero: {
        badge: 'Complete platform for your business',
        titleEyebrow: '{{PROJECT_NAME}}',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaPrimary: 'Get Started',
        ctaSecondary: 'Learn More',
        trust: {
            secure: 'Secure',
            cloud: '100% Cloud',
            fast: 'Fast'
        }
    },
    features: {
        eyebrow: 'Features',
        title: 'Everything you need in one platform',
        sub: 'Powerful tools to manage your operation with '
            + 'efficiency and security.',
        items: [
            {
                title: 'Multi-Tenant',
                body: 'Manage multiple accounts and organizations '
                    + 'with role-based access and fine-grained '
                    + 'permissions.'
            },
            {
                title: 'Secure',
                body: 'Robust authentication with httpOnly cookies, '
                    + 'secure S3 uploads, and validation at every '
                    + 'layer.'
            },
            {
                title: 'Modern',
                body: 'Responsive UI with light/dark themes, '
                    + 'accessible components, and a smooth experience '
                    + 'on any device.'
            },
            {
                title: 'File Uploads',
                body: 'Send and manage files with secure cloud '
                    + 'storage via AWS S3 and signed URLs.'
            },
            {
                title: 'Automated Emails',
                body: 'Email notifications with polished templates '
                    + 'for welcome, password recovery, and alerts.'
            },
            {
                title: 'Reports',
                body: 'Dashboards with real-time charts and metrics '
                    + 'to track your operation\'s performance.'
            }
        ]
    },
    howItWorks: {
        eyebrow: 'How It Works',
        title: 'Get started in minutes',
        sub: 'A simple process so you can start using it today.',
        steps: [
            {
                title: 'Create your account',
                body: 'Sign up free in under a minute. No credit '
                    + 'card required.'
            },
            {
                title: 'Set up your organization',
                body: 'Add your team, define roles, and configure '
                    + 'access permissions.'
            },
            {
                title: 'Start using',
                body: 'Your platform is ready. Manage everything '
                    + 'from a single place.'
            }
        ]
    },
    trust: {
        ssl: { title: 'SSL/TLS', sub: 'Encrypted' },
        lgpd: { title: 'LGPD', sub: 'Compliant' },
        cloud: { title: 'Cloud', sub: 'AWS' },
        backup: { title: 'Backup', sub: 'Daily' }
    },
    cta: {
        title: 'Ready to get started?',
        body: 'Create your account for free and discover how '
            + '{{PROJECT_NAME}} can transform your operation.',
        primary: 'Create Free Account',
        secondary: 'Talk to the Team'
    },
    footer: {
        product: 'Product',
        support: 'Support',
        contact: 'Contact',
        rights: 'All rights reserved.',
        terms: 'Terms of Service',
        privacy: 'Privacy'
    },
    // Starter text, not legal advice: review `privacy` and
    // `terms` before publishing (see views/pages/legal.ejs).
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
                    + 'contato@{{DOMAIN}}.'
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
                    + 'advertising cookies.'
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
                    + 'contato@{{DOMAIN}} and we will '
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
                    + 'contato@{{DOMAIN}}.'
            }
        ]
    },
    notFound: {
        title: 'Page not found',
        body: 'The content you\'re looking for isn\'t here.',
        cta: 'Back to home'
    }
};
