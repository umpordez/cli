// Source-of-truth shape for the app-marketing landing — EN satisfies
// the same TranslationShape. This is the app-store flavor (download +
// pricing), swapped in for mobile presets. Edit the copy freely; the
// shape is what TypeScript enforces across locales.

export type TranslationShape = {
    meta: {
        siteTitle: string;
        siteDescription: string;
    };
    nav: {
        features: string;
        howItWorks: string;
        pricing: string;
        download: string;
        languageToggle: string;
    };
    hero: {
        eyebrow: string;
        title1: string;
        title2: string;
        subtitle: string;
        ctaIos: string;
        ctaAndroid: string;
        noSub: string;
    };
    notIs: {
        title: string;
        items: string[];
        isTitle: string;
        isBody: string;
    };
    flow: {
        eyebrow: string;
        title: string;
        sub: string;
        steps: Array<{ title: string; body: string }>;
    };
    features: {
        eyebrow: string;
        title: string;
        sub: string;
        items: Array<{ title: string; body: string }>;
    };
    pricing: {
        eyebrow: string;
        title: string;
        sub: string;
        price: string;
        priceNote: string;
        included: string[];
        cta: string;
        fine: string;
    };
    cta: {
        title: string;
        body: string;
    };
    footer: {
        tagline: string;
        product: string;
        support: string;
        contact: string;
        rights: string;
        terms: string;
        privacy: string;
    };
    notFound: {
        title: string;
        body: string;
        cta: string;
    };
};

const ptBR: TranslationShape = {
    meta: {
        siteTitle: '{{PROJECT_NAME}} — para iOS e Android',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'Recursos',
        howItWorks: 'Como funciona',
        pricing: 'Preço',
        download: 'Baixar',
        languageToggle: 'EN'
    },
    hero: {
        eyebrow: 'Agora no iOS e Android',
        title1: 'O {{PROJECT_NAME}}',
        title2: 'no seu bolso.',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaIos: 'Baixar na App Store',
        ctaAndroid: 'Disponível no Google Play',
        noSub: 'Grátis para começar. Sem cadastro.'
    },
    notIs: {
        title: 'O que ele não é',
        items: [
            'Sem anúncios',
            'Sem rastreadores',
            'Sem cadastro obrigatório',
            'Sem assinatura escondida'
        ],
        isTitle: 'É só o app que você queria.',
        isBody: 'Rápido, direto ao ponto e feito para usar todo dia. '
            + 'Abra e comece; a configuração fica para depois, se você '
            + 'quiser.'
    },
    flow: {
        eyebrow: 'Como funciona',
        title: 'Três passos e pronto',
        sub: 'Nada de tutorial longo. Você entende em segundos.',
        steps: [
            {
                title: 'Baixe',
                body: 'Instale pela App Store ou Google Play. Leva '
                    + 'menos de um minuto.'
            },
            {
                title: 'Abra e use',
                body: 'Sem tela de cadastro no caminho. Comece a usar '
                    + 'na primeira tela.'
            },
            {
                title: 'Leve com você',
                body: 'Funciona quando você precisa, onde você estiver, '
                    + 'no seu ritmo.'
            }
        ]
    },
    features: {
        eyebrow: 'Recursos',
        title: 'Feito para o dia a dia',
        sub: 'O essencial, bem feito. Sem peso, sem enrolação.',
        items: [
            {
                title: 'Rápido de verdade',
                body: 'Abre na hora e responde a cada toque. Nada de '
                    + 'telas de carregamento.'
            },
            {
                title: 'Funciona offline',
                body: 'Seus dados ficam no aparelho. Use no metrô, no '
                    + 'avião, sem sinal.'
            },
            {
                title: 'Seus dados são seus',
                body: 'Sem rastreadores e sem venda de dados. O que é '
                    + 'seu, continua seu.'
            },
            {
                title: 'Simples de aprender',
                body: 'Interface limpa e direta. Você acha tudo sem '
                    + 'precisar de manual.'
            },
            {
                title: 'Backup quando quiser',
                body: 'Exporte e restaure com um toque. Troque de '
                    + 'aparelho sem perder nada.'
            },
            {
                title: 'Claro e escuro',
                body: 'Acompanha o tema do sistema ou fixe o seu '
                    + 'favorito. Confortável a qualquer hora.'
            }
        ]
    },
    pricing: {
        eyebrow: 'Preço',
        title: 'Um preço, tudo incluído',
        sub: 'Sem pegadinha, sem plano premium escondido.',
        price: 'Grátis',
        priceNote: 'Baixe e comece agora mesmo.',
        included: [
            'Todos os recursos, sem trava',
            'Funciona offline',
            'Backup e restauração',
            'Atualizações incluídas'
        ],
        cta: 'Baixar agora',
        fine: 'Sem cartão de crédito. Sem cadastro.'
    },
    cta: {
        title: 'Pronto para começar?',
        body: 'Baixe o {{PROJECT_NAME}} e veja em menos de um minuto.'
    },
    footer: {
        tagline: '{{PROJECT_DESCRIPTION}}',
        product: 'Produto',
        support: 'Suporte',
        contact: 'Fale com a gente',
        rights: 'Todos os direitos reservados.',
        terms: 'Termos de Uso',
        privacy: 'Privacidade'
    },
    notFound: {
        title: 'Página não encontrada',
        body: 'O conteúdo que você procura não está aqui.',
        cta: 'Voltar para o início'
    }
};

export default ptBR;
