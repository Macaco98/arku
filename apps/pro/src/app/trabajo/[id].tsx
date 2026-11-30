import { canReschedule, type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, bookingStatus, Chip, ConfirmDialog, DetailRow, PayBox, SecondaryButton, EmptyState, FooterLayout, LoadingSkeleton, PrimaryButton, RescheduleCard, SIZE_NAMES, StatusBanner, whenLabel } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';
import { usePolling } from '../../services/usePolling';

/** P07 · Trabajo aceptado: cliente, dirección, cómo llegar y el jardín. */
export default function Trabajo() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [job, setJob] = useState<ProviderJob>();
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    try {
      setJob(await bookings.getJob(provider.id, id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, provider.id, id]);
  usePolling(load, !busy);

  const acceptNewTime = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await bookings.acceptReschedule({ kind: 'provider', id: provider.id }, id);
      await load();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo aceptar. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };
  const proposeTime = () => router.push({ pathname: '/horario/[id]', params: { id } });

  const cancelJob = async () => {
    setAsking(false);
    setBusy(true);
    setError(undefined);
    try {
      await bookings.cancelByProvider(provider.id, id);
      router.replace('/inicio');
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo cancelar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  if (!job) {
    return (
      <FooterLayout>
        {failed ? (
          <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el trabajo" message="Puede que ya no esté asignado a ti." actionLabel="Volver" onAction={() => router.back()} />
        ) : (
          <LoadingSkeleton count={2} />
        )}
      </FooterLayout>
    );
  }

  const { booking, address, garden } = job;
  const status = bookingStatus(booking);
  const cancelled = booking.status === 'cancelled';
  const canCancelJob = booking.status === 'confirmed' && (booking.stage === 'scheduled' || booking.stage === 'en_route');
  const proposal = booking.reschedule;
  const canPropose = canReschedule(booking) && !proposal;
  const howToArrive = [address.reference && `Referencia: ${address.reference}`, address.arrivalInstructions].filter(Boolean).join('\n');

  return (
    <FooterLayout
      footer={
        <View style={styles.actions}>
          <PrimaryButton label="Volver a Inicio" onPress={() => router.navigate('/inicio')} />
          {canPropose ? <SecondaryButton label="Proponer otro horario" disabled={busy} onPress={proposeTime} /> : null}
          {canCancelJob ? <SecondaryButton tipo="Texto" label={busy ? 'Cancelando…' : 'No puedo ir, cancelar trabajo'} disabled={busy} onPress={() => setAsking(true)} /> : null}
        </View>
      }
    >
      <View style={styles.heading}>
        <Chip label={status.label} tone={status.tone} />
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          {job.customerName}
        </AppText>
        <AppText tone="secondary">{whenLabel(booking)}</AppText>
      </View>

      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}
      {proposal?.by === 'provider' ? (
        <RescheduleCard booking={booking} proposal={proposal} title={`Esperando respuesta de ${job.customerName}`} message="Le propusiste otro horario. Te avisaremos cuando responda; mientras tanto sigue el horario actual.">
          <SecondaryButton tipo="Texto" label="Cambiar mi propuesta" disabled={busy} onPress={proposeTime} />
        </RescheduleCard>
      ) : null}
      {proposal?.by === 'customer' ? (
        <RescheduleCard booking={booking} proposal={proposal} title={`${job.customerName} propone otro horario`} message="Acéptalo si puedes ir, o propón otro que te sirva.">
          <PrimaryButton label="Aceptar nuevo horario" loading={busy} disabled={busy} onPress={acceptNewTime} />
          <SecondaryButton label="Proponer otro horario" disabled={busy} onPress={proposeTime} />
        </RescheduleCard>
      ) : null}
      {!cancelled ? <PayBox job={job} /> : null}
      {cancelled ? <StatusBanner tipo="Advertencia" title="El cliente canceló esta reserva" message="Ya no tienes que ir. Quedó libre ese horario en tu agenda." /> : null}

      <View style={styles.card}>
        <DetailRow icon="pin" label="Dirección" value={address.line} note={howToArrive || undefined} />
        <DetailRow icon="leaf" label="Jardín" value={`${garden.name} · ${SIZE_NAMES[booking.snapshot.sizeBand]}`} note={garden.accessNotes || undefined} />
        <DetailRow icon="key" label="Código de llegada" value="Pídeselo al cliente al llegar" note="Son 4 dígitos que el cliente ve en su app. Con ese código empiezas el trabajo." />
      </View>

      {!cancelled ? (
        <StatusBanner tipo="Info" title="Próximamente" message="Desde aquí marcarás que saliste y que llegaste, escribirás al cliente, subirás las fotos y terminarás el trabajo." />
      ) : null}
      <ConfirmDialog
        visible={asking}
        title="¿Cancelar este trabajo?"
        message={`Le avisaremos a ${job.customerName} para que elija a otro profesional. Si puedes ir otro día, mejor propón otro horario. Cancelar seguido puede hacer que recibas menos ofertas.`}
        confirmLabel="Mantener el trabajo"
        onConfirm={() => setAsking(false)}
        destructiveLabel="Sí, cancelar"
        onDestructive={cancelJob}
      />
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.sm },
  heading: { gap: space.sm, alignItems: 'flex-start' },
  card: { gap: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
});
