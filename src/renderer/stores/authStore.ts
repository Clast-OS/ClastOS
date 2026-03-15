import { create } from 'zustand';

interface User {
    user_id: string;
    username: string;
    machine_name: string;
    role: string;
}

interface AuthState {
    user: User | null;
    setUser: (user: User) => void;
    isLoading: boolean;
    setIsLoading: (loading: boolean) => void;
    error: string | null;
    setError: (error: string | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
    user: null,
    setUser: (user) => set({ user }),
    isLoading: true,
    setIsLoading: (loading) => set({ isLoading: loading }),
    error: null,
    setError: (error) => set({ error }),
}));
