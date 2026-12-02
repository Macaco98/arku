import type { SeasonTip } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Componente SeasonTipCard de Figma: consejo de cuidado según la temporada (Inicio). */
export function SeasonTipCard({ tip }: { tip: SeasonTip }) {
  return (
    <View style={styles.card} accessible accessibilityLabel={`Consejo de temporada. ${tip.title}. ${tip.text}`}>
      <View style={styles.icon}>
        <Icon name="sparkle" size={20} color={color['text/brand']} />
      </View>
      <View style={styles.flex}>
        <AppText variant="Caption/12" tone="secondary">
          Consejo de temporada
        </AppText>
        <AppText variant="Body/16 Strong" tone="primary">
          {tip.title}
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          {tip.text}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space.xs },
  card: { flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/subtle'] },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: color['bg/brand-soft'], alignItems: 'center', justifyContent: 'center' },
});
