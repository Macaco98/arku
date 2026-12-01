import { formatUSD, SIZE_BAND_LABELS, type Quote } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Chip } from './Chip';

/**
 * Componente PriceSummary de Figma: Automática y Lista.
 * Solo el precio garantizado, sin desglose (Bernardo, 2026-11-30): es el mismo con cualquier profesional.
 * XL muestra un precio «desde»: el profesional propone el precio final al ver el jardín y el cliente lo acepta antes de empezar.
 */
export function PriceSummary({ quote }: { quote: Quote }) {
  const price = quote.price;
  if (!price) return null;
  const size = quote.snapshot.sizeBand;
  const reviewed = quote.route === 'manual_review';
  const from = size === 'XL';
  const range = SIZE_BAND_LABELS[size];
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Chip tone="salvia" icon="shield" label={from ? 'Precio de referencia' : reviewed ? 'Revisada por Arku' : 'Precio garantizado'} />
        {price.isDemo ? <Chip tone="demo" label="DEMO" /> : null}
      </View>
      <View style={styles.amount}>
        <AppText variant="Display/32" tone="on-brand">
          {from ? `Desde ${formatUSD(price.baseCents)}` : formatUSD(price.baseCents)}
        </AppText>
        <AppText variant="Body/14" tone="on-brand" style={styles.soft}>
          por visita · Tamaño {size} ({range.charAt(0).toLowerCase()}
          {range.slice(1)})
        </AppText>
      </View>
      <AppText variant="Caption/12" tone="on-brand" style={styles.note}>
        {price.isDemo ? 'Precio de demostración. ' : ''}
        {from
          ? 'Por su tamaño, el profesional te propone el precio final al ver tu jardín. Tú lo aceptas antes de que empiece.'
          : 'Es el mismo con cualquier profesional y se mantiene para el alcance descrito.'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.lg, padding: space.xl, borderRadius: radius.xl, backgroundColor: color['bg/brand'], boxShadow: elevation[2] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amount: { gap: 2 },
  soft: { opacity: 0.85 },
  note: { opacity: 0.7 },
});
