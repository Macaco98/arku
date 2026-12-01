import { ecuadorMonth, formatUSD, type ProviderEarnings, type ProviderPayoutSummary } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, EarningsCard, EmptyState, JobCard, LoadingSkeleton, monthLabel, PAYOUT_NOTE, shortDate } from '@arku/app-ui';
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
  const [payouts, setPayouts] = useState<ProviderPayoutSummary>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [earnings, summary] = await Promise.all([bookings.earnings(provider.id, month), bookings.payoutSummary(provider.id)]);
      setData(earnings);
      setPayouts(summary);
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
        Recibes tu precio por cada jardín, el 90 % de cada extra aprobado y todas las propinas. {`Abre un trabajo para ver su desglose. ${PAYOUT_NOTE}`}
      </AppText>

      {payouts ? <PayoutsBox summary={payouts} /> : null}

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

/** Lo que le falta recibir y las transferencias de Arku, con su comprobante. */
function PayoutsBox({ summary }: { summary: ProviderPayoutSummary }) {
  const pending = summary.waitingCents + summary.onTheWayCents;
  return (
    <View style={styles.box}>
      <AppText variant="Title/20" tone="primary" accessibilityRole="header">
        Tus pagos
      </AppText>
      <View style={styles.row} accessible accessibilityLabel={`Por recibir ${formatUSD(pending)}`}>
        <AppText variant="Body/16" tone="body" style={styles.flex}>
          Por recibir
        </AppText>
        <AppText variant="Body/16 Strong" tone="primary">
          {formatUSD(pending)}
        </AppText>
      </View>
      {pending ? (
        <AppText variant="Caption/12" tone="secondary">
          {summary.onTheWayCents ? `${formatUSD(summary.onTheWayCents)} ya llegaron a Arku y te los transferimos en estos días. ` : ''}
          {summary.waitingCents ? `${formatUSD(summary.waitingCents)} esperan a que el procesador los acredite.` : ''}
        </AppText>
      ) : null}
      <AppText variant="Caption/12" tone="secondary">
        {summary.accountLabel ? `Te transferimos a ${summary.accountLabel}. Para cambiarla, habla con Arku.` : 'Arku todavía no tiene tu cuenta bancaria. Habla con Arku para agregarla; debe estar a tu nombre.'}
      </AppText>
      {summary.payouts.map((p) => (
        <View key={p.id} style={[styles.row, styles.paid]} accessible accessibilityLabel={`Pago de ${formatUSD(p.totalCents)} el ${shortDate(p.paidAt)}, comprobante ${p.reference}`}>
          <View style={styles.flex}>
            <AppText variant="Body/14" tone="primary">
              {shortDate(p.paidAt)}
            </AppText>
            <AppText variant="Caption/12" tone="secondary">
              {p.account.bank} •••• {p.account.last4} · Comprobante {p.reference}
            </AppText>
          </View>
          <AppText variant="Body/16 Strong" tone="brand">
            {formatUSD(p.totalCents)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg },
  box: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  paid: { paddingTop: space.sm, borderTopWidth: 1, borderTopColor: color['border/default'] },
  flex: { flex: 1 },
  chips: { gap: space.sm },
  section: { gap: space.md },
});
