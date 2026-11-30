import { ecuadorClock, type ProviderJob } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, EmptyState, JobCard, LoadingSkeleton, serviceDay } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';
import { usePolling } from '../../services/usePolling';
import { jobPay, jobPlace } from '../../services/zones';

/** P05 · Agenda: trabajos aceptados desde hoy, agrupados por día. */
export default function Agenda() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const [jobs, setJobs] = useState<ProviderJob[]>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setJobs(await bookings.agenda(provider.id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, provider.id]);
  usePolling(load);

  const today = ecuadorClock(new Date()).date;
  const days = [...new Set((jobs ?? []).map((j) => j.booking.date))];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        Agenda
      </AppText>
      {failed && !jobs ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar tu agenda" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />
      ) : !jobs ? (
        <LoadingSkeleton count={2} />
      ) : jobs.length === 0 ? (
        <EmptyState icon="calendar" title="Tu agenda está libre" message="Los trabajos que aceptes aparecen aquí, ordenados por día y franja." />
      ) : (
        days.map((day) => {
          const label = serviceDay(day, today);
          return (
            <View key={day} style={styles.section}>
              <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
                {label.charAt(0).toUpperCase() + label.slice(1)}
              </AppText>
              {jobs
                .filter((j) => j.booking.date === day)
                .map((job) => (
                  <JobCard key={job.booking.id} job={job} tipo="Trabajo" place={jobPlace(job)} pay={jobPay(job)} onPress={() => router.push({ pathname: '/trabajo/[id]', params: { id: job.booking.id } })} />
                ))}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xl },
  section: { gap: space.md },
});
