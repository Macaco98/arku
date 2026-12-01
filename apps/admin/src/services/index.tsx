import type { AdminService, BookingService } from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createAdmin } from './backend';

/** MOCK: código de acceso de la versión de prueba. En el piloto, cada persona entra con su cuenta. */
export const DEMO_ACCESS_CODE = '123456';
const SESSION_KEY = 'arku.admin.session';

interface AdminValue {
  admin: AdminService;
  bookings: BookingService;
  sessionStatus: 'loading' | 'ready';
  signedIn: boolean;
  signIn: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AdminContext = createContext<AdminValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const services = useMemo(createAdmin, []);
  const [signedIn, setSignedIn] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<'loading' | 'ready'>('loading');

  useEffect(() => {
    AsyncStorage.getItem(SESSION_KEY)
      .then((v) => setSignedIn(v === '1'))
      .catch(() => undefined)
      .finally(() => setSessionStatus('ready'));
  }, []);

  const signIn = useCallback(async (code: string) => {
    if (code.trim() !== DEMO_ACCESS_CODE) throw new Error('El código no es correcto. Revísalo e inténtalo de nuevo.');
    await AsyncStorage.setItem(SESSION_KEY, '1');
    setSignedIn(true);
  }, []);

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(SESSION_KEY);
    setSignedIn(false);
  }, []);

  const value = useMemo(() => ({ ...services, sessionStatus, signedIn, signIn, signOut }), [services, sessionStatus, signedIn, signIn, signOut]);
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin() {
  const v = useContext(AdminContext);
  if (!v) throw new Error('useAdmin fuera de AdminProvider');
  return v;
}

/** Cada cuánto se vuelve a leer: lo que pasa en Arku y Arku Pro aparece solo. */
export const POLL_MS = 4000;

/** Carga datos al entrar y cada POLL_MS mientras la pantalla está visible. */
export function useLive<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState(false);
  const refresh = useCallback(() => {
    load().then(
      (d) => {
        setData(d);
        setError(false);
      },
      () => setError(true),
    );
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      refresh();
      const t = setInterval(refresh, POLL_MS);
      return () => clearInterval(t);
    }, [refresh]),
  );
  return { data, error, refresh };
}
