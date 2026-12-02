import { isOpenBooking, lastRepeatableVisit, type Booking, type Provider } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, BookingCard, EmptyState, LoadingSkeleton, RepeatVisitCard, StatusBanner } from '@arku/app-ui';
import { useBookingList } from '../../services/useBookingList';
import { useRepeatVisit } from '../../services/useRepeatVisit';

/** C20 · Reservas (pestaña): próximas visitas, repetir la última e historial. */
export default function Reservas() {
  const router = useRouter();
  const { status, list, providerOf, retry } = useBookingList();
  const open = list.filter(isOpenBooking);
  const past = list.filter((b) => !isOpenBooking(b));
  const openBooking = (b: Booking) => router.push({ pathname: '/reserva/[id]', params: { id: b.id } });
  const last = open.length ? undefined : lastRepeatableVisit(past);
  const lastPro = last ? providerOf(last) : undefined;
  const { repeat, busyId, error: repeatError } = useRepeatVisit();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        Reservas
      </AppText>
      {status === 'loading' ? <LoadingSkeleton count={2} /> : null}
      {status === 'error' ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar tus reservas" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={retry} />
      ) : null}
      {status === 'ready' && list.length === 0 ? (
        <EmptyState icon="calendar" title="Aún no tienes reservas" message="Cotiza tu jardín y elige cuándo vamos." actionLabel="Cotizar mi jardín" onAction={() => router.push('/cotizar')} />
      ) : null}
      {open.length ? <Section title="Próximas" items={open} providerOf={providerOf} onPress={openBooking} /> : null}
      {last && lastPro ? (
        <View style={styles.section}>
          <AppText variant="Title/20" tone="primary" accessibilityRole="header">
            Repite tu última visita
          </AppText>
          {repeatError ? <StatusBanner tipo="Error" title="No se pudo repetir" message={repeatError} /> : null}
          <RepeatVisitCard booking={last} provider={lastPro} loading={busyId === last.id} onRepeat={() => repeat(last)} />
        </View>
      ) : null}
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
  content: { padding: space.lg, paddingTop: space.sm, gap: space.lg },
  section: { gap: space.md },
});
