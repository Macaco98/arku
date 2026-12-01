import { type DayAvailability, type ProviderJob, type ServiceWindow } from '@arku/domain';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, EmptyState, FooterLayout, LoadingSkeleton, PrimaryButton, proposalHint, SlotPicker, StatusBanner, whenLabel } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';

/** P13 · Proponer otro horario antes de cancelar. El cliente lo acepta o propone otro día. */
export default function ProponerHorario() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = { kind: 'provider' as const, id: provider.id };
  const [job, setJob] = useState<ProviderJob>();
  const [days, setDays] = useState<DayAvailability[]>();
  const [date, setDate] = useState<string>();
  const [window, setWindow] = useState<ServiceWindow>();
  const [rain, setRain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setJob(await bookings.getJob(provider.id, id));
      setDays(await bookings.rescheduleOptions(me, id));
      setFailed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : undefined);
      setFailed(true);
    }
  }, [bookings, provider.id, id]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async () => {
    if (!date || !window) return;
    setBusy(true);
    setError(undefined);
    try {
      await bookings.proposeReschedule(me, id, { date, window, reason: rain ? 'rain' : undefined });
      router.back();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  const counter = job?.booking.reschedule?.by === 'customer' ? job.booking.reschedule : undefined;

  return (
    <FooterLayout footer={days ? <PrimaryButton label="Proponer este horario" disabled={!date || !window} loading={busy} onPress={send} /> : undefined}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        Proponer otro horario
      </AppText>
      <AppText variant="Body/14" tone="secondary">
        {job ? `Le preguntaremos a ${job.customerName}; hasta que acepte, el trabajo sigue ${whenLabel(job.booking).toLowerCase()}. ${proposalHint(job.booking)}` : 'Elige un día y una franja en que sí puedas ir.'}
      </AppText>
      {counter ? <StatusBanner tipo="Info" title={`${job?.customerName} propuso ${whenLabel(counter).toLowerCase()}`} message="Si no te sirve, elige otro horario aquí." /> : null}
      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}
      {failed && !days ? (
        <EmptyState tone="peligro" icon="alert" title="No se puede cambiar el horario" message="Puede que ya hayas salido o que el trabajo ya no sea tuyo." actionLabel="Volver" onAction={() => router.back()} />
      ) : !days ? (
        <LoadingSkeleton count={2} />
      ) : !days.some((d) => d.windows.some((w) => w.available)) ? (
        <EmptyState icon="calendar" title="No tienes horarios libres esta semana" message="Libera un día en Días y horarios, o cancela el trabajo para que el cliente elija a otro profesional." />
      ) : (
        <>
          <View style={styles.rain}>
            <ChoiceChip label="Es por lluvia" selected={rain} onPress={() => setRain(!rain)} />
          </View>
          <SlotPicker
            days={days}
            date={date}
            window={window}
            onChange={(d, w) => {
              setDate(d);
              setWindow(w);
            }}
          />
        </>
      )}
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  rain: { flexDirection: 'row' },
});
