import { formatUSD, type ProviderEarnings } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { monthLabel } from './format';

/** Componente EarningsCard de Arku Pro: lo que gana en un mes, con su parte de jardines, extras y propinas. */
export function EarningsCard({ earnings, current }: { earnings: Pick<ProviderEarnings, 'month' | 'totalCents' | 'workCents' | 'extrasCents' | 'tipsCents' | 'jobs'>; current?: boolean }) {
  const count = earnings.jobs.length;
  return (
    <View style={styles.card} accessibilityLabel={`${current ? 'Este mes' : monthLabel(earnings.month)} ganaste ${formatUSD(earnings.totalCents)} por ${count} ${count === 1 ? 'trabajo' : 'trabajos'}`}>
      <AppText variant="Label/14" tone="on-brand" style={styles.soft}>
        {current ? `Este mes · ${monthLabel(earnings.month)}` : monthLabel(earnings.month)}
      </AppText>
      <AppText variant="Display/32" tone="on-brand">
        {formatUSD(earnings.totalCents)}
      </AppText>
      <AppText variant="Body/14" tone="on-brand" style={styles.soft}>
        {count} {count === 1 ? 'jardín terminado' : 'jardines terminados'}
      </AppText>
      <View style={styles.rows}>
        <Row label="Jardines" value={earnings.workCents} />
        <Row label="Extras aprobados (tu 90 %)" value={earnings.extrasCents} />
        <Row label="Propinas (100 % tuyas)" value={earnings.tipsCents} />
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.row}>
      <AppText variant="Body/14" tone="on-brand" style={[styles.flex, styles.soft]}>
        {label}
      </AppText>
      <AppText variant="Label/14" tone="on-brand">
        {formatUSD(value)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/brand'] },
  soft: { opacity: 0.85 },
  rows: { gap: space.xs, marginTop: space.sm, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color['text/on-brand'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
