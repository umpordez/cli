export default {
    common: {
        continue: 'continuar',
        back: 'voltar',
        skip: 'pular',
        ok: 'ok',
        cancel: 'cancelar',
        close: 'fechar',
        confirm: 'confirmar',
        undo: 'desfazer',
        loading: 'carregando',
        save: 'salvar',
        done: 'pronto',
        retry: 'tentar de novo',
        signIn: 'entrar',
        signOut: 'sair',
        signOutConfirmTitle: 'sair da conta',
        signOutConfirmBody:
            'você continua usando o app, mas perde sincronização.',
        upgrade: 'fazer upgrade'
    },
    onboarding: {
        welcome: {
            wordmark: '{{PROJECT_NAME_UPPER}}',
            title: '{{PROJECT_NAME}}',
            subtitle: '{{PROJECT_DESCRIPTION}}',
            cta: 'começar',
            hint: 'não precisa de conta'
        },
        question: {
            title: 'por onde você quer começar?',
            sub: 'sua resposta já prepara a primeira coisa.'
        },
        starts: {
            work: {
                label: 'trabalho',
                sub: 'um projeto ou uma tarefa',
                first: 'anotar o próximo passo do meu projeto'
            },
            learn: {
                label: 'estudo',
                sub: 'um assunto ou um curso',
                first: 'ler por 15 minutos'
            },
            life: {
                label: 'dia a dia',
                sub: 'casa, saúde, planos',
                first: 'sair para caminhar'
            },
            other: {
                label: 'outra coisa',
                sub: 'começar do zero',
                first: ''
            }
        },
        firstAction: {
            title: 'seu primeiro item',
            body: 'use este ou escreva o seu. ele vai estar na tela inicial.',
            cta: 'salvar e começar'
        }
    },
    auth: {
        landing: {
            wordmark: '{{PROJECT_NAME_UPPER}}',
            title: 'bem-vindo.',
            subtitle: 'entre ou crie sua conta para começar.',
            createWithEmail: 'criar conta com e-mail',
            loginWithEmail: 'login com e-mail',
            //: if apple
            apple: 'continuar com apple',
            appleFailed: 'erro ao entrar com apple.',
            //: end
            //: if google
            google: 'continuar com google',
            googleFailed: 'erro ao iniciar login com google.',
            //: end
            //: if social
            divider: 'ou',
            tokenMissing: 'não foi possível obter o token.',
            success: 'bem-vindo!',
            signInFailed: 'falha no login',
            //: end
            terms: 'ao continuar, você aceita nossos termos e privacidade.'
        },
        login: {
            eyebrow: 'JÁ TEM CONTA',
            title: 'entrar',
            sub: 'continue de onde parou.',
            emailLabel: 'e-mail',
            emailPlaceholder: 'seu@email.com',
            passwordLabel: 'senha',
            passwordPlaceholder: '••••••••',
            forgot: 'esqueci minha senha',
            cta: 'entrar',
            success: 'bem-vindo de volta!',
            failedTitle: 'falha no login',
            allFieldsRequired: 'preencha todos os campos.'
        },
        signup: {
            eyebrow: 'NOVA CONTA',
            title: 'criar conta',
            sub: 'comece em segundos.',
            nameLabel: 'nome',
            namePlaceholder: 'seu nome',
            emailLabel: 'e-mail',
            emailPlaceholder: 'seu@email.com',
            passwordLabel: 'senha',
            passwordPlaceholder: 'mínimo {{count}} caracteres',
            cta: 'criar conta',
            success: 'conta criada!',
            failedTitle: 'falha no cadastro',
            allFieldsRequired: 'preencha todos os campos.',
            passwordTooShort:
                'a senha precisa ter pelo menos {{count}} caracteres.'
        },
        forgot: {
            eyebrow: 'RECUPERAÇÃO',
            title: 'esqueci\nminha senha',
            sub: 'vamos te enviar um link para redefinir.',
            emailLabel: 'e-mail',
            emailPlaceholder: 'seu@email.com',
            cta: 'enviar link',
            ctaSent: 'enviado',
            successTitle: 'e-mail enviado',
            successBody: 'verifique sua caixa de entrada.',
            errorTitle: 'erro',
            emptyEmail: 'informe seu e-mail.'
        }
    },
    home: {
        greetingSigned: 'olá, {{name}}.',
        greetingAnonymous: 'olá.',
        delete: 'excluir',
        deleted: 'item excluído',
        emptyTitle: 'nada por aqui ainda',
        empty: 'adicione o primeiro, leva alguns segundos.',
        add: 'adicionar o primeiro'
    },
    explore: {
        title: 'conteúdo',
        sub: 'tudo aqui é livre para qualquer pessoa.',
        cards: [
            {
                title: 'recurso de exemplo 1',
                body: 'livre para todos. edite src/pages/main/Explore.tsx.'
            },
            {
                title: 'recurso de exemplo 2',
                //: if iap
                body: 'misture conteúdo livre e premium. envolva os '
                    + 'premium em <PremiumGate />.'
                //: end
                //: if !iap
                body: 'mais um cartão, com título e texto.'
                //: end
            },
            {
                title: 'recurso de exemplo 3',
                //: if iap
                body: 'auth é alcançado pelo perfil ou por qualquer '
                    + 'gate de premium.'
                //: end
                //: if !iap
                body: 'entrar é opcional, e começa no perfil.'
                //: end
            }
        ]
    },
    action: {
        title: 'novo item',
        body: 'ele vai para o topo da tela inicial.',
        placeholder: 'o que você quer fazer?',
        cta: 'salvar'
    },
    library: {
        title: 'sua coleção',
        //: if iap
        sub: 'itens livres + alguns recursos premium.',
        sectionPremium: 'PREMIUM',
        premiumCard: {
            title: 'backup ativo',
            body: 'seus dados são salvos na nuvem quando o app abre, no '
                + 'máximo uma vez por hora.'
        },
        gateHeadline: 'sincronização entre dispositivos',
        gateDescriptionAnonymous:
            'entre e faça upgrade para sincronizar.',
        gateDescriptionSigned:
            'faça upgrade para sincronizar seus dados.',
        anonymousNote:
            'você ainda pode usar o app sem entrar. recursos com '
            + 'cadeado ficam disponíveis após upgrade.',
        freeAccountNote:
            'conta gratuita ativa. toque em "fazer upgrade" para '
            + 'desbloquear recursos premium.',
        //: end
        //: if !iap
        sub: 'tudo o que você guarda, em um lugar.',
        //: end
        sectionFree: 'LIVRE',
        freeCard: {
            title: 'item de exemplo (livre)',
            body: 'funcionalidades base, sempre disponíveis sem login.'
        }
    },
    skins: {
        brand: '{{PROJECT_NAME}}',
        violet: 'violeta',
        mint: 'menta',
        sunset: 'pôr do sol',
        rose: 'rosa'
    },
    theme: {
        skin: 'cor',
        light: 'claro',
        dark: 'escuro',
        system: 'sistema'
    },
    profile: {
        title: 'perfil',
        signInCard: {
            title: 'crie sua conta',
            //: if iap
            body: 'sincronize entre dispositivos, recupere seus dados '
                + 'em qualquer lugar e desbloqueie recursos premium.',
            //: end
            //: if !iap
            body: 'sincronize entre aparelhos e recupere seus dados '
                + 'em qualquer lugar.',
            //: end
            cta: 'entrar / criar conta'
        },
        nameLabel: 'nome',
        emailLabel: 'e-mail',
        //: if iap
        planLabel: 'plano',
        planFree: 'gratuito',
        planPremium: 'premium',
        //: end
        appearance: 'aparência',
        languageLabel: 'idioma',
        rateApp: 'avaliar o app',
        languagePicker: {
            title: 'idioma',
            subtitle: 'escolha o idioma do app.'
        },
        signOut: 'sair'
    },
    //: if iap
    premiumGate: {
        defaultHeadline: 'recurso premium',
        defaultDescription: 'faça upgrade para desbloquear este recurso.',
        cta: 'fazer upgrade'
    },
    //: end
    tabs: {
        home: 'início',
        explore: 'explorar',
        library: 'biblioteca',
        profile: 'perfil'
    },
    errors: {
        network: 'erro de conexão. verifique sua internet.',
        generic: 'algo deu errado. tente novamente.',
        //: if iap
        iapUnavailable: 'compras indisponíveis neste build.',
        iapConnection:
            'não foi possível conectar à loja. verifique sua conta.',
        iapOwned:
            'você já tem uma assinatura ativa. toque em "restaurar compra".',
        iapTimeout: 'a loja demorou demais. feche e tente novamente.',
        iapFailed: 'a compra não foi concluída.',
        //: end
        signIn: 'não foi possível entrar. tente novamente.'
    }
};
