import { color } from '@arku/ui';
import { useUnread } from '../../services/useUnread';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { AppHeader, BottomNavigation, type TabItem } from '@arku/app-ui';
import { usePro } from '../../services';

const TABS: TabItem[] = [
  { key: 'inicio', label: 'Inicio', icon: 'home' },
  { key: 'agenda', label: 'Agenda', icon: 'calendar' },
  { key: 'perfil', label: 'Perfil', icon: 'user' },
];

/** Pestañas de Arku Pro: P04 Inicio (ofertas y hoy), P05 Agenda y P09 Perfil. */
export default function TabsLayout() {
  const router = useRouter();
  const { provider, sessionStatus } = usePro();
  const unread = useUnread();
  if (sessionStatus === 'loading') return null;
  if (!provider) return <Redirect href="/" />;
  const initials = `${provider.firstName.charAt(0)}${provider.lastName.charAt(0)}`.toUpperCase();

  return (
    <Tabs
      screenOptions={{
        sceneStyle: { backgroundColor: color['bg/canvas'] },
        header: () => <AppHeader initials={initials} badge="Pro" onAvatarPress={() => router.navigate('/perfil')} unread={unread} onBellPress={() => router.push('/notificaciones')} />,
      }}
      tabBar={({ state, navigateToTab }) => (
        <BottomNavigation
          tabs={TABS}
          activeKey={state.routes[state.index]?.name ?? 'inicio'}
          onSelect={(name) => {
            const route = state.routes.find((r) => r.name === name);
            if (route) navigateToTab(route.key);
          }}
        />
      )}
    >
      <Tabs.Screen name="inicio" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda' }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
