import { formatUSD, type Invoice } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

type Amounts = Pick<Invoice, 'lines' | 'discountCents' | 'subtotalCents' | 'ivaCents' | 'ivaPercent' | 'totalCents'>;

/** Detalle de una factura: cada línea sin IVA, descuento, subtotal, IVA y total cobrado. */
export function InvoiceSummary({ invoice }: { invoice: Amounts }) {
  return (
    <View style={styles.card}>
      {invoice.lines.map((l) => (
        <Line key={l.description} label={l.description} value={formatUSD(l.unitCents)} />
      ))}
      {invoice.discountCents ? <Line label="Descuento" value={`−${formatUSD(invoice.discountCents)}`} /> : null}
      <View style={styles.divider} />
      <Line label="Subtotal sin IVA" value={formatUSD(invoice.subtotalCents)} />
      <Line label={`IVA ${invoice.ivaPercent} %`} value={formatUSD(invoice.ivaCents)} />
      <View style={styles.divider} />
      <Line label="Total" value={formatUSD(invoice.totalCents)} strong />
    </View>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.line}>
      <AppText variant={strong ? 'Body/16 Strong' : 'Body/14'} tone={strong ? 'primary' : 'body'} style={styles.label}>
        {label}
      </AppText>
      <AppText variant={strong ? 'Title/20' : 'Body/14'} tone="primary">
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  label: { flex: 1 },
  divider: { height: 1, backgroundColor: color['border/default'] },
});
