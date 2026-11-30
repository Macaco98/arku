import { color, radius, space, text, touchMin } from '@arku/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { Logo } from './Logo';

interface Props {
  /** Iniciales del cliente para el avatar. */
  initials: string;
  onAvatarPress: () => void;
  /** Etiqueta junto al logo, p. ej. "Pro" en Arku Pro. */
  badge?: string;
  /** Campana de notificaciones con el número de avisos sin leer. */
  onBellPress?: () => void;
  unread?: number;
}

/** Componente AppHeader de Figma, Tipo=Inicio: logo y avatar. */
export function AppHeader({ initials, onAvatarPress, badge, onBellPress, unread = 0 }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <View style={styles.brand}>
          <Logo height={28} />
          {badge ? <Chip label={badge} tone="demo" /> : null}
        </View>
        <View style={styles.actions}>
        {onBellPress ? (
          <Pressable
            onPress={onBellPress}
            accessibilityRole="button"
            accessibilityLabel={unread ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'}
            style={({ pressed }) => [styles.bell, pressed && { opacity: 0.7 }]}
          >
            <Icon name="bell" size={24} color={color['text/primary']} />
            {unread ? (
              <View style={styles.count}>
                <Text style={[text['Caption/12'], styles.countText]}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
        <Pressable
          onPress={onAvatarPress}
          accessibilityRole="button"
          accessibilityLabel="Ir a tu perfil"
          style={({ pressed }) => [styles.avatar, pressed && { opacity: 0.8 }]}
        >
          <Text style={[text['Label/14'], { color: color['text/primary'] }]}>{initials}</Text>
        </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: color['bg/canvas'] },
  row: { height: 56, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  bell: { width: touchMin, height: touchMin, alignItems: 'center', justifyContent: 'center' },
  count: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    backgroundColor: color['bg/accent'],
    borderWidth: 2,
    borderColor: color['bg/canvas'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: color['text/accent-strong'], fontSize: 10, lineHeight: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  avatar: {
    width: touchMin,
    height: touchMin,
    borderRadius: radius.full,
    backgroundColor: color['bg/brand-soft'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
