export default {
    meta: {
        siteTitle: '{{PROJECT_NAME}}',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'Funcionalidades',
        howItWorks: 'Como Funciona',
        contact: 'Contato',
        login: 'Entrar',
        ctaPrimary: 'Começar Agora',
        skip: 'Ir para o conteúdo',
        main: 'Principal',
        menu: 'Menu',
        language: 'Idioma'
    },
    hero: {
        badge: 'Plataforma completa para sua empresa',
        titleEyebrow: '{{PROJECT_NAME}}',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaPrimary: 'Começar Agora',
        ctaSecondary: 'Saiba Mais',
        trust: {
            secure: 'Seguro',
            cloud: '100% na Nuvem',
            fast: 'Rápido'
        }
    },
    features: {
        eyebrow: 'Funcionalidades',
        title: 'Tudo que você precisa em uma plataforma',
        sub: 'Ferramentas poderosas para gerenciar sua operação com '
            + 'eficiência e segurança.',
        items: [
            {
                title: 'Multi-Tenant',
                body: 'Gerencie múltiplas contas e organizações com '
                    + 'controle de acesso por papel e permissões '
                    + 'granulares.'
            },
            {
                title: 'Seguro',
                body: 'Autenticação robusta com cookies httpOnly, '
                    + 'uploads seguros via S3 e validação em todas '
                    + 'as camadas.'
            },
            {
                title: 'Moderno',
                body: 'Interface responsiva com tema claro/escuro, '
                    + 'componentes acessíveis e experiência fluida em '
                    + 'qualquer dispositivo.'
            },
            {
                title: 'Upload de Arquivos',
                body: 'Envie e gerencie arquivos com armazenamento '
                    + 'seguro na nuvem via AWS S3 e URLs assinadas.'
            },
            {
                title: 'Emails Automáticos',
                body: 'Notificações por email com templates bonitos '
                    + 'para boas-vindas, recuperação de senha e '
                    + 'alertas.'
            },
            {
                title: 'Relatórios',
                body: 'Dashboards com gráficos e métricas em tempo '
                    + 'real para acompanhar o desempenho da sua '
                    + 'operação.'
            }
        ]
    },
    howItWorks: {
        eyebrow: 'Como Funciona',
        title: 'Comece em poucos minutos',
        sub: 'Um processo simples para você começar a usar hoje '
            + 'mesmo.',
        steps: [
            {
                title: 'Crie sua conta',
                body: 'Cadastre-se gratuitamente em menos de um '
                    + 'minuto. Sem cartão de crédito.'
            },
            {
                title: 'Configure sua organização',
                body: 'Adicione sua equipe, defina papéis e configure '
                    + 'as permissões de acesso.'
            },
            {
                title: 'Comece a usar',
                body: 'Sua plataforma está pronta. Gerencie tudo de '
                    + 'um único lugar.'
            }
        ]
    },
    trust: {
        ssl: { title: 'SSL/TLS', sub: 'Criptografado' },
        lgpd: { title: 'LGPD', sub: 'Compliant' },
        cloud: { title: 'Cloud', sub: 'AWS' },
        backup: { title: 'Backup', sub: 'Diário' }
    },
    cta: {
        title: 'Pronto para começar?',
        body: 'Crie sua conta gratuitamente e descubra como o '
            + '{{PROJECT_NAME}} pode transformar sua operação.',
        primary: 'Criar Conta Grátis',
        secondary: 'Falar com a Equipe'
    },
    footer: {
        product: 'Produto',
        support: 'Suporte',
        contact: 'Contato',
        rights: 'Todos os direitos reservados.',
        terms: 'Termos de Uso',
        privacy: 'Privacidade'
    },
    // Starter text, not legal advice: review `privacy` and
    // `terms` before publishing (see views/pages/legal.ejs).
    legal: {
        updated: 'Última atualização:',
        more: 'Páginas legais'
    },
    privacy: {
        title: 'Política de Privacidade',
        lead: 'O que o {{PROJECT_NAME}} sabe sobre você, por quê, '
            + 'e como ver, corrigir ou apagar.',
        sections: [
            {
                title: 'Quem responde',
                body: '{{PROJECT_NAME}} é o serviço publicado em '
                    + '{{DOMAIN}}. Esta política vale '
                    + 'para este site e para o serviço. Para falar sobre os '
                    + 'seus dados, escreva para '
                    + 'contato@{{DOMAIN}}.'
            },
            {
                title: 'O que coletamos',
                body: 'Se você criar uma conta, guardamos o nome e o e-mail '
                    + 'que você informar e um hash da sua senha, nunca a senha '
                    + 'em si. Guardamos também o que você adicionar ao usar o '
                    + 'serviço. Como todo servidor, o nosso registra o '
                    + 'endereço IP, a data e o endereço de cada requisição, '
                    + 'para manter o serviço no ar e seguro.'
            },
            {
                title: 'Para que usamos',
                body: 'Para oferecer o serviço, mantê-lo seguro e responder '
                    + 'quando você escrever. Não vendemos dados pessoais nem '
                    + 'os entregamos para publicidade.'
            },
            {
                title: 'Cookies',
                body: 'Quando você entra, um cookie mantém a sua sessão '
                    + 'aberta. O serviço não funciona sem ele. Este site não '
                    + 'usa cookies de publicidade.'
            },
            {
                title: 'Quem mais vê',
                body: 'As empresas que hospedam o serviço e entregam os '
                    + 'e-mails tratam dados em nosso nome e só para fazer esse '
                    + 'trabalho. Também entregamos dados quando a lei exige.'
            },
            {
                title: 'Por quanto tempo',
                body: 'Os dados da conta ficam enquanto a conta existir. '
                    + 'Depois que você pede a exclusão, nós os removemos, '
                    + 'exceto o que a lei manda guardar.'
            },
            {
                title: 'Seus direitos',
                body: 'Você pode pedir para ver, corrigir, exportar ou apagar '
                    + 'os seus dados, e retirar um consentimento que deu. Leis '
                    + 'como a LGPD (Brasil) e o GDPR (União Europeia) garantem '
                    + 'isso. Escreva para '
                    + 'contato@{{DOMAIN}} e nós '
                    + 'respondemos.'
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
            + 'serviço, você concorda com elas.',
        sections: [
            {
                title: 'Como usar',
                body: 'Use o serviço dentro da lei. Não tente quebrar, '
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
                    + 'volta para você, para que o serviço funcione.'
            },
            {
                title: 'O que é nosso',
                body: 'O nome {{PROJECT_NAME}}, o software e o '
                    + 'design são nossos. Usar o serviço não dá o direito de '
                    + 'copiar ou revender.'
            },
            {
                title: 'Pagamentos',
                body: 'Se algo for pago, o preço e as condições aparecem antes '
                    + 'de você pagar.'
            },
            {
                title: 'Sem garantias',
                body: 'Trabalhamos para manter o serviço disponível e correto, '
                    + 'mas ele é oferecido como está, sem promessa de que '
                    + 'nunca vai falhar, até onde a lei permite.'
            },
            {
                title: 'Encerramento',
                body: 'Você pode parar de usar o serviço quando quiser. '
                    + 'Podemos suspender quem descumprir estes termos.'
            },
            {
                title: 'Mudanças e contato',
                body: 'Quando estes termos mudarem, esta página e a data no '
                    + 'topo mudam junto. Dúvidas: '
                    + 'contato@{{DOMAIN}}.'
            }
        ]
    },
    notFound: {
        title: 'Página não encontrada',
        body: 'O conteúdo que você procura não está aqui.',
        cta: 'Voltar para o início'
    }
};
