import type { AppNotification, NotificationKind } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { timeAgo } from './format';

const ICONS: Record<NotificationKind, { icon: IconName; tone: 'marca' | 'acento' | 'peligro' }> = {
  offer_new: { icon: 'sparkle', tone: 'acento' },
  offer_accepted: { icon: 'check', tone: 'marca' },
  offer_declined: { icon: 'alert', tone: 'peligro' },
  offer_timeout: { icon: 'clock', tone: 'peligro' },
  no_providers: { icon: 'alert', tone: 'peligro' },
  cancelled_by_customer: { icon: 'close', tone: 'peligro' },
  cancelled_by_provider: { icon: 'close', tone: 'peligro' },
  en_route: { icon: 'navigation', tone: 'acento' },
  arrived: { icon: 'home', tone: 'marca' },
  extra_proposed: { icon: 'plus', tone: 'acento' },
  extra_decided: { icon: 'check', tone: 'marca' },
  finished: { icon: 'leaf', tone: 'marca' },
  rated: { icon: 'star', tone: 'acento' },
  reschedule_proposed: { icon: 'calendar', tone: 'acento' },
  reschedule_accepted: { icon: 'calendar', tone: 'marca' },
  reschedule_declined: { icon: 'close', tone: 'peligro' },
  reschedule_expired: { icon: 'clock', tone: 'peligro' },
  price_proposed: { icon: 'sparkle', tone: 'acento' },
  price_decided: { icon: 'check', tone: 'marca' },
  cancelled_by_arku: { icon: 'alert', tone: 'peligro' },
  assigned_by_arku: { icon: 'calendar', tone: 'marca' },
  issue_resolved: { icon: 'check', tone: 'marca' },
  redo_assigned: { icon: 'shield', tone: 'marca' },
  maintenance_reminder: { icon: 'leaf', tone: 'acento' },
  payout_sent: { icon: 'card', tone: 'marca' },
};

const TONES = {
  marca: { bg: color['bg/brand-soft'], fg: color['text/brand'] },
  acento: { bg: color['bg/accent-soft'], fg: color['text/accent'] },
  peligro: { bg: color['bg/danger-soft'], fg: color['text/danger'] },
};

/** Componente NotificationItem: un aviso dentro de la app, con punto si no se ha leído. */
export function NotificationItem({ item, now, onPress }: { item: AppNotification; now: number; onPress?: () => void }) {
  const { icon, tone } = ICONS[item.kind];
  const t = TONES[tone];
  const unread = !item.readAt;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${unread ? 'Sin leer. ' : ''}${item.title}. ${item.body}. ${timeAgo(item.createdAt, now)}`}
      style={({ pressed }) => [styles.row, unread && styles.unread, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.icon, { backgroundColor: t.bg }]}>
        <Icon name={icon} size={20} color={t.fg} />
      </View>
      <View style={styles.texts}>
        <View style={styles.top}>
          <AppText variant="Label/14" tone="primary" style={styles.flex}>
            {item.title}
          </AppText>
          <AppText variant="Caption/12" tone="secondary">
            {timeAgo(item.createdAt, now)}
          </AppText>
        </View>
        <AppText variant="Body/14" tone="secondary">
          {item.body}
        </AppText>
      </View>
      {unread ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg, alignItems: 'flex-start' },
  unread: { backgroundColor: color['bg/surface'] },
  icon: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', gap: space.sm, alignItems: 'baseline' },
  flex: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: color['bg/accent'], marginTop: 6 },
});
