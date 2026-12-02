import { notificationAction, notificationTone, type AppNotification, type NotificationKind, type NotificationTone } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { timeAgo } from './format';

/** Ícono para los avisos informativos; éxito, advertencia y error usan siempre el mismo ícono de su tono. */
const INFO_ICONS: Partial<Record<NotificationKind, IconName>> = {
  offer_new: 'sparkle',
  en_route: 'navigation',
  arrived: 'home',
  assigned_by_arku: 'calendar',
  redo_assigned: 'shield',
  maintenance_reminder: 'leaf',
};

/** Mismos tonos que StatusBanner: Éxito · Advertencia · Error · Info. */
const TONES: Record<NotificationTone, { icon: IconName; bg: string; fg: string; a11y: string }> = {
  success: { icon: 'check', bg: color['bg/success-soft'], fg: color['text/success'], a11y: 'Listo' },
  warning: { icon: 'alert', bg: color['bg/accent-soft'], fg: color['text/accent'], a11y: 'Necesita tu respuesta' },
  error: { icon: 'close', bg: color['bg/danger-soft'], fg: color['text/danger'], a11y: 'No se pudo' },
  info: { icon: 'info', bg: color['bg/subtle'], fg: color['text/secondary'], a11y: 'Aviso' },
};

/**
 * Componente NotificationItem: un aviso dentro de la app. El color y el ícono dicen si salió bien,
 * si hay que responder o si algo no se pudo; el enlace del pie dice a dónde lleva.
 */
export function NotificationItem({ item, now, onPress }: { item: AppNotification; now: number; onPress?: () => void }) {
  const action = notificationAction(item);
  const tone = notificationTone(item);
  const t = TONES[tone];
  const icon = tone === 'info' ? (INFO_ICONS[item.kind] ?? t.icon) : t.icon;
  const unread = !item.readAt;
  const link = onPress ? action?.label : undefined;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${unread ? 'Sin leer. ' : ''}${t.a11y}. ${item.title}. ${item.body}. ${timeAgo(item.createdAt, now)}`}
      accessibilityHint={link}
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
          {unread ? <View style={styles.dot} /> : null}
        </View>
        <AppText variant="Body/14" tone="secondary">
          {item.body}
        </AppText>
        {link ? (
          <View style={styles.link}>
            <AppText variant="Label/14" tone="brand">
              {link}
            </AppText>
            <Icon name="chevron-right" size={16} color={color['text/brand']} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg, alignItems: 'flex-start' },
  unread: { backgroundColor: color['bg/surface'] },
  icon: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', gap: space.sm, alignItems: 'baseline' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: space.xs },
  flex: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: color['bg/brand'], alignSelf: 'center' },
});
