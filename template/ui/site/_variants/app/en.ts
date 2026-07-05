import { TranslationShape } from './pt-BR.js';

const en: TranslationShape = {
    meta: {
        siteTitle: '{{PROJECT_NAME}} — for iOS and Android',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'Features',
        howItWorks: 'How it works',
        pricing: 'Pricing',
        download: 'Download',
        languageToggle: 'PT'
    },
    hero: {
        eyebrow: 'Now on iOS and Android',
        title1: '{{PROJECT_NAME}},',
        title2: 'in your pocket.',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaIos: 'Download on the App Store',
        ctaAndroid: 'Get it on Google Play',
        noSub: 'Free to start. No account needed.'
    },
    notIs: {
        title: 'What it is not',
        items: [
            'No ads',
            'No trackers',
            'No forced sign-up',
            'No hidden subscription'
        ],
        isTitle: 'Just the app you wanted.',
        isBody: 'Fast, to the point, and built for daily use. Open it '
            + 'and start; setup can wait until you want it.'
    },
    flow: {
        eyebrow: 'How it works',
        title: 'Three steps, done',
        sub: 'No long tutorial. You get it in seconds.',
        steps: [
            {
                title: 'Download',
                body: 'Install from the App Store or Google Play. Takes '
                    + 'under a minute.'
            },
            {
                title: 'Open and use',
                body: 'No sign-up screen in the way. Start on the very '
                    + 'first screen.'
            },
            {
                title: 'Take it with you',
                body: 'Works when you need it, wherever you are, at your '
                    + 'own pace.'
            }
        ]
    },
    features: {
        eyebrow: 'Features',
        title: 'Built for every day',
        sub: 'The essentials, done well. No bloat, no fuss.',
        items: [
            {
                title: 'Genuinely fast',
                body: 'Opens instantly and responds to every tap. No '
                    + 'loading spinners.'
            },
            {
                title: 'Works offline',
                body: 'Your data lives on the device. Use it on the '
                    + 'subway, on a plane, with no signal.'
            },
            {
                title: 'Your data is yours',
                body: 'No trackers, no data selling. What is yours stays '
                    + 'yours.'
            },
            {
                title: 'Easy to learn',
                body: 'A clean, direct interface. You find everything '
                    + 'without a manual.'
            },
            {
                title: 'Backup anytime',
                body: 'Export and restore in one tap. Switch phones '
                    + 'without losing a thing.'
            },
            {
                title: 'Light and dark',
                body: 'Follows the system theme or pin your favorite. '
                    + 'Comfortable any time of day.'
            }
        ]
    },
    pricing: {
        eyebrow: 'Pricing',
        title: 'One price, everything included',
        sub: 'No catch, no hidden premium tier.',
        price: 'Free',
        priceNote: 'Download and start right now.',
        included: [
            'Every feature, no locks',
            'Works offline',
            'Backup and restore',
            'Updates included'
        ],
        cta: 'Download now',
        fine: 'No credit card. No sign-up.'
    },
    cta: {
        title: 'Ready to start?',
        body: 'Download {{PROJECT_NAME}} and see for yourself in under '
            + 'a minute.'
    },
    footer: {
        tagline: '{{PROJECT_DESCRIPTION}}',
        product: 'Product',
        support: 'Support',
        contact: 'Get in touch',
        rights: 'All rights reserved.',
        terms: 'Terms of Use',
        privacy: 'Privacy'
    },
    notFound: {
        title: 'Page not found',
        body: 'The content you are looking for is not here.',
        cta: 'Back to home'
    }
};

export default en;
