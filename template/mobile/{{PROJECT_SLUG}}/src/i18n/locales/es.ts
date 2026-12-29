export default {
    common: {
        continue: 'continuar',
        back: 'volver',
        skip: 'omitir',
        ok: 'ok',
        cancel: 'cancelar',
        close: 'cerrar',
        confirm: 'confirmar',
        undo: 'deshacer',
        loading: 'cargando',
        save: 'guardar',
        done: 'listo',
        retry: 'reintentar',
        signIn: 'entrar',
        signOut: 'salir',
        signOutConfirmTitle: 'cerrar sesión',
        signOutConfirmBody:
            'puedes seguir usando la app, pero pierdes la sincronización.',
        upgrade: 'mejorar plan'
    },
    onboarding: {
        welcome: {
            wordmark: '{{PROJECT_NAME_UPPER}}',
            title: '{{PROJECT_NAME}}',
            subtitle: '{{PROJECT_DESCRIPTION}}',
            cta: 'empezar',
            hint: 'no necesitas una cuenta'
        },
        question: {
            title: '¿por dónde quieres empezar?',
            sub: 'tu respuesta ya prepara lo primero.'
        },
        starts: {
            work: {
                label: 'trabajo',
                sub: 'un proyecto o una tarea',
                first: 'anotar el próximo paso de mi proyecto'
            },
            learn: {
                label: 'estudio',
                sub: 'un tema o un curso',
                first: 'leer 15 minutos'
            },
            life: {
                label: 'día a día',
                sub: 'casa, salud, planes',
                first: 'salir a caminar'
            },
            other: {
                label: 'otra cosa',
                sub: 'empezar desde cero',
                first: ''
            }
        },
        firstAction: {
            title: 'tu primer elemento',
            body:
                'usa este o escribe el tuyo. te esperará en la pantalla de inicio.',
            cta: 'guardar y empezar'
        }
    },
    auth: {
        landing: {
            wordmark: '{{PROJECT_NAME_UPPER}}',
            title: 'hola.',
            subtitle: 'entra o crea tu cuenta para empezar.',
            apple: 'continuar con apple',
            google: 'continuar con google',
            createWithEmail: 'crear cuenta con correo',
            loginWithEmail: 'entrar con correo',
            terms: 'al continuar, aceptas nuestros términos y privacidad.',
            divider: 'o',
            errors: {
                tokenMissing: 'no se pudo obtener el token.',
                appleNoToken: 'apple no devolvió el token de identidad.',
                appleGeneric: 'error al entrar con apple.',
                googleStart: 'error al iniciar el acceso con google.'
            },
            success: '¡hola!',
            signInFailed: 'no se pudo entrar'
        },
        login: {
            eyebrow: 'YA TIENES CUENTA',
            title: 'entrar',
            sub: 'sigue donde lo dejaste.',
            emailLabel: 'correo',
            emailPlaceholder: 'tu@email.com',
            passwordLabel: 'contraseña',
            passwordPlaceholder: '••••••••',
            forgot: 'olvidé mi contraseña',
            cta: 'entrar',
            success: '¡hola de nuevo!',
            failedTitle: 'no se pudo entrar',
            allFieldsRequired: 'completa todos los campos.'
        },
        signup: {
            eyebrow: 'CUENTA NUEVA',
            title: 'crear cuenta',
            sub: 'empieza en segundos.',
            nameLabel: 'nombre',
            namePlaceholder: 'tu nombre',
            emailLabel: 'correo',
            emailPlaceholder: 'tu@email.com',
            passwordLabel: 'contraseña',
            passwordPlaceholder: 'mínimo {{count}} caracteres',
            cta: 'crear cuenta',
            success: '¡cuenta creada!',
            failedTitle: 'no se pudo crear la cuenta',
            allFieldsRequired: 'completa todos los campos.',
            passwordTooShort:
                'la contraseña debe tener al menos {{count}} caracteres.'
        },
        forgot: {
            eyebrow: 'RECUPERACIÓN',
            title: 'olvidé\nmi contraseña',
            sub: 'te enviaremos un enlace para restablecerla.',
            emailLabel: 'correo',
            emailPlaceholder: 'tu@email.com',
            cta: 'enviar enlace',
            ctaSent: 'enviado',
            successTitle: 'correo enviado',
            successBody: 'revisa tu bandeja de entrada.',
            errorTitle: 'error',
            emptyEmail: 'escribe tu correo.'
        }
    },
    home: {
        greetingSigned: 'hola, {{name}}.',
        greetingAnonymous: 'hola.',
        delete: 'eliminar',
        deleted: 'elemento eliminado',
        emptyTitle: 'aún no hay nada',
        empty: 'añade el primero, son unos segundos.',
        add: 'añadir el primero'
    },
    explore: {
        title: 'contenido',
        sub: 'todo aquí es libre para cualquier persona.',
        cards: [
            {
                title: 'función de ejemplo 1',
                body: 'libre para todos. edita src/pages/main/Explore.tsx.'
            },
            {
                title: 'función de ejemplo 2',
                body: 'mezcla contenido libre y premium. envuelve lo '
                    + 'premium en <PremiumGate />.'
            },
            {
                title: 'función de ejemplo 3',
                body: 'se entra desde el perfil o desde cualquier gate '
                    + 'premium.'
            }
        ]
    },
    action: {
        title: 'nuevo elemento',
        body: 'irá al principio de tu pantalla de inicio.',
        placeholder: '¿qué quieres hacer?',
        cta: 'guardar'
    },
    library: {
        title: 'tu colección',
        sub: 'elementos libres + algunas funciones premium.',
        sectionFree: 'LIBRE',
        sectionPremium: 'PREMIUM',
        freeCard: {
            title: 'elemento de ejemplo (libre)',
            body: 'funciones base, siempre disponibles sin entrar.'
        },
        premiumCard: {
            title: 'copia activa',
            body: 'tus datos se guardan en la nube cuando se abre la app, '
                + 'como máximo una vez por hora.'
        },
        gateHeadline: 'sincronización entre dispositivos',
        gateDescriptionAnonymous: 'entra y mejora tu plan para sincronizar.',
        gateDescriptionSigned: 'mejora tu plan para sincronizar tus datos.',
        anonymousNote:
            'puedes seguir usando la app sin entrar. las funciones con '
            + 'candado se desbloquean al mejorar el plan.',
        freeAccountNote:
            'cuenta gratuita activa. toca "mejorar plan" para desbloquear '
            + 'funciones premium.'
    },
    skins: {
        brand: '{{PROJECT_NAME}}',
        violet: 'violeta',
        mint: 'menta',
        sunset: 'atardecer',
        rose: 'rosa'
    },
    theme: {
        skin: 'color',
        light: 'claro',
        dark: 'oscuro',
        system: 'sistema'
    },
    profile: {
        title: 'perfil',
        signInCard: {
            title: 'crea tu cuenta',
            body: 'sincroniza entre dispositivos, recupera tus datos en '
                + 'cualquier lugar y desbloquea funciones premium.',
            cta: 'entrar / crear cuenta'
        },
        nameLabel: 'nombre',
        emailLabel: 'correo',
        planLabel: 'plan',
        planFree: 'gratuito',
        planPremium: 'premium',
        appearance: 'apariencia',
        languageLabel: 'idioma',
        rateApp: 'valorar la app',
        languagePicker: {
            title: 'idioma',
            subtitle: 'elige el idioma de la app.'
        },
        signOut: 'salir'
    },
    premiumGate: {
        defaultHeadline: 'función premium',
        defaultDescription: 'mejora tu plan para desbloquear esta función.',
        cta: 'mejorar plan'
    },
    tabs: {
        home: 'inicio',
        explore: 'explorar',
        library: 'biblioteca',
        profile: 'perfil'
    },
    errors: {
        network: 'error de conexión. revisa tu internet.',
        generic: 'algo salió mal. inténtalo de nuevo.',
        signIn: 'no se pudo entrar. inténtalo de nuevo.',
        iapUnavailable: 'las compras no están disponibles en este build.',
        iapConnection: 'no se pudo conectar con la tienda. revisa tu cuenta.',
        iapOwned:
            'ya tienes una suscripción activa. toca "restaurar compra".',
        iapTimeout: 'la tienda tardó demasiado. ciérrala e inténtalo de nuevo.',
        iapFailed: 'la compra no se completó.'
    }
};
