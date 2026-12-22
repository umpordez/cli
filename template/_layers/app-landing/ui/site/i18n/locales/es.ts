export default {
    meta: {
        siteTitle: '{{PROJECT_NAME}} — para iOS y Android',
        siteDescription: '{{PROJECT_DESCRIPTION}}'
    },
    nav: {
        features: 'Funciones',
        howItWorks: 'Cómo funciona',
        pricing: 'Precio',
        download: 'Descargar',
        skip: 'Ir al contenido',
        main: 'Principal',
        menu: 'Menú',
        language: 'Idioma'
    },
    hero: {
        eyebrow: 'Ya en iOS y Android',
        title1: '{{PROJECT_NAME}},',
        title2: 'en tu bolsillo.',
        subtitle: '{{PROJECT_DESCRIPTION}}',
        ctaIos: 'Descargar en la App Store',
        ctaAndroid: 'Disponible en Google Play',
        noSub: 'Gratis para empezar. Sin registro.',
        eyebrowSoon: 'Pronto en iOS y Android',
        notYet: 'Todavía no está en las tiendas. Los enlaces de descarga '
            + 'aparecerán aquí.'
    },
    notIs: {
        title: 'Lo que no es',
        items: [
            'Sin anuncios',
            'Sin rastreadores',
            'Sin registro obligatorio',
            'Sin suscripción oculta'
        ],
        isTitle: 'Es solo la app que querías.',
        isBody: 'Rápida, directa y hecha para usarla cada día. Ábrela y '
            + 'empieza; la configuración puede esperar.'
    },
    flow: {
        eyebrow: 'Cómo funciona',
        title: 'Tres pasos y listo',
        sub: 'Sin tutoriales largos. Lo entiendes en segundos.',
        steps: [
            {
                title: 'Descarga',
                body: 'Instálala desde la App Store o Google Play. Tarda '
                    + 'menos de un minuto.'
            },
            {
                title: 'Abre y usa',
                body: 'Sin pantalla de registro de por medio. Empieza en '
                    + 'la primera pantalla.'
            },
            {
                title: 'Llévala contigo',
                body: 'Funciona cuando la necesitas, donde estés y a tu '
                    + 'ritmo.'
            }
        ]
    },
    features: {
        eyebrow: 'Funciones',
        title: 'Hecha para el día a día',
        sub: 'Lo esencial, bien hecho. Sin peso ni rodeos.',
        items: [
            {
                title: 'Rápida de verdad',
                body: 'Se abre al instante y responde a cada toque. Sin '
                    + 'pantallas de carga.'
            },
            {
                title: 'Funciona sin conexión',
                body: 'Tus datos están en el dispositivo. Úsala en el '
                    + 'metro, en el avión o sin señal.'
            },
            {
                title: 'Tus datos son tuyos',
                body: 'Sin rastreadores ni venta de datos. Lo tuyo sigue '
                    + 'siendo tuyo.'
            },
            {
                title: 'Fácil de aprender',
                body: 'Interfaz limpia y directa. Lo encuentras todo sin '
                    + 'manual.'
            },
            {
                title: 'Copia cuando quieras',
                body: 'Exporta y restaura con un toque. Cambia de '
                    + 'teléfono sin perder nada.'
            },
            {
                title: 'Claro y oscuro',
                body: 'Sigue el tema del sistema o fija tu favorito. '
                    + 'Cómoda a cualquier hora.'
            }
        ]
    },
    pricing: {
        eyebrow: 'Precio',
        title: 'Un precio, todo incluido',
        sub: 'Sin trampas ni plan premium oculto.',
        price: 'Gratis',
        priceNote: 'Descárgala y empieza ahora mismo.',
        included: [
            'Todas las funciones, sin bloqueos',
            'Funciona sin conexión',
            'Copia de seguridad y restauración',
            'Actualizaciones incluidas'
        ],
        cta: 'Descargar ahora',
        fine: 'Sin tarjeta de crédito. Sin registro.'
    },
    cta: {
        title: '¿Listo para empezar?',
        body: 'Descarga {{PROJECT_NAME}} y compruébalo en menos de un '
            + 'minuto.'
    },
    footer: {
        tagline: '{{PROJECT_DESCRIPTION}}',
        product: 'Producto',
        support: 'Soporte',
        contact: 'Escríbenos',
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
        lead: 'Qué sabe la app {{PROJECT_NAME}} sobre ti, dónde se '
            + 'guarda y cómo borrarlo.',
        sections: [
            {
                title: 'Quién responde',
                body: '{{PROJECT_NAME}} es una aplicación móvil; '
                    + 'este es su sitio, en {{DOMAIN}}. '
                    + 'Esta política vale para los dos. Para hablar de tus '
                    + 'datos, escribe a '
                    + 'contato@{{DOMAIN}}.'
            },
            {
                title: 'Qué se queda en tu dispositivo',
                body: 'Lo que creas en la app se guarda en tu dispositivo. '
                    + 'Solo sale de él cuando usas una función que lo '
                    + 'necesita, como iniciar sesión, sincronizar o hacer una '
                    + 'copia de seguridad.'
            },
            {
                title: 'Si creas una cuenta',
                body: 'Cuando la app ofrece una cuenta y creas una, guardamos '
                    + 'en nuestros servidores el nombre y el correo que nos '
                    + 'das y un hash de tu contraseña, nunca la contraseña, '
                    + 'junto con los datos que la app sincroniza en esa '
                    + 'cuenta.'
            },
            {
                title: 'Compras',
                body: 'Cuando la app ofrece una compra, la procesa Apple o '
                    + 'Google. Nunca vemos tu tarjeta: solo recibimos la '
                    + 'confirmación de que la compra se hizo.'
            },
            {
                title: 'Permisos',
                body: 'La app pide un permiso de tu dispositivo, como el de '
                    + 'notificaciones, solo cuando una función lo necesita. '
                    + 'Puedes retirarlo cuando quieras en los ajustes del '
                    + 'sistema.'
            },
            {
                title: 'Lo que no hacemos',
                body: 'No vendemos datos personales ni los entregamos para '
                    + 'publicidad. Este sitio no usa cookies de publicidad.'
            },
            {
                title: 'Cómo borrar tus datos',
                body: 'Quitar la app borra lo que está guardado en tu '
                    + 'dispositivo. Para borrar una cuenta y los datos '
                    + 'guardados en nuestros servidores, escribe a '
                    + 'contato@{{DOMAIN}}. También '
                    + 'puedes pedir ver, corregir o exportar tus datos: leyes '
                    + 'como la LGPD (Brasil) y el RGPD (Unión Europea) lo '
                    + 'garantizan.'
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
        lead: 'Las reglas para usar {{PROJECT_NAME}}. Al usar la '
            + 'app, las aceptas.',
        sections: [
            {
                title: 'Cómo usarlo',
                body: 'Usa la app dentro de la ley. No intentes romperlo, '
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
                    + 'que la app funcione.'
            },
            {
                title: 'Lo que es nuestro',
                body: 'El nombre {{PROJECT_NAME}}, el software y '
                    + 'su diseño son nuestros. Usar la app no da derecho a '
                    + 'copiarlos ni revenderlos.'
            },
            {
                title: 'Pagos',
                body: 'Si algo es de pago, el precio y las condiciones se '
                    + 'muestran antes de pagar.'
            },
            {
                title: 'Sin garantías',
                body: 'Trabajamos para mantener la app disponible y correcto, '
                    + 'pero se ofrece tal como está, sin promesa de que nunca '
                    + 'falle, hasta donde la ley lo permite.'
            },
            {
                title: 'Fin',
                body: 'Puedes dejar de usar la app cuando quieras. Podemos '
                    + 'suspender a quien incumpla estos términos.'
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
