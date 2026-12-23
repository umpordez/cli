import {
    createContext,
    useContext,
    useState,
    useEffect,
    type ReactNode
} from 'react';
import { z } from 'zod';
import fetchApi, { clearSession } from '@/lib/fetch-api';

const userSchema = z.object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    role: z.enum(['admin', 'owner', 'manager', 'user']),
    avatar_url: z.string().nullable()
});

type User = z.infer<typeof userSchema>;

interface UserContextType {
    user: User | null;
    setUser: (user: User | null) => void;
    loading: boolean;
    loadUser: () => Promise<void>;
    logout: () => Promise<void>;
}

const UserContext = createContext<UserContextType | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    async function loadUser() {
        try {
            setLoading(true);
            const res = await fetchApi<{ user: unknown }>('auth');
            const fresh = userSchema.parse(res.user);
            setUser(fresh);
            localStorage.setItem('user', JSON.stringify(fresh));
        } catch (err) {
            console.error(err);
            setUser(null);
            localStorage.removeItem('user');
        } finally {
            setLoading(false);
        }
    }

    async function logout() {
        try {
            await fetchApi('logout', null, 'POST');
        } catch (err) {
            console.error(err);
        }
        setUser(null);
        clearSession();
        window.location.href = '/login';
    }

    useEffect(() => {
        const cached = localStorage.getItem('user');
        if (cached) {
            try {
                setUser(userSchema.parse(JSON.parse(cached)));
            } catch (err) {
                console.error(err);
            }
        }
        void loadUser();
    }, []);

    return (
        <UserContext.Provider value={{ user, setUser, loading, loadUser, logout }}>
            {children}
        </UserContext.Provider>
    );
}

export function useUser(): UserContextType {
    const context = useContext(UserContext);
    if (!context) {
        throw new Error('useUser must be used within a UserProvider');
    }
    return context;
}
