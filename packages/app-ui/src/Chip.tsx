import { color, radius, space, text } from '@arku/ui';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './Icon';

const TONES = {
  marca: { bg: color['bg/brand-soft'], fg: color['text/primary'] },
  /** Validado o salió bien; va con ícono check. */
  exito: { bg: color['bg/success-soft'], fg: color['text/success'] },
  neutro: { bg: color['bg/subtle'], fg: color['text/secondary'] },
  /** Advertencia: hay que responder algo; va con ícono alert. */
  acento: { bg: color['bg/accent-soft'], fg: color['text/accent'] },
  /** Error: algo no se pudo; va con ícono close. */
  peligro: { bg: color['bg/danger-soft'], fg: color['text/danger'] },
  /** Sobre el fondo verde oscuro de PriceSummary. */
  salvia: { bg: color['bg/sage'], fg: color['text/primary'] },
  demo: { bg: color['bg/accent'], fg: color['text/accent-strong'] },
} as const;

/** Etiqueta pequeña (tamaño, número de fotos, "Precio garantizado"). Con ícono para estados: check, advertencia o error. */
export type ChipTone = keyof typeof TONES;

export function Chip({ label, tone = 'neutro', icon }: { label: string; tone?: ChipTone; icon?: IconName }) {
  const t = TONES[tone];
  return (
    <View style={[styles.chip, icon && styles.withIcon, { backgroundColor: t.bg }]}>
      {icon ? <Icon name={icon} size={14} color={t.fg} /> : null}
      <Text style={[text['Caption/12'], { color: t.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  withIcon: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, paddingVertical: space.xs },
});
