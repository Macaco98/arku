import type { ProviderCard as Card } from '@arku/domain';
import { color, elevation, radius, space, touchMin } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { dayMonth } from './format';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { ProviderAvatar } from './ProviderAvatar';
import { RadioMark } from './RadioMark';
import { RatingStars } from './RatingStars';

export function providerName(p: { firstName: string; lastName: string }) {
  return `${p.firstName} ${p.lastName}`;
}

export function experienceLabel(p: { jobsCompleted: number; yearsExperience: number }) {
  const jobs = `${p.jobsCompleted} ${p.jobsCompleted === 1 ? 'trabajo' : 'trabajos'} con Arku`;
  return `${jobs} · ${p.yearsExperience} ${p.yearsExperience === 1 ? 'año' : 'años'} de experiencia`;
}

interface Props {
  card: Card;
  /** Con `selected`, la tarjeta es una opción de radio (C11). */
  selected?: boolean;
  onPress: () => void;
  onProfile?: () => void;
}

/** Componente ProviderCard: profesional con calificación, verificación y «Ya vino a tu casa». */
export function ProviderCard({ card, selected, onPress, onProfile }: Props) {
  const { provider, rating, servedHere, lastVisitDate, favorite } = card;
  const selectable = selected !== undefined;
  return (
    <View
      style={[
        styles.card,
        selected ? { backgroundColor: color['bg/brand-soft'], borderColor: color['action/primary'], borderWidth: 2 } : null,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole={selectable ? 'radio' : 'button'}
        accessibilityState={selectable ? { selected, checked: selected } : undefined}
        accessibilityLabel={`${providerName(provider)}. ${favorite ? 'Favorito. ' : ''}${servedHere ? 'Ya vino a tu casa. ' : ''}${experienceLabel(provider)}`}
        style={styles.main}
      >
        <ProviderAvatar provider={provider} />
        <View style={styles.texts}>
          <AppText variant="Body/16 Strong" tone="primary">
            {providerName(provider)}
          </AppText>
          <RatingStars rating={rating} />
          <AppText variant="Caption/12" tone="secondary">
            {experienceLabel(provider)}
          </AppText>
          <View style={styles.chips}>
            {favorite ? <Chip label="Favorito" tone="marca" icon="heart" /> : null}
            {servedHere ? <Chip label={lastVisitDate ? `Ya vino a tu casa · ${dayMonth(lastVisitDate)}` : 'Ya vino a tu casa'} tone="marca" icon="home" /> : null}
            {provider.verifiedAt ? <Chip label="Validado por Arku" tone="exito" icon="check" /> : null}
          </View>
        </View>
        {selectable ? <RadioMark selected={!!selected} /> : <Icon name="chevron-right" size={20} color={color['text/secondary']} />}
      </Pressable>
      {onProfile ? (
        <Pressable onPress={onProfile} accessibilityRole="link" style={styles.profile} hitSlop={4}>
          <AppText variant="Label/14" tone="brand">
            Ver perfil y reseñas
          </AppText>
          <Icon name="chevron-right" size={16} color={color['text/brand']} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Opción «Arku elige por mí» (C10). */
export function ArkuChoiceCard({ selected, onPress, hint }: { selected: boolean; onPress: () => void; hint?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      style={[styles.card, styles.main, selected ? { backgroundColor: color['bg/brand-soft'], borderColor: color['action/primary'], borderWidth: 2 } : null]}
    >
      <View style={styles.arkuIcon}>
        <Icon name="sparkle" size={24} color={color['text/on-brand']} />
      </View>
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <AppText variant="Body/16 Strong" tone="primary">
            Arku elige por mí
          </AppText>
          <Chip label="Recomendado" tone="acento" />
        </View>
        <AppText variant="Caption/12" tone="secondary">
          {hint ?? 'Te asignamos al profesional disponible mejor calificado. Si alguien ya vino a tu casa, lo priorizamos.'}
        </AppText>
      </View>
      <RadioMark selected={selected} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
    boxShadow: elevation[1],
    overflow: 'hidden',
  },
  main: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  texts: { flex: 1, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: 2 },
  profile: {
    minHeight: touchMin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    borderTopWidth: 1,
    borderTopColor: color['border/default'],
  },
  arkuIcon: { width: 48, height: 48, borderRadius: radius.full, backgroundColor: color['action/primary'], alignItems: 'center', justifyContent: 'center' },
});
