import { ecuadorClock, formatUSD, needsRating, totalPaidCents, WINDOW_INFO, type Booking, type BookingStatus, type Provider } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { serviceDay } from './format';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { ProviderAvatar } from './ProviderAvatar';
import { providerName } from './ProviderCard';

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: 'marca' | 'neutro' | 'acento' | 'peligro' }> = {
  awaiting_acceptance: { label: 'Esperando aceptación', tone: 'acento' },
  reassignment_pending: { label: 'Necesita tu decisión', tone: 'peligro' },
  confirmed: { label: 'Confirmada', tone: 'marca' },
  completed: { label: 'Terminada', tone: 'neutro' },
  cancelled: { label: 'Cancelada', tone: 'neutro' },
};

const STAGE_STATUS: Record<NonNullable<Booking['stage']>, string> = {
  scheduled: 'Confirmada',
  en_route: 'En camino',
  arrived: 'Llegó',
  in_progress: 'Trabajando',
};

/** Estado para mostrar; una reserva confirmada muestra la etapa de la visita. */
export function bookingStatus(b: Pick<Booking, 'status' | 'stage' | 'reschedule'>) {
  const base = BOOKING_STATUS[b.status];
  if (b.status === 'confirmed' && b.reschedule && (!b.stage || b.stage === 'scheduled')) return { label: 'Cambio de horario', tone: 'acento' as const };
  if (b.status !== 'confirmed' || !b.stage) return base;
  return { label: STAGE_STATUS[b.stage], tone: b.stage === 'scheduled' ? base.tone : ('acento' as const) };
}

export function whenLabel(b: Pick<Booking, 'date' | 'window'>) {
  const w = WINDOW_INFO[b.window];
  return `${serviceDay(b.date, ecuadorClock(new Date()).date)} · ${w.label.toLowerCase()}, ${w.hours}`;
}

/** Componente BookingCard: reserva con estado, jardín, horario y profesional. */
export function BookingCard({ booking, provider, onPress }: { booking: Booking; provider?: Provider; onPress: () => void }) {
  const status = bookingStatus(booking);
  const showPro = provider && (booking.status !== 'awaiting_acceptance' || booking.mode === 'chosen');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${status.label}. ${booking.snapshot.gardenName}, ${whenLabel(booking)}`}
      style={({ pressed }) => [styles.card, pressed && { backgroundColor: color['bg/subtle'] }]}
    >
      <View style={styles.top}>
        <Chip label={status.label} tone={status.tone} />
        <Icon name="chevron-right" size={20} color={color['text/secondary']} />
      </View>
      <AppText variant="Body/16 Strong" tone="primary">
        {booking.snapshot.gardenName}
      </AppText>
      <View style={styles.line}>
        <Icon name="calendar" size={16} color={color['text/secondary']} />
        <AppText variant="Body/14" tone="secondary" style={styles.flex}>
          {whenLabel(booking)}
        </AppText>
      </View>
      {showPro ? (
        <View style={styles.line}>
          <ProviderAvatar provider={provider} size={28} />
          <AppText variant="Label/14" tone="primary">
            {providerName(provider)}
          </AppText>
        </View>
      ) : booking.status === 'awaiting_acceptance' ? (
        <View style={styles.line}>
          <Icon name="sparkle" size={16} color={color['text/secondary']} />
          <AppText variant="Body/14" tone="secondary">
            Arku está eligiendo a tu profesional
          </AppText>
        </View>
      ) : null}
      {booking.status === 'completed' ? (
        <View style={styles.line}>
          <Icon name="star" size={16} color={booking.reviewId ? color['bg/accent'] : color['text/secondary']} filled={!!booking.reviewId} />
          <AppText variant="Body/14" tone={booking.reviewId ? 'secondary' : 'brand'} style={styles.flex}>
            {booking.reviewId ? `Calificado · total ${formatUSD(totalPaidCents(booking))}` : needsRating(booking) ? 'Falta tu calificación' : 'Sin calificar'}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
    boxShadow: elevation[1],
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
