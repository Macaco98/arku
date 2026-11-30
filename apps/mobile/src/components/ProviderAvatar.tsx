import type { Provider } from '@arku/domain';
import { color, radius } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

/**
 * Iniciales del profesional. Las fotos reales llegan cuando Arku las tome en la
 * verificación presencial; no se usan imágenes decorativas (doc maestro §3).
 */
export function ProviderAvatar({ provider, size = 48 }: { provider: Pick<Provider, 'firstName' | 'lastName' | 'verifiedAt'>; size?: number }) {
  const initials = `${provider.firstName.charAt(0)}${provider.lastName.charAt(0)}`.toUpperCase();
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.circle, { width: size, height: size }]}>
        <AppText variant={size >= 64 ? 'Heading/24' : 'Body/16 Strong'} tone="primary">
          {initials}
        </AppText>
      </View>
      {provider.verifiedAt ? (
        <View style={styles.badge}>
          <Icon name="check" size={10} color={color['text/on-brand']} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.full, backgroundColor: color['bg/brand-soft'], alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: radius.full,
    backgroundColor: color['action/primary'],
    borderWidth: 2,
    borderColor: color['bg/surface'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
