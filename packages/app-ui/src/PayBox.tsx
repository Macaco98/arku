import { DEMO_PROVIDER_SHARE_PERCENT, formatUSD, type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Chip } from './Chip';

/** Componente PayBox de Arku Pro: lo que gana el profesional por el trabajo. DEMO: parte fija del precio hasta tener tarifas reales. */
export function PayBox({ job }: { job: ProviderJob }) {
  const tip = job.booking.tipCents ?? 0;
  return (
    <View style={styles.box} accessibilityLabel={`Ganas ${formatUSD(job.payCents)} por este trabajo`}>
      <View style={styles.flex}>
        <AppText variant="Label/14" tone="on-brand">
          Ganas por este trabajo
        </AppText>
        <AppText variant="Caption/12" tone="on-brand" style={styles.soft}>
          {tip ? `Incluye ${formatUSD(tip)} de propina. ` : ''}Arku te paga cada mes por los jardines que hiciste.
        </AppText>
      </View>
      <View style={styles.amount}>
        <AppText variant="Heading/24" tone="on-brand">
          {formatUSD(job.payCents)}
        </AppText>
        <Chip label={`DEMO · ${DEMO_PROVIDER_SHARE_PERCENT} %`} tone="demo" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/brand'] },
  flex: { flex: 1, gap: 2 },
  soft: { opacity: 0.85 },
  amount: { alignItems: 'flex-end', gap: space.xs },
});
