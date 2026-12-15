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
        ctaPrimary: 'Empezar ahora'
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
    notFound: {
        title: 'Página no encontrada',
        body: 'El contenido que buscas no está aquí.',
        cta: 'Volver al inicio'
    }
};
