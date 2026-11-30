import { isOpenBooking, type Booking, type Provider } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { BookingCard } from '../components/BookingCard';
import { EmptyState } from '../components/EmptyState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { useBookingList } from '../services/useBookingList';

/** C20 · Mis reservas: próximas visitas e historial. */
export default function Reservas() {
  const router = useRouter();
  const { status, list, providerOf, retry } = useBookingList();
  const open = list.filter(isOpenBooking);
  const past = list.filter((b) => !isOpenBooking(b));
  const openBooking = (b: Booking) => router.push({ pathname: '/reserva/[id]', params: { id: b.id } });

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {status === 'loading' ? <LoadingSkeleton count={2} /> : null}
      {status === 'error' ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar tus reservas" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={retry} />
      ) : null}
      {status === 'ready' && list.length === 0 ? (
        <EmptyState icon="calendar" title="Aún no tienes reservas" message="Cotiza tu jardín y elige cuándo vamos." actionLabel="Cotizar mi jardín" onAction={() => router.push('/cotizar')} />
      ) : null}
      {open.length ? <Section title="Próximas" items={open} providerOf={providerOf} onPress={openBooking} /> : null}
      {past.length ? <Section title="Historial" items={past} providerOf={providerOf} onPress={openBooking} /> : null}
    </ScrollView>
  );
}

function Section({ title, items, providerOf, onPress }: { title: string; items: Booking[]; providerOf: (b: Booking) => Provider | undefined; onPress: (b: Booking) => void }) {
  return (
    <View style={styles.section}>
      <AppText variant="Title/20" tone="primary" accessibilityRole="header">
        {title}
      </AppText>
      {items.map((b) => (
        <BookingCard key={b.id} booking={b} provider={providerOf(b)} onPress={() => onPress(b)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xl },
  section: { gap: space.md },
});
