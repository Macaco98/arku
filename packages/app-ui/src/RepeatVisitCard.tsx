import type { Booking, Provider } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { dayMonth } from './format';
import { PrimaryButton } from './PrimaryButton';
import { ProviderAvatar } from './ProviderAvatar';
import { providerName } from './ProviderCard';

interface Props {
  booking: Booking;
  provider: Provider;
  onRepeat: () => void;
  loading?: boolean;
}

/**
 * Componente RepeatVisitCard de Figma: «Repetir esta visita» en un toque.
 * Mismo jardín, mismo profesional y misma tarjeta; el cliente solo elige el día.
 */
export function RepeatVisitCard({ booking, provider, onRepeat, loading }: Props) {
  const name = providerName(provider);
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <ProviderAvatar provider={provider} size={48} />
        <View style={styles.flex}>
          <AppText variant="Body/16 Strong" tone="primary">
            {booking.snapshot.gardenName}
          </AppText>
          <AppText variant="Caption/12" tone="secondary">
            Con {name} · {dayMonth(booking.date)}
          </AppText>
        </View>
      </View>
      <AppText variant="Body/14" tone="secondary">
        Mismo jardín y mismo profesional. Solo eliges el día.
      </AppText>
      <PrimaryButton label={`Repetir con ${provider.firstName}`} onPress={onRepeat} loading={loading} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'], boxShadow: elevation[1] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
