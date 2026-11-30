import type { Booking, Provider } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { ProviderAvatar } from './ProviderAvatar';

/** Aviso en Inicio para calificar una visita terminada. El cliente no confirma nada: solo califica. */
export function RatingPrompt({ booking, provider, onRate, onDismiss }: { booking: Booking; provider: Provider; onRate: () => void; onDismiss: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <ProviderAvatar provider={provider} size={48} />
        <View style={styles.flex}>
          <AppText variant="Body/16 Strong" tone="primary">
            ¿Cómo te fue con {provider.firstName}?
          </AppText>
          <AppText variant="Caption/12" tone="secondary">
            {booking.snapshot.gardenName} · servicio terminado
          </AppText>
        </View>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Ahora no" hitSlop={12} style={styles.close}>
          <Icon name="close" size={20} color={color['text/secondary']} />
        </Pressable>
      </View>
      <Pressable onPress={onRate} accessibilityRole="button" accessibilityLabel={`Calificar a ${provider.firstName}`} style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Icon key={n} name="star" size={32} color={color['border/default']} />
        ))}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 2, borderColor: color['border/accent'], backgroundColor: color['bg/surface'], boxShadow: elevation[2] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  close: { padding: space.xs },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
});
