import { color, radius, space, touchMin } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

interface PromoProps {
  variant: 'promo';
  title: string;
  message: string;
  onPress: () => void;
}

interface CodeProps {
  variant: 'code';
  code: string;
  message: string;
  onShare: () => void;
  onCopy?: () => void;
  copyLabel?: string;
}

/**
 * Componente ReferralCard de Figma: «Invita a un vecino». `promo` es la tarjeta corta de Inicio que
 * abre la pantalla; `code` muestra el código con los botones para compartir y copiar.
 */
export function ReferralCard(props: PromoProps | CodeProps) {
  if (props.variant === 'promo') {
    return (
      <Pressable
        onPress={props.onPress}
        accessibilityRole="button"
        accessibilityLabel={`${props.title}. ${props.message}`}
        style={({ pressed }) => [styles.promo, pressed && styles.pressed]}
      >
        <View style={styles.icon}>
          <Icon name="gift" size={20} color={color['text/accent-strong']} />
        </View>
        <View style={styles.flex}>
          <AppText variant="Body/16 Strong" tone="primary">
            {props.title}
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            {props.message}
          </AppText>
        </View>
        <Icon name="chevron-right" size={20} color={color['text/secondary']} />
      </Pressable>
    );
  }
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.icon}>
          <Icon name="gift" size={20} color={color['text/accent-strong']} />
        </View>
        <AppText variant="Body/14" tone="body" style={styles.flex}>
          {props.message}
        </AppText>
      </View>
      <View style={styles.code} accessible accessibilityLabel={`Tu código: ${props.code.split('').join(' ')}`}>
        <AppText variant="Caption/12" tone="secondary">
          Tu código
        </AppText>
        <AppText variant="Heading/24" tone="primary" style={styles.codeText}>
          {props.code}
        </AppText>
      </View>
      <PrimaryButton label="Compartir invitación" onPress={props.onShare} />
      {props.onCopy ? <SecondaryButton tipo="Texto" label={props.copyLabel ?? 'Copiar código'} onPress={props.onCopy} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space.xs },
  promo: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchMin, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/accent'], backgroundColor: color['bg/accent-soft'] },
  pressed: { opacity: 0.85 },
  card: { gap: space.lg, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/accent'], backgroundColor: color['bg/accent-soft'] },
  top: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: color['bg/surface'], alignItems: 'center', justifyContent: 'center' },
  code: { alignItems: 'center', gap: space.xs, paddingVertical: space.md, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: color['border/accent'], backgroundColor: color['bg/surface'] },
  codeText: { letterSpacing: 2 },
});
