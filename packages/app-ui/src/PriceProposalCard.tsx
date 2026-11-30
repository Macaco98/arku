import { formatUSD, type PriceAgreement } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props {
  agreement: PriceAgreement;
  title: string;
  message: string;
  /** Botones para responder; sin ellos, la tarjeta solo informa. */
  children?: ReactNode;
}

/** Componente PriceProposalCard: precio que propone el profesional para un jardín XL, con el de referencia. */
export function PriceProposalCard({ agreement, title, message, children }: Props) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <Icon name="sparkle" size={20} color={color['text/accent']} />
        <AppText variant="Body/16 Strong" tone="primary" style={styles.flex} accessibilityRole="header">
          {title}
        </AppText>
      </View>
      <AppText variant="Body/14" tone="secondary">
        {message}
      </AppText>
      <View style={styles.line}>
        <View style={styles.flex}>
          <AppText variant="Caption/12" tone="secondary">
            Precio propuesto
          </AppText>
          <AppText variant="Heading/24" tone="primary">
            {formatUSD(agreement.proposedCents)}
          </AppText>
        </View>
        <View style={styles.ref}>
          <AppText variant="Caption/12" tone="secondary">
            Cotización de referencia
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            {formatUSD(agreement.referenceCents)}
          </AppText>
        </View>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 2, borderColor: color['border/accent'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  ref: { alignItems: 'flex-end' },
  actions: { gap: space.sm },
});
