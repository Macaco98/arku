import { WINDOW_INFO, type ProviderProfile } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Chip, ConfirmDialog, experienceLabel, LoadingSkeleton, ProviderAvatar, providerName, RatingStars, ReviewCard, SecondaryButton } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';
import { usePolling } from '../../services/usePolling';
import { zoneName } from '../../services/zones';

const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** P09 · Perfil: lo que ven los clientes de ti, tus zonas y horarios. */
export default function Perfil() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings, signOut } = usePro();
  const [me, setMe] = useState<ProviderProfile>();
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(async () => {
    setMe(await bookings.getMe(provider.id).catch(() => undefined));
  }, [bookings, provider.id]);
  usePolling(load, false);
  const blocks = me?.provider.blocked?.length ?? 0;

  const p = me?.provider ?? provider;
  const workDays = [1, 2, 3, 4, 5, 6, 0].filter((d) => p.workDays.includes(d)).map((d) => DAY_NAMES[d]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <ProviderAvatar provider={p} size={72} />
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          {providerName(p)}
        </AppText>
        {p.verifiedAt ? <Chip label="Verificado por Arku" tone="marca" icon="shield" /> : null}
        {me ? <RatingStars rating={me.rating} /> : <LoadingSkeleton count={1} />}
        <AppText variant="Body/14" tone="secondary" style={styles.center}>
          {experienceLabel(p)}
        </AppText>
      </View>

      <SecondaryButton label="Ganancias e historial" onPress={() => router.push('/ganancias')} />

      <View style={styles.section}>
        <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
          Lo que dicen tus clientes
        </AppText>
        {me && me.reviews.length ? (
          me.reviews.slice(0, 5).map((r) => <ReviewCard key={r.id} review={r} />)
        ) : me ? (
          <AppText variant="Body/14" tone="secondary">
            Todavía no tienes reseñas. Aparecen cuando un cliente califica tu trabajo.
          </AppText>
        ) : null}
      </View>

      <View style={styles.section}>
        <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
          Dónde trabajas
        </AppText>
        <View style={styles.chips}>
          {p.coverageZoneIds.map((z) => (
            <Chip key={z} label={zoneName(z)} tone="salvia" icon="pin" />
          ))}
        </View>
      </View>
      <View style={styles.section}>
        <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
          Cuándo trabajas
        </AppText>
        <AppText tone="primary">{workDays.join(', ')}</AppText>
        <AppText variant="Body/14" tone="secondary">
          {p.windows.map((w) => `${WINDOW_INFO[w].label}, ${WINDOW_INFO[w].hours}`).join(' · ')}
        </AppText>
        {blocks ? (
          <AppText variant="Body/14" tone="secondary">
            {blocks} {blocks === 1 ? 'día u horario bloqueado' : 'días u horarios bloqueados'}
          </AppText>
        ) : null}
      </View>
      <SecondaryButton label="Cambiar días y horarios" onPress={() => router.push('/disponibilidad')} />
      <AppText variant="Caption/12" tone="secondary">
        Para cambiar tus zonas, escríbele a Arku. Tu celular nunca se muestra a los clientes.
      </AppText>

      <SecondaryButton label="Cerrar sesión" onPress={() => setLeaving(true)} />
      <ConfirmDialog
        visible={leaving}
        title="¿Cerrar sesión?"
        message="Dejarás de ver ofertas nuevas en este teléfono hasta que vuelvas a ingresar."
        confirmLabel="Seguir conectado"
        onConfirm={() => setLeaving(false)}
        destructiveLabel="Cerrar sesión"
        onDestructive={async () => {
          setLeaving(false);
          await signOut();
          router.replace('/');
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xl },
  card: {
    alignItems: 'center',
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: color['bg/surface'],
    borderWidth: 1,
    borderColor: color['border/default'],
    boxShadow: elevation[1],
  },
  center: { textAlign: 'center' },
  section: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
