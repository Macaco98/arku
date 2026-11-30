import { ecuadorClock, formatUSD, type ProviderEarnings, type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, countdown, EmptyState, Icon, JobCard, LoadingSkeleton, SecondaryButton } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';
import { usePolling } from '../../services/usePolling';
import { jobPay, jobPlace } from '../../services/zones';

/** P04 · Inicio: ofertas por responder y trabajos de hoy. Se actualiza solo. */
export default function Inicio() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const [offers, setOffers] = useState<ProviderJob[]>();
  const [agenda, setAgenda] = useState<ProviderJob[]>([]);
  const [earnings, setEarnings] = useState<ProviderEarnings>();
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const [o, a, e] = await Promise.all([bookings.listOffers(provider.id), bookings.agenda(provider.id), bookings.earnings(provider.id)]);
      setOffers(o);
      setAgenda(a);
      setEarnings(e);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, provider.id]);
  usePolling(load);

  // Cuenta regresiva de cada oferta.
  const hasOffers = (offers?.length ?? 0) > 0;
  useEffect(() => {
    if (!hasOffers) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasOffers]);

  const today = ecuadorClock(new Date(now)).date;
  const todayJobs = agenda.filter((j) => j.booking.date === today);
  const later = agenda.length - todayJobs.length;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          Hola, {provider.firstName}
        </AppText>
        <AppText tone="secondary">Aquí ves las ofertas nuevas y tus trabajos de hoy.</AppText>
      </View>

      {failed && !offers ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar tus trabajos" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />
      ) : !offers ? (
        <LoadingSkeleton count={2} />
      ) : (
        <>
          <View style={styles.section}>
            <AppText variant="Title/20" tone="primary" accessibilityRole="header">
              Ofertas nuevas{hasOffers ? ` (${offers.length})` : ''}
            </AppText>
            {hasOffers ? (
              offers.map((job) => (
                <JobCard
                  key={job.booking.id}
                  job={job}
                  tipo="Oferta"
                  place={jobPlace(job)} pay={jobPay(job)}
                  timeLeft={countdown(job.booking.offerExpiresAt, now)}
                  onPress={() => router.push({ pathname: '/oferta/[id]', params: { id: job.booking.id } })}
                />
              ))
            ) : (
              <EmptyState compact icon="sparkle" title="Sin ofertas por ahora" message="Cuando un cliente te elija o Arku te asigne un trabajo, aparece aquí. Tienes 1 hora para responder." />
            )}
          </View>

          <View style={styles.section}>
            <AppText variant="Title/20" tone="primary" accessibilityRole="header">
              Hoy
            </AppText>
            {todayJobs.length ? (
              todayJobs.map((job) => (
                <JobCard key={job.booking.id} job={job} tipo="Trabajo" place={jobPlace(job)} pay={jobPay(job)} onPress={() => router.push({ pathname: '/trabajo/[id]', params: { id: job.booking.id } })} />
              ))
            ) : (
              <EmptyState compact icon="calendar" title="No tienes trabajos hoy" message={later ? `Tienes ${later} ${later === 1 ? 'trabajo' : 'trabajos'} en los próximos días.` : 'Los trabajos que aceptes aparecen en tu agenda.'} />
            )}
            {later ? <SecondaryButton label="Ver mi agenda" onPress={() => router.navigate('/agenda')} /> : null}
          </View>

          {earnings ? (
            <Pressable
              onPress={() => router.push('/ganancias')}
              accessibilityRole="button"
              accessibilityLabel={`Este mes ganaste ${formatUSD(earnings.totalCents)}. Ver ganancias e historial`}
              style={({ pressed }) => [styles.month, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.flex}>
                <AppText variant="Label/14" tone="secondary">
                  Este mes ganaste
                </AppText>
                <AppText variant="Heading/24" tone="primary">
                  {formatUSD(earnings.totalCents)}
                </AppText>
                <AppText variant="Caption/12" tone="secondary">
                  {earnings.jobs.length} {earnings.jobs.length === 1 ? 'jardín terminado' : 'jardines terminados'} · Ver ganancias e historial
                </AppText>
              </View>
              <Icon name="chevron-right" size={20} color={color['text/secondary']} />
            </Pressable>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xl },
  heading: { gap: space.xs },
  section: { gap: space.md },
  flex: { flex: 1 },
  month: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
});
