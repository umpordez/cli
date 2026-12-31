export default {
    errors: {
        internal: 'Error interno del servidor',
        unauthorized: 'Inicia sesión para continuar',
        forbidden: 'Acceso denegado',
        originNotAllowed:
            'No se permiten solicitudes desde este origen',
        notFound: 'Recurso no encontrado',
        adminRequired: 'Acceso restringido a administradores',
        accountIdRequired: 'Indica la cuenta',
        accountForbidden: 'No tienes acceso a esta cuenta',

        fieldInvalid: 'Valor no válido: {{field}}',
        nameRequired: 'El nombre es obligatorio',
        nameTooLong: 'El nombre es demasiado largo',
        idInvalid: 'Id no válido',
        emailRequired: 'El correo es obligatorio',
        emailInvalid: 'Correo no válido',
        emailInUse: 'Este correo ya está en uso',
        nameOrEmailRequired: 'Indica un nombre o un correo para actualizar',
        credentialsRequired: 'El correo y la contraseña son obligatorios',
        credentialsInvalid: 'Correo o contraseña incorrectos',
        passwordRequired: 'La contraseña es obligatoria',
        passwordTooShort: 'La contraseña debe tener al menos 8 caracteres',
        passwordTooLong:
            'La contraseña debe tener como máximo 72 caracteres',
        passwordIncorrect: 'La contraseña actual es incorrecta',
        passwordsRequired:
            'La contraseña actual y la nueva son obligatorias',

        resetTokenInvalid: 'Token no válido o caducado',
        refreshTokenInvalid: 'Sesión no válida. Inicia sesión de nuevo',
        refreshTokenExpired: 'Sesión caducada. Inicia sesión de nuevo',
        //: if apple
        appleNotConfigured:
            'APPLE_BUNDLE_ID no está configurado en el servidor',
        appleTokenInvalid: 'Token de Apple no válido',
        appleEmailMissing:
            'Apple no compartió tu correo. Permítelo en la pantalla de '
            + 'consentimiento.',
        //: end
        //: if google
        googleNotConfigured:
            'El acceso con Google no está configurado en el servidor',
        googleFailed: 'Falló el acceso con Google',
        //: end

        userNotFound: 'Usuario no encontrado',
        userSelfDelete: 'No puedes eliminar tu propio usuario',
        accountNotFound: 'Cuenta no encontrada',
        accountDeleteOwnerOnly:
            'Solo los propietarios pueden eliminar cuentas',
        memberNotFound: 'Miembro no encontrado en esta cuenta',
        memberExists: 'Este usuario ya forma parte de esta cuenta',
        memberIsOwner: 'No se puede quitar al propietario de la cuenta',
        memberOwnerOnly:
            'Solo los propietarios pueden definir o cambiar propietarios',
        memberLastOwner: 'Una cuenta necesita al menos un propietario',

        fileMissing: 'No se envió ningún archivo',
        fileNotFound: 'Archivo no encontrado',
        fileTypeNotAllowed: 'Tipo de archivo no permitido',
        fileKeyRequired: 'La clave del archivo es obligatoria',
        filesNotConfigured:
            'El almacenamiento de archivos no está configurado en el servidor',
        //: if sync
        contentPathInvalid: 'Ruta de contenido no válida',
        contentNotFound: 'Contenido no encontrado',
        backupFailed: 'No se pudo completar la copia de seguridad',
        backupTooLarge: 'La copia de seguridad es demasiado grande',
        //: end
        //: if iap
        purchaseNotVerified: 'No se pudo validar la compra',
        purchaseInactive: 'Compra inactiva o caducada',
        simulationDisabled: 'Simulación no disponible en producción',
        //: end

        tooManyRequests:
            'Demasiados intentos. Espera un momento e inténtalo de nuevo',
        payloadTooLarge: 'Demasiados datos en una sola solicitud',
        fileTooLarge: 'El archivo es demasiado grande',
        bodyInvalid: 'El cuerpo de la solicitud no es un JSON válido',
        databaseDown:
            'Servicio no disponible. Inténtalo de nuevo en un momento'
    },
    messages: {
        emailVerified: 'Correo confirmado',
        resetLinkSent:
            'Si el correo existe, recibirás un enlace de recuperación',
        passwordChanged: 'Contraseña cambiada'
    },
    emails: {
        hello: '¡Hola, {{name}}!',
        footer: 'Este correo se envió automáticamente. Por favor, no '
            + 'respondas.',
        accountWelcome: {
            subject: '¡Te damos la bienvenida!',
            body: 'Tu cuenta se creó correctamente. Nos alegra tenerte '
                + 'con nosotros.',
            button: 'Abrir la plataforma'
        },
        forgetPassword: {
            subject: 'Recupera tu contraseña',
            body: 'Pediste recuperar tu contraseña. Usa el botón de abajo '
                + 'para elegir una nueva:',
            button: 'Restablecer contraseña',
            expires: 'Este enlace caduca en 1 hora. Si no lo pediste, '
                + 'ignora este correo.'
        },
        verifyEmail: {
            subject: 'Confirma tu correo',
            body: 'Confirma que este correo es tuyo:',
            button: 'Confirmar correo',
            expires: 'Este enlace caduca en 2 días. Si no fuiste tú, '
                + 'ignora este correo.'
        },
        memberInvite: {
            subject: 'Te invitaron',
            body: '{{inviter}} te añadió a {{account}}. Elige una '
                + 'contraseña para entrar:',
            button: 'Elegir una contraseña',
            expires: 'Este enlace caduca en 7 días.'
        }
    }
};
