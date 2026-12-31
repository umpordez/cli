import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useSyncExternalStore,
    type ReactNode
} from 'react';
import i18n from '../i18n';
import { api } from '../services/api';
import {
    backupToCloud,
    forgetRestore,
    restoreFromCloud
} from '../services/backup';
import { clearUserData, initDb, setDbSigned } from '../services/db';
import { isBackupFor } from '../services/backup/is-backup-for';
//: if iap
import { fetchPremiumStatus } from '../services/iap';
import { PremiumSession } from '../services/session/premium-session';
//: end
//: if !iap
import { Session } from '../services/session/session';
//: end
import type {
    SessionServices,
    SessionState
} from '../services/session/session';
import { SessionVault } from '../services/session/session-vault';

const services: SessionServices = {
    vault: new SessionVault(),
    api,
    db: { init: initDb, setSigned: setDbSigned, clear: clearUserData },
    cloud: {
        backup: backupToCloud,
        restore: restoreFromCloud,
        forgetRestore,
        isFor: isBackupFor
    },
    translate: key => i18n.t(key)
};

//: if iap
const session = new PremiumSession(services, fetchPremiumStatus);
//: end
//: if !iap
const session = new Session(services);
//: end

const subscribe = session.subscribe.bind(session);
const getState = session.getState.bind(session);
const actions = {
    signIn: session.signIn.bind(session),
    signUp: session.signUp.bind(session),
    //: if social
    signInWith: session.signInWith.bind(session),
    //: end
    forgotPassword: session.forgotPassword.bind(session),
    signOut: session.signOut.bind(session),
    ensureFreshToken: session.ensureFreshToken.bind(session),
    //: if iap
    activatePremium: session.activatePremium.bind(session),
    refreshPremiumStatus: session.refreshPremiumStatus.bind(session),
    //: end
    completeOnboarding: session.completeOnboarding.bind(session),
    bumpDataVersion: session.bumpDataVersion.bind(session)
};

type AuthContextValue = SessionState & typeof actions & {
    signed: boolean;
    //: if iap
    isPremium: boolean;
    //: end
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const state = useSyncExternalStore(subscribe, getState);

    useEffect(() => {
        void session.open();
    }, []);

    const value = useMemo(() => ({
        ...state,
        ...actions,
        //: if iap
        isPremium: !!state.user?.is_premium,
        //: end
        signed: !!state.user
    }), [state]);

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return ctx;
}

export default AuthContext;
