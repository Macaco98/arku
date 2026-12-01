import { can, type AdminService, type BookingService, type TeamAction, type TeamMember } from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createAdmin } from './backend';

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
  /** Entró con una contraseña temporal: debe crear la suya antes de usar el panel. */
  mustChangePassword: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AdminContext = createContext<AdminValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const services = useMemo(createAdmin, []);
  const [member, setMember] = useState<TeamMember>();
  const [mustChangePassword, setMustChange] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<'loading' | 'ready'>('loading');

  useEffect(() => {
    AsyncStorage.getItem(SESSION_KEY)
      .then(async (id) => {
        if (!id) return;
        const m = await services.admin.getTeamMember(id).catch(() => undefined);
        if (!m?.active) return;
        setMustChange(await services.auth.mustChange(m.id));
        setMember(m);
      })
      .catch(() => undefined)
      .finally(() => setSessionStatus('ready'));
  }, [services]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { member: m, mustChange } = await services.auth.signIn(email, password);
      await AsyncStorage.setItem(SESSION_KEY, m.id);
      setMustChange(mustChange);
      setMember(m);
    },
    [services],
  );

  const changePassword = useCallback(
    async (current: string, next: string) => {
      if (!member) throw new Error('Vuelve a entrar al panel.');
      await services.auth.changePassword(member.id, current, next);
      setMustChange(false);
    },
    [services, member],
  );

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(SESSION_KEY);
    setMember(undefined);
    setMustChange(false);
  }, []);

  const admin = useMemo(() => (member ? services.admin.withActor(member) : services.admin), [services, member]);
  const allowed = useCallback((action: TeamAction) => can(member, action), [member]);
  const value = useMemo(
    () => ({ admin, bookings: services.bookings, sessionStatus, signedIn: !!member, member, mustChangePassword, allowed, signIn, changePassword, signOut }),
    [admin, services, sessionStatus, member, mustChangePassword, allowed, signIn, changePassword, signOut],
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
