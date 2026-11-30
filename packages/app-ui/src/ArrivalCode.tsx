import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Código de llegada: el cliente se lo da al profesional en persona para que empiece. */
export function ArrivalCode({ code, name, highlight }: { code: string; name: string; highlight?: boolean }) {
  return (
    <View style={[styles.card, highlight && styles.highlight]}>
      <View style={styles.head}>
        <Icon name="key" size={20} color={color['text/brand']} />
        <AppText variant="Label/14" tone="primary">
          Tu código de llegada
        </AppText>
      </View>
      <View style={styles.digits} accessibilityLabel={`Código ${code.split('').join(' ')}`}>
        {code.split('').map((d, i) => (
          <View key={i} style={styles.digit}>
            <AppText variant="Heading/24" tone="primary">
              {d}
            </AppText>
          </View>
        ))}
      </View>
      <AppText variant="Caption/12" tone="secondary">
        {highlight
          ? `Díselo a ${name} en persona. Sin el código no puede empezar.`
          : `Dáselo a ${name} en persona cuando llegue. Así sabes que es la persona correcta.`}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  highlight: { borderColor: color['border/accent'], borderWidth: 2, backgroundColor: color['bg/accent-soft'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  digits: { flexDirection: 'row', gap: space.sm },
  digit: { width: 48, height: 56, borderRadius: radius.md, backgroundColor: color['bg/subtle'], borderWidth: 1, borderColor: color['border/default'], alignItems: 'center', justifyContent: 'center' },
});
