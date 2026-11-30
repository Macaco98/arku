import type { BookingService, Provider } from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createProBookings } from './backend';

/** MOCK: el código SMS de demostración, igual que en la app de clientes. */
export const DEMO_CODE = '123456';
export const CODE_LENGTH = 6;
const SESSION_KEY = 'arku.pro.session';

interface ProServicesValue {
  bookings: BookingService;
  sessionStatus: 'loading' | 'ready';
  /** Profesional con sesión iniciada. */
  provider: Provider | null;
  /** P02: comprueba el código y abre la sesión del profesional activado. */
  verifyCode: (phone: string, code: string) => Promise<Provider>;
  signOut: () => Promise<void>;
}

const ProServicesContext = createContext<ProServicesValue | null>(null);

export function ProServicesProvider({ children }: { children: ReactNode }) {
  const bookings = useMemo(createProBookings, []);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [sessionStatus, setSessionStatus] = useState<'loading' | 'ready'>('loading');

  useEffect(() => {
    (async () => {
      try {
        const id = await AsyncStorage.getItem(SESSION_KEY);
        if (id) setProvider((await bookings.getMe(id)).provider);
      } catch {
        // Ya no está activo o se borraron los datos: se pide ingresar de nuevo.
        await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
      } finally {
        setSessionStatus('ready');
      }
    })();
  }, [bookings]);

  const verifyCode = useCallback(
    async (phone: string, code: string) => {
      if (code !== DEMO_CODE) throw new Error('El código no es correcto. Revisa el SMS e inténtalo de nuevo.');
      const p = await bookings.signInProvider(phone);
      await AsyncStorage.setItem(SESSION_KEY, p.id);
      setProvider(p);
      return p;
    },
    [bookings],
  );

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(SESSION_KEY);
    setProvider(null);
  }, []);

  const value = useMemo(() => ({ bookings, sessionStatus, provider, verifyCode, signOut }), [bookings, sessionStatus, provider, verifyCode, signOut]);
  return <ProServicesContext.Provider value={value}>{children}</ProServicesContext.Provider>;
}

export function usePro() {
  const value = useContext(ProServicesContext);
  if (!value) throw new Error('usePro debe usarse dentro de ProServicesProvider');
  return value;
}

/** Profesional con sesión iniciada. Solo para pantallas detrás del ingreso. */
export function useProvider(): Provider {
  const { provider } = usePro();
  if (!provider) throw new Error('No hay un profesional con sesión iniciada');
  return provider;
}
