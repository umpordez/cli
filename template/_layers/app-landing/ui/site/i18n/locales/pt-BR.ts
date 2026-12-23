export default {
    meta: {
        siteTitle: '{{PROJECT_NAME}} para iPhone e Android',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'O que faz',
        howItWorks: 'Como funciona',
        pricing: 'Preço',
        download: 'Baixar',
        skip: 'Ir para o conteúdo',
        main: 'Principal',
        menu: 'Menu',
        language: 'Idioma',
        theme: 'Tema',
        themes: {
            light: 'Claro',
            dark: 'Escuro',
            system: 'Sistema'
        }
    },
    hero: {
        eyebrow: 'No iPhone e no Android',
        title1: '{{PROJECT_NAME}}',
        title2: 'TODO: para que serve, em cinco palavras',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaIos: 'Baixar na App Store',
        ctaAndroid: 'Disponível no Google Play',
        noSub: 'TODO: o preço e se precisa de conta, tipo "Grátis. Sem conta."',
        eyebrowSoon: 'Em breve no iPhone e no Android',
        notYet: 'Ainda não está nas lojas. Os botões para baixar aparecem aqui'
            + ' quando estiver.'
    },
    flow: {
        eyebrow: 'Como funciona',
        title: 'TODO: de instalar ao primeiro resultado',
        sub: 'TODO: quanto tempo isso leva, de verdade.',
        steps: [
            {
                title: 'Baixe',
                body: 'Na App Store ou no Google Play.'
            },
            {
                title: 'TODO: a primeira coisa a fazer',
                body: 'TODO: o que a pessoa toca ou preenche quando o app '
                    + 'abre.'
            },
            {
                title: 'TODO: o primeiro resultado',
                body: 'TODO: o que ela vê quando funciona. Esta é a parte que '
                    + 'vale descrever bem.'
            }
        ]
    },
    features: {
        eyebrow: 'O que faz',
        title: 'TODO: o que a pessoa resolve com o {{PROJECT_NAME}}',
        sub: 'TODO: uma frase sobre para quem é e em que hora ela abre o app.',
        items: [
            {
                title: 'TODO: a coisa principal',
                body: 'TODO: o que a pessoa faz e o que acontece depois. Um '
                    + 'número ou um detalhe que só você sabe diz mais do que'
                    + ' "rápido" ou "simples".'
            },
            {
                title: 'TODO: a segunda coisa',
                body: 'TODO: se funciona sem sinal, guarda tudo no celular ou '
                    + 'não pede conta, diga aqui, só se for verdade.'
            },
            {
                title: 'TODO: a terceira coisa',
                body: 'TODO: dois itens bons valem mais que seis que servem '
                    + 'para qualquer app: apague este se não tiver o que '
                    + 'dizer.'
            }
        ]
    },
    pricing: {
        eyebrow: 'Preço',
        title: 'Quanto custa',
        sub: 'TODO: uma frase, sem letra miúda escondida atrás.',
        price: 'TODO: Grátis, ou o preço',
        priceNote: 'TODO: por mês, uma vez só, ou o que o plano pago '
            + 'acrescenta.',
        included: [
            'TODO: o que vem junto, uma linha cada',
            'TODO: só o que é verdade hoje'
        ],
        cta: 'Baixar',
        fine: 'TODO: cartão, período de teste e como cancelar, se algo for '
            + 'pago.'
    },
    cta: {
        title: 'Baixe o {{PROJECT_NAME}}',
        body: 'TODO: uma última linha para quem leu até aqui: para quem é e o '
            + 'que a pessoa vai estar fazendo um minuto depois de instalar.'
    },
    footer: {
        tagline: '{{PROJECT_DESCRIPTION}}',
        product: 'Produto',
        support: 'Suporte',
        contact: 'Fale com a gente',
        terms: 'Termos de Uso',
        privacy: 'Privacidade'
    },
    legal: {
        updated: 'Última atualização:',
        more: 'Páginas legais'
    },
    privacy: {
        title: 'Política de Privacidade',
        lead: 'O que o app {{PROJECT_NAME}} sabe sobre você, onde '
            + 'isso fica guardado e como apagar.',
        sections: [
            {
                title: 'Quem responde',
                body: '{{PROJECT_NAME}} é um aplicativo para '
                    + 'celular; este é o site dele, em '
                    + '{{DOMAIN}}. Esta política vale '
                    + 'para os dois. Para falar sobre os seus dados, escreva '
                    + 'para contact@{{DOMAIN}}.'
            },
            {
                title: 'O que fica no seu aparelho',
                body: 'O que você cria no app fica guardado no seu aparelho. '
                    + 'Só sai dele quando você usa um recurso que precisa '
                    + 'disso, como entrar em uma conta, sincronizar ou fazer '
                    + 'um backup.'
            },
            {
                title: 'Se você criar uma conta',
                body: 'Quando o app oferece uma conta e você cria uma, '
                    + 'guardamos nos nossos servidores o nome e o e-mail que '
                    + 'você informar e um hash da sua senha, nunca a senha em '
                    + 'si, junto com os dados que o app sincroniza nessa '
                    + 'conta.'
            },
            {
                title: 'Compras',
                body: 'Quando o app oferece uma compra, quem processa é a '
                    + 'Apple ou o Google. Nunca vemos o seu cartão: só '
                    + 'recebemos a confirmação de que a compra aconteceu.'
            },
            {
                title: 'Permissões',
                body: 'O app pede uma permissão do seu aparelho, como a de '
                    + 'notificações, só quando um recurso precisa dela. Você '
                    + 'pode retirar a qualquer momento nos ajustes do sistema.'
            },
            {
                title: 'O que não fazemos',
                body: 'Não vendemos dados pessoais nem os entregamos para '
                    + 'publicidade. Este site não usa cookies de publicidade. '
                    + 'O idioma que você escolhe fica em um cookie.'
            },
            {
                title: 'Como apagar os seus dados',
                body: 'Remover o app apaga o que está guardado no seu '
                    + 'aparelho. Para apagar uma conta e os dados guardados '
                    + 'nos nossos servidores, escreva para '
                    + 'contact@{{DOMAIN}}. Você também '
                    + 'pode pedir para ver, corrigir ou exportar os seus '
                    + 'dados: leis como a LGPD (Brasil) e o GDPR (União '
                    + 'Europeia) garantem isso.'
            },
            {
                title: 'Mudanças',
                body: 'Quando esta política mudar, esta página muda junto, e a '
                    + 'data no topo também.'
            }
        ]
    },
    terms: {
        title: 'Termos de Uso',
        lead: 'As regras para usar o {{PROJECT_NAME}}. Ao usar o '
            + 'app, você concorda com elas.',
        sections: [
            {
                title: 'Como usar',
                body: 'Use o app dentro da lei. Não tente quebrar, '
                    + 'sobrecarregar ou acessar dados que não são seus, e não '
                    + 'use para prejudicar outras pessoas.'
            },
            {
                title: 'Sua conta',
                body: 'Se você criar uma conta, guarde a senha só com você: o '
                    + 'que for feito com a sua conta é responsabilidade sua. '
                    + 'Avise se achar que outra pessoa entrou.'
            },
            {
                title: 'O que é seu',
                body: 'O que você adiciona continua sendo seu. Você nos dá '
                    + 'apenas a permissão necessária para guardar e mostrar de '
                    + 'volta para você, para que o app funcione.'
            },
            {
                title: 'O que é nosso',
                body: 'O nome {{PROJECT_NAME}}, o software e o '
                    + 'design são nossos. Usar o app não dá o direito de '
                    + 'copiar ou revender.'
            },
            {
                title: 'Pagamentos',
                body: 'Se algo for pago, o preço e as condições aparecem antes '
                    + 'de você pagar.'
            },
            {
                title: 'Sem garantias',
                body: 'Trabalhamos para manter o app disponível e correto, mas '
                    + 'ele é oferecido como está, sem promessa de que nunca '
                    + 'vai falhar, até onde a lei permite.'
            },
            {
                title: 'Encerramento',
                body: 'Você pode parar de usar o app quando quiser. Podemos '
                    + 'suspender quem descumprir estes termos.'
            },
            {
                title: 'Mudanças e contato',
                body: 'Quando estes termos mudarem, esta página e a data no '
                    + 'topo mudam junto. Dúvidas: '
                    + 'contact@{{DOMAIN}}.'
            }
        ]
    },
    notFound: {
        title: 'Página não encontrada',
        body: 'O conteúdo que você procura não está aqui.',
        cta: 'Voltar para o início'
    }
};
