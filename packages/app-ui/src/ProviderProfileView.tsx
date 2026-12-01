import type { ProviderProfile } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { dayMonth, shortDate } from './format';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { ProviderAvatar } from './ProviderAvatar';
import { providerName } from './ProviderCard';
import { RatingStars } from './RatingStars';
import { ReviewCard } from './ReviewCard';

/** C12 · Perfil del profesional: verificación, experiencia, presentación y reseñas. */
export function ProviderProfileView({ profile }: { profile: ProviderProfile }) {
  const { provider, rating, reviews, servedHere, lastVisitDate } = profile;
  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <ProviderAvatar provider={provider} size={72} />
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header" style={styles.center}>
          {providerName(provider)}
        </AppText>
        <RatingStars rating={rating} large />
        {provider.verifiedAt ? (
          <View style={styles.verified}>
            <Icon name="shield" size={16} color={color['text/brand']} />
            <AppText variant="Caption/12" tone="brand">
              Identidad verificada por Arku · {shortDate(provider.verifiedAt)}
            </AppText>
          </View>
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
  verified: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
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
