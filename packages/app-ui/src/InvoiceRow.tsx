import { formatUSD, type Invoice } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';

/** Fila de «Mis facturas»: número, jardín y fecha, total y si ya llegó al correo. */
export function InvoiceRow({ invoice, date, onPress, divider }: { invoice: Pick<Invoice, 'number' | 'gardenName' | 'totalCents' | 'emailedTo'>; date: string; onPress: () => void; divider?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Factura ${invoice.number}, ${invoice.gardenName}, ${date}, ${formatUSD(invoice.totalCents)}`}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Icon name="receipt" size={20} color={color['text/brand']} />
      </View>
      <View style={styles.texts}>
        <AppText variant="Body/16 Strong" tone="primary">
          {invoice.gardenName}
        </AppText>
        <AppText variant="Caption/12" tone="secondary">
          {date}
        </AppText>
        <AppText variant="Caption/12" tone="secondary">
          N.º {invoice.number}
        </AppText>
        <Chip label={invoice.emailedTo ? 'Enviada a tu correo' : 'Sin enviar'} tone={invoice.emailedTo ? 'exito' : 'neutro'} />
      </View>
      <AppText variant="Body/16 Strong" tone="primary">
        {formatUSD(invoice.totalCents)}
      </AppText>
      <Icon name="chevron-right" size={20} color={color['text/secondary']} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 44 },
  divider: { borderTopWidth: 1, borderTopColor: color['border/default'] },
  pressed: { backgroundColor: color['bg/subtle'] },
  icon: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color['bg/brand-soft'] },
  texts: { flex: 1, gap: 2, alignItems: 'flex-start' },
});
