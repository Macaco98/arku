import { formatUSD, providerPriceFromClient, type PriceAgreement } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props {
  agreement: PriceAgreement;
  title: string;
  message: string;
  /** «pro»: muestra lo que recibe el profesional, nunca el precio al cliente. */
  side?: 'cliente' | 'pro';
  /** Botones para responder; sin ellos, la tarjeta solo informa. */
  children?: ReactNode;
}

/** Componente PriceProposalCard: precio que propone el profesional para un jardín XL, con el de referencia. */
export function PriceProposalCard({ agreement, title, message, side = 'cliente', children }: Props) {
  const proposed = side === 'pro' ? (agreement.proposedProviderCents ?? providerPriceFromClient(agreement.proposedCents)) : agreement.proposedCents;
  const reference = side === 'pro' ? (agreement.referenceProviderCents ?? providerPriceFromClient(agreement.referenceCents)) : agreement.referenceCents;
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
            {side === 'pro' ? 'Tu precio' : 'Precio propuesto'}
          </AppText>
          <AppText variant="Heading/24" tone="primary">
            {formatUSD(proposed)}
          </AppText>
        </View>
        <View style={styles.ref}>
          <AppText variant="Caption/12" tone="secondary">
            Referencia
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            {formatUSD(reference)}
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
