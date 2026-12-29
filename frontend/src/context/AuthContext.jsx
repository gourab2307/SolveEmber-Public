import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';
const AuthContext = createContext(undefined);
export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    useEffect(() => {
        async function loadUser() {
            localStorage.removeItem('codebench_token');
            try {
                const res = await api.auth.me();
                setUser(res.data);
            }
            catch {
                setUser(null);
            }
            setIsLoading(false);
        }
        loadUser();
    }, []);
    const login = async (email, password) => {
        const res = await api.auth.login({ email, password });
        setUser(res.data.user);
    };
    const completeRegistration = async (challengeId, code) => {
        const res = await api.auth.verifyRegistration(challengeId, code);
        setUser(res.data.user);
    };
    const logout = async () => {
        await api.auth.logout();
        setUser(null);
    };
    const updateProfile = async name => {
        const res = await api.auth.updateProfile(name);
        setUser(res.data);
        return res.data;
    };
    return (<AuthContext.Provider value={{
            user,
            isLoading,
            login,
            completeRegistration,
            logout,
            updateProfile,
            isAuthenticated: !!user,
        }}>
      {children}
    </AuthContext.Provider>);
};
export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
