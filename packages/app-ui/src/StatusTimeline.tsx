import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

const STEPS = ['Confirmada', 'En camino', 'Llegó', 'Trabajando', 'Terminado'] as const;

/** Componente StatusTimeline de Figma: Confirmada → En camino → Llegó → Trabajando → Terminado. */
export function StatusTimeline({ current }: { current: number }) {
  return (
    <View style={styles.timeline} accessibilityLabel={`Estado: ${STEPS[current]}`}>
      {STEPS.map((label, i) => {
        const done = i <= current;
        return (
          <View key={label} style={styles.step}>
            <View style={styles.track}>
              <View style={[styles.bar, i === 0 && styles.hidden, { backgroundColor: done ? color['action/primary'] : color['border/default'] }]} />
              <View style={[styles.dot, done && styles.dotDone]}>{done ? <Icon name="check" size={12} color={color['text/on-brand']} /> : null}</View>
              <View style={[styles.bar, i === STEPS.length - 1 && styles.hidden, { backgroundColor: i < current ? color['action/primary'] : color['border/default'] }]} />
            </View>
            <AppText variant="Caption/12" tone={done ? 'primary' : 'secondary'} style={styles.center}>
              {label}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  timeline: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: space.xs },
  track: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  bar: { flex: 1, height: 2 },
  hidden: { opacity: 0 },
  center: { textAlign: 'center' },
  dot: { width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, borderColor: color['border/default'], backgroundColor: color['bg/surface'], alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: color['action/primary'], borderColor: color['action/primary'] },
});
