import type { Review } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { shortDate } from '../services/format';
import { AppText } from './AppText';
import { StarRow } from './RatingStars';

/** Reseña de un cliente que recibió el servicio. */
export function ReviewCard({ review }: { review: Review }) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <AppText variant="Label/14" tone="primary">
          {review.authorName}
        </AppText>
        <AppText variant="Caption/12" tone="secondary">
          {shortDate(review.createdAt)}
        </AppText>
      </View>
      <StarRow value={review.rating} />
      {review.comment ? (
        <AppText variant="Body/14" tone="body">
          {review.comment}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs, padding: space.md, borderRadius: radius.md, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
