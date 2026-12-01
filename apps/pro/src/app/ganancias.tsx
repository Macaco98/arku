import { ecuadorMonth, type ProviderEarnings } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, EarningsCard, EmptyState, JobCard, LoadingSkeleton, monthLabel } from '@arku/app-ui';
import { usePro, useProvider } from '../services';
import { usePolling } from '../services/usePolling';
import { jobPay, jobPlace } from '../services/zones';

/** P21 · Ganancias e historial: lo que recibes por mes y los jardines que terminaste. */
export default function Ganancias() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const [month, setMonth] = useState<string>();
  const [data, setData] = useState<ProviderEarnings>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await bookings.earnings(provider.id, month));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, provider.id, month]);
  usePolling(load, false);

  const current = ecuadorMonth(new Date().toISOString());

  if (!data) {
    return (
      <View style={styles.content}>
        {failed ? <EmptyState tone="peligro" icon="alert" title="No pudimos cargar tus ganancias" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} /> : <LoadingSkeleton count={3} />}
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {data.months.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {data.months.map((m) => (
            <ChoiceChip key={m} label={m === current ? 'Este mes' : monthLabel(m)} selected={m === data.month} onPress={() => setMonth(m)} />
          ))}
        </ScrollView>
      ) : null}

      <EarningsCard earnings={data} current={data.month === current} />
      <AppText variant="Caption/12" tone="secondary">
        Recibes tu precio por cada jardín terminado y por los extras aprobados, más todas las propinas. La fecha de pago se confirmará cuando Arku elija su procesador de pagos.
      </AppText>

      <View style={styles.section}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          Trabajos terminados
        </AppText>
        {data.jobs.length ? (
          data.jobs.map((job) => (
            <JobCard key={job.booking.id} job={job} tipo="Trabajo" place={jobPlace(job)} pay={jobPay(job)} onPress={() => router.push({ pathname: '/trabajo/[id]', params: { id: job.booking.id } })} />
          ))
        ) : (
          <EmptyState compact icon="leaf" title={data.month === current ? 'Todavía no terminas jardines este mes' : 'Sin trabajos ese mes'} message="Cuando termines un trabajo con sus fotos, aparece aquí con lo que ganaste." />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg },
  chips: { gap: space.sm },
  section: { gap: space.md },
});
