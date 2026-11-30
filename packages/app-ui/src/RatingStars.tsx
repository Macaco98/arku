import type { RatingSummary } from '@arku/domain';
import { color, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';

const decimal = (n: number) => n.toFixed(1).replace('.', ',');

/** ★ 4,8 · 32 reseñas. Con menos de 3 reseñas muestra «Nuevo en Arku». */
export function RatingStars({ rating, large = false }: { rating: RatingSummary; large?: boolean }) {
  if (!rating.showStars) return <Chip label="Nuevo en Arku" tone="acento" icon="sparkle" />;
  const label = `${rating.count} ${rating.count === 1 ? 'reseña' : 'reseñas'}`;
  return (
    <View style={styles.row} accessibilityLabel={`${decimal(rating.average)} de 5 estrellas, ${label}`}>
      <Icon name="star" size={large ? 18 : 14} color={color['bg/accent']} filled />
      <AppText variant={large ? 'Body/16 Strong' : 'Label/14'} tone="primary">
        {decimal(rating.average)}
      </AppText>
      <AppText variant="Caption/12" tone="secondary">
        · {label}
      </AppText>
    </View>
  );
}

/** Cinco estrellas de una reseña. */
export function StarRow({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={styles.row} accessibilityLabel={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={size} color={i <= value ? color['bg/accent'] : color['border/default']} filled />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
