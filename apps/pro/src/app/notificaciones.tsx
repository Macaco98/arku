import { notificationAction, type AppNotification } from '@arku/domain';
import { space } from '@arku/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { EmptyState, LoadingSkeleton, NotificationItem } from '@arku/app-ui';
import { usePro, useProvider } from '../services';

/** P11 · Notificaciones del profesional: ofertas nuevas, cancelaciones, extras y calificaciones. */
export default function Notificaciones() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const [items, setItems] = useState<AppNotification[]>();
  const [now, setNow] = useState(Date.now());

  useFocusEffect(
    useCallback(() => {
      const to = { kind: 'provider' as const, id: provider.id };
      const load = async () => {
        setItems(await bookings.listNotifications(to).catch(() => []));
        setNow(Date.now());
        await bookings.markNotificationsRead(to).catch(() => undefined);
      };
      load();
      const t = setInterval(load, 5000);
      return () => clearInterval(t);
    }, [bookings, provider.id]),
  );

  const open = (n: AppNotification) => {
    const action = notificationAction(n);
    if (!action) return undefined;
    if (action.target === 'earnings') return () => router.push('/ganancias');
    const id = n.bookingId!;
    return () => router.push(action.target === 'offer' ? { pathname: '/oferta/[id]', params: { id } } : { pathname: '/trabajo/[id]', params: { id } });
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {!items ? (
        <LoadingSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyState icon="bell" title="Sin notificaciones" message="Aquí te avisamos de ofertas nuevas, cancelaciones, extras y calificaciones." />
      ) : (
        items.map((n) => <NotificationItem key={n.id} item={n} now={now} onPress={open(n)} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xs },
});
