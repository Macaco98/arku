import { type Booking, type DayAvailability, type ServiceWindow } from '@arku/domain';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppText, ChoiceChip, EmptyState, FooterLayout, LoadingSkeleton, PrimaryButton, proposalHint, SlotPicker, StatusBanner, whenLabel } from '@arku/app-ui';
import { useCustomer, useServices } from '../../../services';
import { StyleSheet, View } from 'react-native';

/** C41 · Proponer otro día al profesional, como respuesta a su propuesta de horario. */
export default function ProponerDia() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = { kind: 'customer' as const, id: customer.id };
  const [booking, setBooking] = useState<Booking>();
  const [name, setName] = useState('el profesional');
  const [days, setDays] = useState<DayAvailability[]>();
  const [date, setDate] = useState<string>();
  const [window, setWindow] = useState<ServiceWindow>();
  const [rain, setRain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const b = await bookings.getBooking(customer.id, id);
      setBooking(b);
      if (b.providerId) setName((await bookings.getProvider(customer.id, b.providerId)).provider.firstName);
      setDays(await bookings.rescheduleOptions(me, id));
      setFailed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : undefined);
      setFailed(true);
    }
  }, [bookings, customer.id, id]);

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

  const theirs = booking?.reschedule?.by === 'provider' ? booking.reschedule : undefined;

  return (
    <FooterLayout footer={days ? <PrimaryButton label={`Proponer a ${name}`} disabled={!date || !window} loading={busy} onPress={send} /> : undefined}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        Propón otro día
      </AppText>
      <AppText variant="Body/14" tone="secondary">
        Te mostramos solo los horarios en que {name} está libre. Mismo profesional y mismo precio.{booking ? ` ${proposalHint(booking)}` : ''}
      </AppText>
      {theirs ? <StatusBanner tipo="Info" title={`${name} propuso ${whenLabel(theirs).toLowerCase()}`} message="Si ese no te sirve, elige otro aquí." /> : null}
      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}
      {failed && !days ? (
        <EmptyState tone="peligro" icon="alert" title="Ya no se puede cambiar el horario" message="Puede que el profesional ya haya salido hacia tu casa." actionLabel="Volver" onAction={() => router.back()} />
      ) : !days ? (
        <LoadingSkeleton count={2} />
      ) : !days.some((d) => d.windows.some((w) => w.available)) ? (
        <EmptyState icon="calendar" title={`${name} no tiene otros horarios libres`} message="Vuelve y elige a otro profesional para tu horario original." actionLabel="Volver" onAction={() => router.back()} />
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
