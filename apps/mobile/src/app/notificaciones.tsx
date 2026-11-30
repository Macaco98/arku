import type { AppNotification } from '@arku/domain';
import { space } from '@arku/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { EmptyState, LoadingSkeleton, NotificationItem } from '@arku/app-ui';
import { useCustomer, useServices } from '../services';

/** C40 · Notificaciones del cliente: avisos de sus reservas. Al abrir, quedan leídas. */
export default function Notificaciones() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const [items, setItems] = useState<AppNotification[]>();
  const [now, setNow] = useState(Date.now());

  useFocusEffect(
    useCallback(() => {
      const to = { kind: 'customer' as const, id: customer.id };
      const load = async () => {
        setItems(await bookings.listNotifications(to).catch(() => []));
        setNow(Date.now());
        await bookings.markNotificationsRead(to).catch(() => undefined);
      };
      load();
      const t = setInterval(load, 5000);
      return () => clearInterval(t);
    }, [bookings, customer.id]),
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {!items ? (
        <LoadingSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyState icon="bell" title="Sin notificaciones" message="Aquí te avisamos cuando un profesional acepte, vaya en camino, termine o no pueda ir." />
      ) : (
        items.map((n) => (
          <NotificationItem key={n.id} item={n} now={now} onPress={n.bookingId ? () => router.push({ pathname: '/reserva/[id]', params: { id: n.bookingId! } }) : undefined} />
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xs },
});
