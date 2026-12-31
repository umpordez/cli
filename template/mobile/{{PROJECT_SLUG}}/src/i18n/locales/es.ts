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
            createWithEmail: 'crear cuenta con correo',
            loginWithEmail: 'entrar con correo',
            //: if apple
            apple: 'continuar con apple',
            appleFailed: 'error al entrar con apple.',
            //: end
            //: if google
            google: 'continuar con google',
            googleFailed: 'error al iniciar el acceso con google.',
            //: end
            //: if social
            divider: 'o',
            tokenMissing: 'no se pudo obtener el token.',
            success: '¡hola!',
            signInFailed: 'no se pudo entrar',
            //: end
            terms: 'al continuar, aceptas nuestros términos y privacidad.'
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
                //: if iap
                body: 'mezcla contenido libre y premium. envuelve lo '
                    + 'premium en <PremiumGate />.'
                //: end
                //: if !iap
                body: 'una tarjeta más, con título y texto.'
                //: end
            },
            {
                title: 'función de ejemplo 3',
                //: if iap
                body: 'se entra desde el perfil o desde cualquier gate '
                    + 'premium.'
                //: end
                //: if !iap
                body: 'entrar es opcional, y empieza en el perfil.'
                //: end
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
        //: if iap
        sub: 'elementos libres + algunas funciones premium.',
        sectionPremium: 'PREMIUM',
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
            + 'funciones premium.',
        //: end
        //: if !iap
        sub: 'todo lo que guardas, en un lugar.',
        //: end
        sectionFree: 'LIBRE',
        freeCard: {
            title: 'elemento de ejemplo (libre)',
            body: 'funciones base, siempre disponibles sin entrar.'
        }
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
            //: if iap
            body: 'sincroniza entre dispositivos, recupera tus datos en '
                + 'cualquier lugar y desbloquea funciones premium.',
            //: end
            //: if !iap
            body: 'sincroniza entre dispositivos y recupera tus datos '
                + 'en cualquier lugar.',
            //: end
            cta: 'entrar / crear cuenta'
        },
        nameLabel: 'nombre',
        emailLabel: 'correo',
        //: if iap
        planLabel: 'plan',
        planFree: 'gratuito',
        planPremium: 'premium',
        //: end
        appearance: 'apariencia',
        languageLabel: 'idioma',
        rateApp: 'valorar la app',
        languagePicker: {
            title: 'idioma',
            subtitle: 'elige el idioma de la app.'
        },
        signOut: 'salir'
    },
    //: if iap
    premiumGate: {
        defaultHeadline: 'función premium',
        defaultDescription: 'mejora tu plan para desbloquear esta función.',
        cta: 'mejorar plan'
    },
    //: end
    tabs: {
        home: 'inicio',
        explore: 'explorar',
        library: 'biblioteca',
        profile: 'perfil'
    },
    errors: {
        network: 'error de conexión. revisa tu internet.',
        generic: 'algo salió mal. inténtalo de nuevo.',
        //: if iap
        iapUnavailable: 'las compras no están disponibles en este build.',
        iapConnection: 'no se pudo conectar con la tienda. revisa tu cuenta.',
        iapOwned:
            'ya tienes una suscripción activa. toca "restaurar compra".',
        iapTimeout: 'la tienda tardó demasiado. ciérrala e inténtalo de nuevo.',
        iapFailed: 'la compra no se completó.',
        //: end
        signIn: 'no se pudo entrar. inténtalo de nuevo.'
    }
};
