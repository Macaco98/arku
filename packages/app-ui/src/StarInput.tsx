import { color, space, touchMin } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

export const RATING_LABELS = ['', 'Muy malo', 'Malo', 'Regular', 'Bueno', 'Excelente'] as const;

/** Elegir de 1 a 5 estrellas. */
export function StarInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Calificación">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === n }}
            accessibilityLabel={`${n} ${n === 1 ? 'estrella' : 'estrellas'}, ${RATING_LABELS[n]}`}
            style={styles.star}
            hitSlop={4}
          >
            <Icon name="star" size={40} color={n <= value ? color['bg/accent'] : color['border/default']} filled={n <= value} />
          </Pressable>
        ))}
      </View>
      <AppText variant="Label/14" tone={value ? 'primary' : 'secondary'}>
        {value ? RATING_LABELS[value] : 'Toca una estrella'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row', gap: space.xs },
  star: { minWidth: touchMin, minHeight: touchMin, alignItems: 'center', justifyContent: 'center' },
});
