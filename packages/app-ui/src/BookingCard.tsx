import { ecuadorClock, formatUSD, needsRating, totalPaidCents, WINDOW_INFO, type Booking, type BookingStatus, type Provider } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { serviceDay } from './format';
import { AppText } from './AppText';
import { Chip, type ChipTone } from './Chip';
import { Icon, type IconName } from './Icon';
import { ProviderAvatar } from './ProviderAvatar';
import { providerName } from './ProviderCard';

export interface StatusChip {
  label: string;
  tone: ChipTone;
  icon: IconName;
}

/** Verde con check = confirmado; naranja con advertencia = hay que responder; rojo = algo no se pudo. */
export const BOOKING_STATUS: Record<BookingStatus, StatusChip> = {
  awaiting_acceptance: { label: 'Esperando aceptación', tone: 'neutro', icon: 'clock' },
  reassignment_pending: { label: 'Necesita tu decisión', tone: 'peligro', icon: 'close' },
  confirmed: { label: 'Confirmada', tone: 'exito', icon: 'check' },
  completed: { label: 'Terminada', tone: 'exito', icon: 'check' },
  cancelled: { label: 'Cancelada', tone: 'neutro', icon: 'close' },
};

const STAGE_STATUS: Record<Exclude<NonNullable<Booking['stage']>, 'scheduled'>, StatusChip> = {
  en_route: { label: 'En ruta', tone: 'marca', icon: 'navigation' },
  arrived: { label: 'Llegó', tone: 'marca', icon: 'home' },
  in_progress: { label: 'Trabajando', tone: 'marca', icon: 'leaf' },
};

/** Estado para mostrar; una reserva confirmada muestra la etapa de la visita. */
export function bookingStatus(b: Pick<Booking, 'status' | 'stage' | 'reschedule'>): StatusChip {
  if (b.status === 'confirmed' && b.reschedule && (!b.stage || b.stage === 'scheduled')) return { label: 'Cambio de horario', tone: 'acento', icon: 'alert' };
  if (b.status !== 'confirmed' || !b.stage || b.stage === 'scheduled') return BOOKING_STATUS[b.status];
  return STAGE_STATUS[b.stage];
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
        <Chip label={status.label} tone={status.tone} icon={status.icon} />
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
