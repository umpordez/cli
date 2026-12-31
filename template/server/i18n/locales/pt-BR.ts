export default {
    errors: {
        internal: 'Erro interno do servidor',
        unauthorized: 'Faça login para continuar',
        forbidden: 'Acesso negado',
        originNotAllowed:
            'Requisições desta origem não são permitidas',
        notFound: 'Recurso não encontrado',
        adminRequired: 'Acesso restrito a administradores',
        accountIdRequired: 'Informe a conta',
        accountForbidden: 'Acesso negado a esta conta',

        fieldInvalid: 'Valor inválido: {{field}}',
        nameRequired: 'Nome é obrigatório',
        nameTooLong: 'O nome é longo demais',
        idInvalid: 'Id inválido',
        emailRequired: 'Email é obrigatório',
        emailInvalid: 'Email inválido',
        emailInUse: 'Este email já está em uso',
        nameOrEmailRequired: 'Informe nome ou email para atualizar',
        credentialsRequired: 'Email e senha são obrigatórios',
        credentialsInvalid: 'Email ou senha incorretos',
        passwordRequired: 'Senha é obrigatória',
        passwordTooShort: 'A senha deve ter no mínimo 8 caracteres',
        passwordTooLong:
            'A senha deve ter no máximo 72 caracteres',
        passwordIncorrect: 'Senha atual incorreta',
        passwordsRequired: 'Senha atual e nova senha são obrigatórias',

        resetTokenInvalid: 'Token inválido ou expirado',
        refreshTokenInvalid: 'Sessão inválida. Entre novamente',
        refreshTokenExpired: 'Sessão expirada. Entre novamente',
        //: if apple
        appleNotConfigured: 'APPLE_BUNDLE_ID não configurado no servidor',
        appleTokenInvalid: 'Token Apple inválido',
        appleEmailMissing:
            'A Apple não informou seu email. Permita o email no '
            + 'consentimento.',
        //: end
        //: if google
        googleNotConfigured: 'Login com Google não configurado no servidor',
        googleFailed: 'Falha na autenticação com Google',
        //: end

        userNotFound: 'Usuário não encontrado',
        userSelfDelete: 'Você não pode excluir seu próprio usuário',
        accountNotFound: 'Conta não encontrada',
        accountDeleteOwnerOnly: 'Apenas proprietários podem excluir contas',
        memberNotFound: 'Membro não encontrado nesta conta',
        memberExists: 'Este usuário já faz parte desta conta',
        memberIsOwner: 'Não é possível remover o proprietário da conta',
        memberOwnerOnly:
            'Somente proprietários podem definir ou alterar proprietários',
        memberLastOwner: 'Uma conta precisa de pelo menos um dono',

        fileMissing: 'Nenhum arquivo enviado',
        fileNotFound: 'Arquivo não encontrado',
        fileTypeNotAllowed: 'Tipo de arquivo não permitido',
        fileKeyRequired: 'Chave do arquivo é obrigatória',
        filesNotConfigured:
            'O armazenamento de arquivos não está configurado no servidor',
        //: if sync
        contentPathInvalid: 'Caminho de conteúdo inválido',
        contentNotFound: 'Conteúdo não encontrado',
        backupFailed: 'Falha ao consolidar backup',
        backupTooLarge: 'O backup é grande demais',
        //: end
        //: if iap
        purchaseNotVerified: 'Não foi possível validar a compra',
        purchaseInactive: 'Compra inativa ou expirada',
        simulationDisabled: 'Simulação não disponível em produção',
        //: end

        tooManyRequests:
            'Muitas tentativas. Aguarde um instante e tente de novo',
        payloadTooLarge: 'Dados demais em uma única requisição',
        fileTooLarge: 'O arquivo é grande demais',
        bodyInvalid: 'O corpo da requisição não é um JSON válido',
        databaseDown:
            'Serviço indisponível. Tente de novo em instantes'
    },
    messages: {
        emailVerified: 'Email confirmado',
        resetLinkSent:
            'Se o email existir, você receberá um link de recuperação',
        passwordChanged: 'Senha alterada com sucesso'
    },
    emails: {
        hello: 'Olá, {{name}}!',
        footer: 'Este email foi enviado automaticamente. Por favor, não '
            + 'responda.',
        accountWelcome: {
            subject: 'Bem-vindo!',
            body: 'Sua conta foi criada com sucesso. Estamos felizes em '
                + 'ter você conosco.',
            button: 'Acessar plataforma'
        },
        forgetPassword: {
            subject: 'Recupere sua senha',
            body: 'Você solicitou a recuperação de senha. Clique no botão '
                + 'abaixo para definir uma nova senha:',
            button: 'Redefinir senha',
            expires: 'Este link expira em 1 hora. Se você não solicitou '
                + 'esta recuperação, ignore este email.'
        },
        verifyEmail: {
            subject: 'Confirme seu email',
            body: 'Confirme que este email é seu:',
            button: 'Confirmar email',
            expires: 'Este link expira em 2 dias. Se não foi você, '
                + 'ignore este email.'
        },
        memberInvite: {
            subject: 'Você foi convidado',
            body: '{{inviter}} adicionou você a {{account}}. Escolha uma '
                + 'senha para entrar:',
            button: 'Escolher uma senha',
            expires: 'Este link expira em 7 dias.'
        }
    }
};
