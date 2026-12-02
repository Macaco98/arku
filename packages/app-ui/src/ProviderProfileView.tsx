import { isFullyVerified, VERIFICATION_CHECKS, VERIFICATION_ORDER, type ProviderProfile } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { dayMonth, shortDate } from './format';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { ProviderAvatar } from './ProviderAvatar';
import { providerName } from './ProviderCard';
import { RatingStars } from './RatingStars';
import { ReviewCard } from './ReviewCard';

interface Props {
  profile: ProviderProfile;
  /** Con esto aparece el botón de favorito. */
  onToggleFavorite?: () => void;
}

/** C12 · Perfil del profesional: verificación, experiencia, presentación y reseñas. */
export function ProviderProfileView({ profile, onToggleFavorite }: Props) {
  const { provider, rating, reviews, servedHere, lastVisitDate, favorite } = profile;
  const verified = !!provider.verifiedAt && isFullyVerified(provider);
  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <ProviderAvatar provider={provider} size={72} />
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header" style={styles.center}>
          {providerName(provider)}
        </AppText>
        <RatingStars rating={rating} large />
        {verified ? (
          <View style={styles.verified}>
            <Icon name="check" size={16} color={color['text/success']} />
            <AppText variant="Caption/12" tone="success">
              Validado por Arku · {shortDate(provider.verifiedAt!)}
            </AppText>
          </View>
        ) : null}
        {onToggleFavorite ? (
          <Pressable
            onPress={onToggleFavorite}
            accessibilityRole="switch"
            accessibilityState={{ checked: !!favorite }}
            accessibilityLabel="Favorito"
            hitSlop={8}
            style={[styles.favorite, favorite && styles.favoriteOn]}
          >
            <Icon name="heart" size={18} color={color[favorite ? 'text/on-brand' : 'text/brand']} filled={favorite} />
            <AppText variant="Label/14" tone={favorite ? 'on-brand' : 'brand'}>
              {favorite ? 'En tus favoritos' : 'Agregar a favoritos'}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {lastVisitDate ? (
        <View style={styles.visited}>
          <Icon name="home" size={20} color={color['text/primary']} />
          <AppText variant="Label/14" tone="primary" style={styles.flex}>
            {servedHere ? `Ya vino a tu casa. Última visita: ${dayMonth(lastVisitDate)}` : `Ya te atendió. Última visita: ${dayMonth(lastVisitDate)}`}
          </AppText>
        </View>
      ) : null}

      <View style={styles.stats}>
        <Stat
          value={String(provider.jobsCompleted)}
          label={provider.jobsCompleted === 1 ? 'trabajo' : 'trabajos'}
          a11y={`${provider.jobsCompleted} ${provider.jobsCompleted === 1 ? 'trabajo' : 'trabajos'} con Arku`}
        />
        <Stat
          value={String(provider.yearsExperience)}
          label={provider.yearsExperience === 1 ? 'año' : 'años'}
          a11y={`${provider.yearsExperience} ${provider.yearsExperience === 1 ? 'año' : 'años'} de experiencia`}
        />
        <Stat value={String(rating.count)} label={rating.count === 1 ? 'reseña' : 'reseñas'} />
      </View>

      {verified ? (
        <View style={styles.section}>
          <AppText variant="Title/20" tone="primary" accessibilityRole="header">
            Lo que verificó Arku
          </AppText>
          <View style={styles.checks}>
            {VERIFICATION_ORDER.map((c) => (
              <View key={c} style={styles.check}>
                <Icon name="check" size={16} color={color['text/brand']} />
                <AppText variant="Body/14" tone="primary">
                  {VERIFICATION_CHECKS[c]}
                </AppText>
              </View>
            ))}
          </View>
          <AppText variant="Caption/12" tone="secondary">
            Arku entrevista en persona a cada profesional antes de activarlo.
          </AppText>
        </View>
      ) : null}

      <View style={styles.section}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          Sobre {provider.firstName}
        </AppText>
        <AppText variant="Body/14" tone="body">
          {provider.bio}
        </AppText>
        <View style={styles.chips}>
          {provider.skills.map((s) => (
            <Chip key={s} label={s} tone="marca" />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          Reseñas
        </AppText>
        {reviews.length ? (
          reviews.map((r) => <ReviewCard key={r.id} review={r} />)
        ) : (
          <AppText variant="Body/14" tone="secondary">
            Todavía no tiene reseñas.
          </AppText>
        )}
        <AppText variant="Caption/12" tone="secondary">
          Solo pueden calificar los clientes que recibieron el servicio.
        </AppText>
      </View>
    </View>
  );
}

function Stat({ value, label, a11y }: { value: string; label: string; a11y?: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={a11y ?? `${value} ${label}`}>
      <AppText variant="Title/20" tone="primary">
        {value}
      </AppText>
      <AppText variant="Caption/12" tone="secondary" style={styles.center}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xl },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  header: { alignItems: 'center', gap: space.sm, paddingTop: space.md },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.full, backgroundColor: color['bg/success-soft'] },
  favorite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color['action/primary'],
  },
  favoriteOn: { backgroundColor: color['action/primary'] },
  checks: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.sm },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.xs, width: '50%' },
  visited: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: color['bg/brand-soft'] },
  stats: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    backgroundColor: color['bg/surface'],
    borderWidth: 1,
    borderColor: color['border/default'],
    boxShadow: elevation[1],
    paddingVertical: space.md,
  },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: space.xs },
  section: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
