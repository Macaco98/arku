import { color, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

/** Fila de detalle con ícono, etiqueta y valor (Arku Pro › oferta y trabajo). */
export function DetailRow({ icon, label, value, note }: { icon: IconName; label: string; value: string; note?: string }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={20} color={color['text/brand']} />
      <View style={styles.texts}>
        <AppText variant="Caption/12" tone="secondary">
          {label}
        </AppText>
        <AppText variant="Body/16" tone="primary">
          {value}
        </AppText>
        {note ? (
          <AppText variant="Body/14" tone="secondary">
            {note}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  texts: { flex: 1, gap: 2 },
});
