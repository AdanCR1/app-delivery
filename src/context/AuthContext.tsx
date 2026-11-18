import React, { createContext, useState, useEffect, useContext } from 'react';
import * as SecureStore from 'expo-secure-store';
import { stopBackgroundLocationTracking } from '../services/backgroundLocation';

interface AuthContextType {
  token: string | null;
  driverUser: any | null;
  loading: boolean;
  loginSession: (token: string, user: any) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  token: null,
  driverUser: null,
  loading: true,
  loginSession: async () => {},
  logout: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [driverUser, setDriverUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function restoreSession() {
      const storedToken = await SecureStore.getItemAsync('driver_jwt');
      const storedUser = await SecureStore.getItemAsync('driver_profile');
      if (storedToken && storedUser) {
        setToken(storedToken);
        setDriverUser(JSON.parse(storedUser));
      }
      setLoading(false);
    }
    restoreSession();
  }, []);

  const loginSession = async (newToken: string, user: any) => {
    await SecureStore.setItemAsync('driver_jwt', newToken);
    await SecureStore.setItemAsync('driver_profile', JSON.stringify(user));
    setToken(newToken);
    setDriverUser(user);
  };

  const logout = async () => {
    await stopBackgroundLocationTracking();
    await SecureStore.deleteItemAsync('driver_jwt');
    await SecureStore.deleteItemAsync('driver_profile');
    setToken(null);
    setDriverUser(null);
  };

  return (
    <AuthContext.Provider value={{ token, driverUser, loading, loginSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);