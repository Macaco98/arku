import { type Booking, type RescheduleProposal } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { whenLabel } from './BookingCard';
import { Icon } from './Icon';

interface Props {
  booking: Pick<Booking, 'date' | 'window'>;
  proposal: RescheduleProposal;
  title: string;
  message: string;
  /** Botones para responder; sin ellos, la tarjeta solo informa que se espera respuesta. */
  children?: ReactNode;
}

/** Componente RescheduleCard: propuesta de cambio de horario con el horario actual y el nuevo. */
export function RescheduleCard({ booking, proposal, title, message, children }: Props) {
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
});
