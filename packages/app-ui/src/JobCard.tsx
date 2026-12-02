import type { ProviderJob } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { bookingStatus, whenLabel } from './BookingCard';
import { Chip } from './Chip';
import { Icon, type IconName } from './Icon';
import { SIZE_NAMES } from './SizeOption';

interface Props {
  job: ProviderJob;
  /** Oferta: sin dirección exacta hasta aceptar. Trabajo: con cliente y dirección. */
  tipo: 'Oferta' | 'Trabajo';
  /** Sector (oferta) o dirección (trabajo). */
  place: string;
  /** Solo ofertas: tiempo que queda para responder, p. ej. "9:05". */
  timeLeft?: string;
  /** Lo que gana el profesional, p. ej. "$28,00". */
  pay?: string;
  onPress: () => void;
}

function Line({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.line}>
      <Icon name={icon} size={16} color={color['text/secondary']} />
      <AppText variant="Body/14" tone="secondary" style={styles.flex} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/** Componente JobCard de Arku Pro: una oferta por responder o un trabajo de la agenda. */
export function JobCard({ job, tipo, place, timeLeft, pay, onPress }: Props) {
  const { booking } = job;
  const size = SIZE_NAMES[booking.snapshot.sizeBand];
  const status = bookingStatus(booking);
  const title = tipo === 'Oferta' ? `Jardín ${size.toLowerCase()}` : job.customerName;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${tipo === 'Oferta' ? `Oferta, responde en ${timeLeft}` : status.label}. ${title}, ${whenLabel(booking)}`}
      style={({ pressed }) => [styles.card, tipo === 'Oferta' && styles.offer, pressed && { backgroundColor: color['bg/subtle'] }]}
    >
      <View style={styles.top}>
        {tipo === 'Oferta' ? <Chip label={`Responde en ${timeLeft}`} tone="acento" icon="clock" /> : <Chip label={status.label} tone={status.tone} icon={status.icon} />}
        <Icon name="chevron-right" size={20} color={color['text/secondary']} />
      </View>
      <View style={styles.titleRow}>
        <AppText variant="Body/16 Strong" tone="primary" style={styles.flex}>
          {title}
        </AppText>
        {pay ? (
          <AppText variant="Body/16 Strong" tone="brand" accessibilityLabel={`Ganas ${pay}`}>
            {pay}
          </AppText>
        ) : null}
      </View>
      <Line icon="calendar" label={whenLabel(booking)} />
      <Line icon="pin" label={place} />
      {tipo === 'Trabajo' ? <Line icon="leaf" label={`${booking.snapshot.gardenName} · ${size}`} /> : null}
      {tipo === 'Oferta' && booking.mode === 'chosen' ? <Line icon="star" label="El cliente te eligió" /> : null}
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
  offer: { borderColor: color['border/accent'], borderWidth: 2 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
