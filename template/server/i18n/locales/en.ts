export default {
    errors: {
        internal: 'Internal server error',
        unauthorized: 'Sign in to continue',
        forbidden: 'Access denied',
        originNotAllowed:
            'Requests from this origin are not allowed',
        notFound: 'Resource not found',
        adminRequired: 'Admin access required',
        accountIdRequired: 'Account is required',
        accountForbidden: 'You do not have access to this account',

        fieldInvalid: 'Invalid value: {{field}}',
        nameRequired: 'Name is required',
        nameTooLong: 'The name is too long',
        idInvalid: 'Invalid id',
        emailRequired: 'Email is required',
        emailInvalid: 'Invalid email',
        emailInUse: 'This email is already in use',
        nameOrEmailRequired: 'Provide a name or an email to update',
        credentialsRequired: 'Email and password are required',
        credentialsInvalid: 'Incorrect email or password',
        passwordRequired: 'Password is required',
        passwordTooShort: 'Password must be at least 8 characters',
        passwordTooLong:
            'Password must be at most 72 characters',
        passwordIncorrect: 'Current password is incorrect',
        passwordsRequired: 'Current and new passwords are required',

        resetTokenInvalid: 'Invalid or expired token',
        refreshTokenInvalid: 'Invalid session. Sign in again',
        refreshTokenExpired: 'Session expired. Sign in again',
        //: if apple
        appleNotConfigured: 'APPLE_BUNDLE_ID is not set on the server',
        appleTokenInvalid: 'Invalid Apple token',
        appleEmailMissing:
            'Apple did not share your email. Allow it on the consent '
            + 'screen.',
        //: end
        //: if google
        googleNotConfigured: 'Google sign-in is not set up on the server',
        googleFailed: 'Google sign-in failed',
        //: end

        userNotFound: 'User not found',
        userSelfDelete: 'You cannot delete your own user',
        accountNotFound: 'Account not found',
        accountDeleteOwnerOnly: 'Only owners can delete accounts',
        memberNotFound: 'Member not found in this account',
        memberExists: 'This user is already in this account',
        memberIsOwner: 'The account owner cannot be removed',
        memberOwnerOnly:
            'Only owners can set or change owners',
        memberLastOwner: 'An account needs at least one owner',

        fileMissing: 'No file sent',
        fileNotFound: 'File not found',
        fileTypeNotAllowed: 'File type not allowed',
        fileKeyRequired: 'File key is required',
        filesNotConfigured:
            'File storage is not set up on the server',
        //: if sync
        contentPathInvalid: 'Invalid content path',
        contentNotFound: 'Content not found',
        backupFailed: 'Could not finish the backup',
        backupTooLarge: 'The backup is too large',
        //: end
        //: if iap
        purchaseNotVerified: 'Could not verify the purchase',
        purchaseInactive: 'Purchase is inactive or expired',
        simulationDisabled: 'Simulation is not available in production',
        //: end

        tooManyRequests: 'Too many attempts. Wait a moment and try again',
        payloadTooLarge: 'Too much data in one request',
        fileTooLarge: 'The file is too large',
        bodyInvalid: 'The request body is not valid JSON',
        databaseDown: 'Service unavailable. Try again in a moment'
    },
    messages: {
        emailVerified: 'Email confirmed',
        resetLinkSent:
            'If the email exists, you will receive a recovery link',
        passwordChanged: 'Password changed'
    },
    emails: {
        hello: 'Hi, {{name}}!',
        footer: 'This email was sent automatically. Please do not reply.',
        accountWelcome: {
            subject: 'Welcome!',
            body: 'Your account was created. We are glad to have you '
                + 'with us.',
            button: 'Open the platform'
        },
        forgetPassword: {
            subject: 'Reset your password',
            body: 'You asked to reset your password. Use the button below '
                + 'to choose a new one:',
            button: 'Reset password',
            expires: 'This link expires in 1 hour. If you did not ask for '
                + 'it, ignore this email.'
        },
        verifyEmail: {
            subject: 'Confirm your email',
            body: 'Confirm that this email is yours:',
            button: 'Confirm email',
            expires: 'This link expires in 2 days. If it was not you, '
                + 'ignore this email.'
        },
        memberInvite: {
            subject: 'You were invited',
            body: '{{inviter}} added you to {{account}}. Choose a password '
                + 'to get in:',
            button: 'Choose a password',
            expires: 'This link expires in 7 days.'
        }
    }
};
