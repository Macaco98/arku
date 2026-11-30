import { type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, bookingStatus, Chip, DetailRow, EmptyState, FooterLayout, LoadingSkeleton, PrimaryButton, SIZE_NAMES, StatusBanner, whenLabel } from '@arku/app-ui';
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

  const load = useCallback(async () => {
    try {
      setJob(await bookings.getJob(provider.id, id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, provider.id, id]);
  usePolling(load);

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
  const howToArrive = [address.reference && `Referencia: ${address.reference}`, address.arrivalInstructions].filter(Boolean).join('\n');

  return (
    <FooterLayout footer={<PrimaryButton label="Volver a Inicio" onPress={() => router.navigate('/inicio')} />}>
      <View style={styles.heading}>
        <Chip label={status.label} tone={status.tone} />
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          {job.customerName}
        </AppText>
        <AppText tone="secondary">{whenLabel(booking)}</AppText>
      </View>

      {cancelled ? <StatusBanner tipo="Advertencia" title="El cliente canceló esta reserva" message="Ya no tienes que ir. Quedó libre ese horario en tu agenda." /> : null}

      <View style={styles.card}>
        <DetailRow icon="pin" label="Dirección" value={address.line} note={howToArrive || undefined} />
        <DetailRow icon="leaf" label="Jardín" value={`${garden.name} · ${SIZE_NAMES[booking.snapshot.sizeBand]}`} note={garden.accessNotes || undefined} />
        <DetailRow icon="key" label="Código de llegada" value="Pídeselo al cliente al llegar" note="Son 4 dígitos que el cliente ve en su app. Con ese código empiezas el trabajo." />
      </View>

      {!cancelled ? (
        <StatusBanner tipo="Info" title="Próximamente" message="Desde aquí marcarás que saliste y que llegaste, escribirás al cliente, subirás las fotos y terminarás el trabajo." />
      ) : null}
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  heading: { gap: space.sm, alignItems: 'flex-start' },
  card: { gap: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
});
