import type { NotificationTone } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

/** Mismo vocabulario que los avisos: éxito, advertencia, error e info. */
const TONES: Record<NotificationTone, { bg: string; border: string; circle: string; icon: string }> = {
  success: { bg: color['bg/success-soft'], border: color['border/success'], circle: color['action/primary'], icon: color['text/on-brand'] },
  warning: { bg: color['bg/accent-soft'], border: color['border/accent'], circle: color['bg/accent'], icon: color['text/accent-strong'] },
  error: { bg: color['bg/danger-soft'], border: color['border/danger'], circle: color['text/danger'], icon: color['text/on-brand'] },
  info: { bg: color['bg/surface'], border: color['border/default'], circle: color['action/primary'], icon: color['text/on-brand'] },
};

/**
 * Componente StatusHero: cabecera del estado de una reserva. El tono dice si todo va bien (éxito),
 * si el cliente tiene que responder (advertencia) o si algo no se pudo (error).
 */
export function StatusHero({ tone, icon, title, text, children }: { tone: NotificationTone; icon: IconName; title: string; text: string; children?: ReactNode }) {
  const t = TONES[tone];
  return (
    <View style={[styles.hero, { backgroundColor: t.bg, borderColor: t.border }]}>
      <View style={[styles.icon, { backgroundColor: t.circle }]}>
        <Icon name={icon} size={28} color={t.icon} />
      </View>
      <AppText variant="Title/20" tone="primary" accessibilityRole="header" style={styles.center} accessibilityLiveRegion="polite">
        {title}
      </AppText>
      <AppText variant="Body/14" tone="secondary" style={styles.center}>
        {text}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, padding: space.xl, borderRadius: radius.xl, borderWidth: 1 },
  icon: { width: 56, height: 56, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
