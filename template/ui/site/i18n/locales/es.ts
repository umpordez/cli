export default {
    meta: {
        siteTitle: '{{PROJECT_NAME}}',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'Funcionalidades',
        howItWorks: 'Cómo funciona',
        contact: 'Contacto',
        login: 'Entrar',
        ctaPrimary: 'Empezar ahora',
        skip: 'Ir al contenido',
        main: 'Principal',
        menu: 'Menú',
        language: 'Idioma'
    },
    hero: {
        badge: 'Plataforma completa para tu empresa',
        titleEyebrow: '{{PROJECT_NAME}}',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaPrimary: 'Empezar ahora',
        ctaSecondary: 'Saber más',
        trust: {
            secure: 'Seguro',
            cloud: '100% en la nube',
            fast: 'Rápido'
        }
    },
    features: {
        eyebrow: 'Funcionalidades',
        title: 'Todo lo que necesitas en una plataforma',
        sub: 'Herramientas potentes para gestionar tu operación con '
            + 'eficiencia y seguridad.',
        items: [
            {
                title: 'Multi-Tenant',
                body: 'Gestiona varias cuentas y organizaciones con '
                    + 'acceso por rol y permisos detallados.'
            },
            {
                title: 'Seguro',
                body: 'Autenticación robusta con cookies httpOnly, '
                    + 'subidas seguras a S3 y validación en todas las '
                    + 'capas.'
            },
            {
                title: 'Moderno',
                body: 'Interfaz adaptable con tema claro y oscuro, '
                    + 'componentes accesibles y una experiencia fluida '
                    + 'en cualquier dispositivo.'
            },
            {
                title: 'Subida de archivos',
                body: 'Envía y gestiona archivos con almacenamiento '
                    + 'seguro en AWS S3 y URLs firmadas.'
            },
            {
                title: 'Correos automáticos',
                body: 'Notificaciones por correo con plantillas cuidadas '
                    + 'para bienvenida, recuperación de contraseña y '
                    + 'alertas.'
            },
            {
                title: 'Informes',
                body: 'Paneles con gráficos y métricas en tiempo real '
                    + 'para seguir el rendimiento de tu operación.'
            }
        ]
    },
    howItWorks: {
        eyebrow: 'Cómo funciona',
        title: 'Empieza en pocos minutos',
        sub: 'Un proceso sencillo para que empieces hoy mismo.',
        steps: [
            {
                title: 'Crea tu cuenta',
                body: 'Regístrate gratis en menos de un minuto. Sin '
                    + 'tarjeta de crédito.'
            },
            {
                title: 'Configura tu organización',
                body: 'Añade a tu equipo, define roles y configura los '
                    + 'permisos de acceso.'
            },
            {
                title: 'Empieza a usarla',
                body: 'Tu plataforma está lista. Gestiona todo desde un '
                    + 'solo lugar.'
            }
        ]
    },
    trust: {
        ssl: { title: 'SSL/TLS', sub: 'Cifrado' },
        lgpd: { title: 'LGPD', sub: 'Compliant' },
        cloud: { title: 'Cloud', sub: 'AWS' },
        backup: { title: 'Backup', sub: 'Diario' }
    },
    cta: {
        title: '¿Listo para empezar?',
        body: 'Crea tu cuenta gratis y descubre cómo '
            + '{{PROJECT_NAME}} puede transformar tu operación.',
        primary: 'Crear cuenta gratis',
        secondary: 'Hablar con el equipo'
    },
    footer: {
        product: 'Producto',
        support: 'Soporte',
        contact: 'Contacto',
        rights: 'Todos los derechos reservados.',
        terms: 'Términos de uso',
        privacy: 'Privacidad'
    },
    // Starter text, not legal advice: review `privacy` and
    // `terms` before publishing (see views/pages/legal.ejs).
    legal: {
        updated: 'Última actualización:',
        more: 'Páginas legales'
    },
    privacy: {
        title: 'Política de Privacidad',
        lead: 'Qué sabe {{PROJECT_NAME}} sobre ti, por qué, y cómo '
            + 'verlo, corregirlo o borrarlo.',
        sections: [
            {
                title: 'Quién responde',
                body: '{{PROJECT_NAME}} es el servicio publicado '
                    + 'en {{DOMAIN}}. Esta política vale '
                    + 'para este sitio y para el servicio. Para hablar de tus '
                    + 'datos, escribe a '
                    + 'contato@{{DOMAIN}}.'
            },
            {
                title: 'Qué recogemos',
                body: 'Si creas una cuenta, guardamos el nombre y el correo '
                    + 'que nos das y un hash de tu contraseña, nunca la '
                    + 'contraseña. Guardamos también lo que añades al usar el '
                    + 'servicio. Como todo servidor, el nuestro registra la '
                    + 'dirección IP, la fecha y la dirección de cada petición, '
                    + 'para mantener el servicio en marcha y seguro.'
            },
            {
                title: 'Para qué lo usamos',
                body: 'Para ofrecer el servicio, mantenerlo seguro y '
                    + 'responderte cuando nos escribes. No vendemos datos '
                    + 'personales ni los entregamos para publicidad.'
            },
            {
                title: 'Cookies',
                body: 'Cuando inicias sesión, una cookie la mantiene abierta. '
                    + 'El servicio no funciona sin ella. Este sitio no usa '
                    + 'cookies de publicidad.'
            },
            {
                title: 'Quién más los ve',
                body: 'Las empresas que alojan el servicio y entregan sus '
                    + 'correos tratan datos en nuestro nombre y solo para '
                    + 'hacer ese trabajo. También entregamos datos cuando la '
                    + 'ley lo exige.'
            },
            {
                title: 'Cuánto tiempo',
                body: 'Los datos de la cuenta se guardan mientras la cuenta '
                    + 'existe. Cuando pides que la borremos, los eliminamos, '
                    + 'salvo lo que la ley obliga a conservar.'
            },
            {
                title: 'Tus derechos',
                body: 'Puedes pedir ver, corregir, exportar o borrar tus '
                    + 'datos, y retirar un consentimiento que diste. Leyes '
                    + 'como la LGPD (Brasil) y el RGPD (Unión Europea) lo '
                    + 'garantizan. Escribe a '
                    + 'contato@{{DOMAIN}} y te '
                    + 'respondemos.'
            },
            {
                title: 'Cambios',
                body: 'Cuando esta política cambie, esta página cambia con '
                    + 'ella, y también la fecha de arriba.'
            }
        ]
    },
    terms: {
        title: 'Términos de Uso',
        lead: 'Las reglas para usar {{PROJECT_NAME}}. Al usar el '
            + 'servicio, las aceptas.',
        sections: [
            {
                title: 'Cómo usarlo',
                body: 'Usa el servicio dentro de la ley. No intentes romperlo, '
                    + 'sobrecargarlo ni acceder a datos que no son tuyos, y no '
                    + 'lo uses para perjudicar a otras personas.'
            },
            {
                title: 'Tu cuenta',
                body: 'Si creas una cuenta, no compartas tu contraseña: lo que '
                    + 'se haga con tu cuenta es tu responsabilidad. Avísanos '
                    + 'si crees que alguien más entró.'
            },
            {
                title: 'Lo que es tuyo',
                body: 'Lo que añades sigue siendo tuyo. Nos das solo el '
                    + 'permiso necesario para guardarlo y mostrártelo, para '
                    + 'que el servicio funcione.'
            },
            {
                title: 'Lo que es nuestro',
                body: 'El nombre {{PROJECT_NAME}}, el software y '
                    + 'su diseño son nuestros. Usar el servicio no da derecho '
                    + 'a copiarlos ni revenderlos.'
            },
            {
                title: 'Pagos',
                body: 'Si algo es de pago, el precio y las condiciones se '
                    + 'muestran antes de pagar.'
            },
            {
                title: 'Sin garantías',
                body: 'Trabajamos para mantener el servicio disponible y '
                    + 'correcto, pero se ofrece tal como está, sin promesa de '
                    + 'que nunca falle, hasta donde la ley lo permite.'
            },
            {
                title: 'Fin',
                body: 'Puedes dejar de usar el servicio cuando quieras. '
                    + 'Podemos suspender a quien incumpla estos términos.'
            },
            {
                title: 'Cambios y contacto',
                body: 'Cuando estos términos cambien, esta página y la fecha '
                    + 'de arriba cambian con ellos. Dudas: '
                    + 'contato@{{DOMAIN}}.'
            }
        ]
    },
    notFound: {
        title: 'Página no encontrada',
        body: 'El contenido que buscas no está aquí.',
        cta: 'Volver al inicio'
    }
};
