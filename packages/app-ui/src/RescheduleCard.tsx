import { type Booking, MAX_RESCHEDULE_PROPOSALS, rescheduleExpiresAt, rescheduleProposalsLeft, type RescheduleProposal } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { whenLabel } from './BookingCard';
import { Icon } from './Icon';

interface Props {
  booking: Pick<Booking, 'date' | 'window' | 'rescheduleCount'>;
  proposal: RescheduleProposal;
  title: string;
  message: string;
  /** Botones para responder; sin ellos, la tarjeta solo informa que se espera respuesta. */
  children?: ReactNode;
  /** Hora actual (ms), para el tiempo que queda para responder. */
  now?: number;
}

/** Aviso antes de proponer: cuántas propuestas quedan y que cada una vence en 1 hora. */
export function proposalHint(booking: Pick<Booking, 'rescheduleCount'>) {
  return rescheduleProposalsLeft(booking) <= 1
    ? 'Será la última propuesta y vence en 1 hora.'
    : `Pueden proponer hasta ${MAX_RESCHEDULE_PROPOSALS} horarios entre los dos; cada propuesta vence en 1 hora.`;
}

/** «Vence en 45 min · Propuesta 2 de 3»: cada propuesta vence en 1 hora y hay hasta 3. */
export function rescheduleNote(booking: Pick<Booking, 'rescheduleCount'>, proposal: Pick<RescheduleProposal, 'createdAt'>, now: number) {
  const minutes = Math.max(0, Math.ceil((new Date(rescheduleExpiresAt(proposal)).getTime() - now) / 60_000));
  const count = Math.min(Math.max(booking.rescheduleCount ?? 1, 1), MAX_RESCHEDULE_PROPOSALS);
  return `${minutes ? `Vence en ${minutes} min` : 'Vence ahora'} · Propuesta ${count} de ${MAX_RESCHEDULE_PROPOSALS}`;
}

/** Componente RescheduleCard: propuesta de cambio de horario con el horario actual y el nuevo. */
export function RescheduleCard({ booking, proposal, title, message, children, now = Date.now() }: Props) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <Icon name="calendar" size={20} color={color['text/primary']} />
        <AppText variant="Body/16 Strong" tone="primary" style={styles.flex} accessibilityRole="header">
          {title}
        </AppText>
      </View>
      <AppText variant="Body/14" tone="secondary">
        {message}
      </AppText>
      <View style={styles.slots}>
        <Line label="Horario actual" value={whenLabel(booking)} muted />
        <Line label="Nuevo horario" value={whenLabel(proposal)} />
      </View>
      <View style={styles.note}>
        <Icon name="clock" size={16} color={color['text/secondary']} />
        <AppText variant="Caption/12" tone="secondary" style={styles.flex}>
          {rescheduleNote(booking, proposal, now)}
        </AppText>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

function Line({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <View style={styles.line}>
      <AppText variant="Caption/12" tone="secondary">
        {label}
      </AppText>
      <AppText variant={muted ? 'Body/14' : 'Body/16 Strong'} tone={muted ? 'secondary' : 'primary'} style={muted ? styles.old : undefined}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/brand-soft'], borderWidth: 1, borderColor: color['action/primary'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  slots: { gap: space.sm },
  line: { gap: 2 },
  old: { textDecorationLine: 'line-through' },
  actions: { gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
