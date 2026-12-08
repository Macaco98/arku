import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface PromiseItem {
  icon: IconName;
  title: string;
  text: string;
}

/**
 * Componente PromiseCard de Figma: lo que Arku garantiza al cliente, como «Bien hecho o lo volvemos a
 * hacer» y la protección por daños. Una o varias promesas en la misma tarjeta.
 */
export function PromiseCard({ items }: { items: PromiseItem[] }) {
  return (
    <View style={styles.card}>
      {items.map((p, i) => (
        <View key={p.title} style={[styles.row, i > 0 && styles.divider]} accessible accessibilityLabel={`${p.title}. ${p.text}`}>
          <View style={styles.icon}>
            <Icon name={p.icon} size={20} color={color['text/brand']} />
          </View>
          <View style={styles.flex}>
            <AppText variant="Body/16 Strong" tone="primary">
              {p.title}
            </AppText>
            <AppText variant="Body/14" tone="secondary">
              {p.text}
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', paddingVertical: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: color['border/default'] },
  flex: { flex: 1, gap: space.xs },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: color['bg/brand-soft'], alignItems: 'center', justifyContent: 'center' },
});
