import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { SecondaryButton } from './SecondaryButton';

interface Props {
  title?: string;
  message: string;
  actionLabel?: string;
  onPress: () => void;
}

/** Componente SupportCard de Figma: contacto con el equipo de Arku por WhatsApp. */
export function SupportCard({ title = '¿Necesitas ayuda?', message, actionLabel = 'Escríbenos por WhatsApp', onPress }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.icon}>
          <Icon name="chat" size={20} color={color['text/brand']} />
        </View>
        <View style={styles.flex}>
          <AppText variant="Body/16 Strong" tone="primary">
            {title}
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            {message}
          </AppText>
        </View>
      </View>
      <SecondaryButton label={actionLabel} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space.xs },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  top: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: color['bg/brand-soft'], alignItems: 'center', justifyContent: 'center' },
});
