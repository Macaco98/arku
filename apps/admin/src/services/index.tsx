import { can, type AdminService, type BookingService, type TeamAction, type TeamMember } from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createAdmin } from './backend';

/** MOCK: código por SMS de la versión de prueba. En el piloto, el servidor lo envía y lo revisa. */
export const DEMO_ACCESS_CODE = '123456';
/** Guarda el id de la persona del equipo que entró. */
const SESSION_KEY = 'arku.admin.member';

interface AdminValue {
  /** El panel actuando como la persona que entró: sus permisos dependen de su rol. */
  admin: AdminService;
  bookings: BookingService;
  sessionStatus: 'loading' | 'ready';
  signedIn: boolean;
  member?: TeamMember;
  /** Lo que la persona que entró puede hacer, para mostrar u ocultar botones. */
  allowed: (action: TeamAction) => boolean;
  signIn: (phone: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AdminContext = createContext<AdminValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const services = useMemo(createAdmin, []);
  const [member, setMember] = useState<TeamMember>();
  const [sessionStatus, setSessionStatus] = useState<'loading' | 'ready'>('loading');

  useEffect(() => {
    AsyncStorage.getItem(SESSION_KEY)
      .then(async (id) => {
        if (!id) return;
        const m = await services.admin.getTeamMember(id).catch(() => undefined);
        if (m?.active) setMember(m);
      })
      .catch(() => undefined)
      .finally(() => setSessionStatus('ready'));
  }, [services]);

  const signIn = useCallback(
    async (phone: string, code: string) => {
      const m = await services.admin.findTeamMember(phone);
      if (code.trim() !== DEMO_ACCESS_CODE) throw new Error('El código no es correcto. Revísalo e inténtalo de nuevo.');
      await AsyncStorage.setItem(SESSION_KEY, m.id);
      setMember(m);
    },
    [services],
  );

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(SESSION_KEY);
    setMember(undefined);
  }, []);

  const admin = useMemo(() => (member ? services.admin.withActor(member) : services.admin), [services, member]);
  const allowed = useCallback((action: TeamAction) => can(member, action), [member]);
  const value = useMemo(
    () => ({ admin, bookings: services.bookings, sessionStatus, signedIn: !!member, member, allowed, signIn, signOut }),
    [admin, services, sessionStatus, member, allowed, signIn, signOut],
  );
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
