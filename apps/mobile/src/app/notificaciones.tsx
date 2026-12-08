import { notificationAction, type AppNotification } from '@arku/domain';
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

  /**
   * Cada aviso lleva a donde se resuelve: «terminó» a calificar y dejar propina (si aún no calificó);
   * lo demás a la reserva, donde están las opciones (revisar extra u horario, elegir otro profesional).
   */
  const open = (n: AppNotification) => {
    const action = notificationAction(n);
    if (action?.target === 'referrals') return () => router.push('/perfil/invitar');
    if (action?.target === 'invoice' && n.bookingId) return () => router.push({ pathname: '/factura/[id]', params: { id: n.bookingId! } });
    const id = n.bookingId;
    if (!action || !id) return undefined;
    return async () => {
      if (action.target === 'rate') {
        const b = await bookings.getBooking(customer.id, id).catch(() => undefined);
        if (b && b.status === 'completed' && !b.reviewId) return router.push({ pathname: '/reserva/[id]/calificar', params: { id } });
      }
      router.push({ pathname: '/reserva/[id]', params: { id } });
    };
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {!items ? (
        <LoadingSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyState icon="bell" title="Sin notificaciones" message="Aquí te avisamos cuando un profesional acepte, vaya en camino, termine o no pueda ir." />
      ) : (
        items.map((n) => (
          <NotificationItem key={n.id} item={n} now={now} onPress={open(n)} />
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xs },
});
