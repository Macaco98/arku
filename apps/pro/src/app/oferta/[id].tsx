import { extraWishLabel, type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, ConfirmDialog, PayBox, countdown, DetailRow, EmptyState, FooterLayout, LoadingSkeleton, PrimaryButton, SecondaryButton, SIZE_NAMES, StatusBanner, whenLabel } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';
import { usePolling } from '../../services/usePolling';
import { zoneName } from '../../services/zones';

/** P06 · Oferta: lo justo para decidir. La dirección exacta y el cliente se ven al aceptar. */
export default function Oferta() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [job, setJob] = useState<ProviderJob>();
  const [gone, setGone] = useState<string>();
  const [busy, setBusy] = useState<'accept' | 'decline'>();
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const j = await bookings.getJob(provider.id, id);
      setJob(j);
      if (j.booking.status === 'confirmed') router.replace({ pathname: '/trabajo/[id]', params: { id } });
      else if (j.booking.status !== 'awaiting_acceptance') setGone('El cliente canceló esta reserva.');
    } catch (e) {
      setGone(e instanceof Error && e.message ? e.message : 'Esta oferta ya no está disponible.');
    }
  }, [bookings, provider.id, id, router]);
  usePolling(load, !gone && !busy);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const expired = !!job?.booking.offerExpiresAt && new Date(job.booking.offerExpiresAt).getTime() <= now;
  useEffect(() => {
    if (expired) load();
  }, [expired, load]);

  const respond = async (answer: 'accept' | 'decline') => {
    setAsking(false);
    setBusy(answer);
    setError(undefined);
    try {
      await bookings.respondAsProvider(provider.id, id, answer);
      if (answer === 'accept') router.replace({ pathname: '/trabajo/[id]', params: { id } });
      else router.back();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
      setBusy(undefined);
    }
  };

  if (gone) {
    return (
      <FooterLayout footer={<PrimaryButton label="Volver a Inicio" onPress={() => router.back()} />}>
        <EmptyState icon="clock" title="Esta oferta ya no está disponible" message={gone} />
      </FooterLayout>
    );
  }
  if (!job) {
    return (
      <FooterLayout>
        <LoadingSkeleton count={2} />
      </FooterLayout>
    );
  }

  const { booking, garden } = job;
  return (
    <FooterLayout
      footer={
        <View style={styles.actions}>
          <PrimaryButton label={busy === 'accept' ? 'Aceptando…' : 'Aceptar trabajo'} onPress={() => respond('accept')} loading={busy === 'accept'} disabled={!!busy} />
          <SecondaryButton label="No puedo tomarlo" onPress={() => setAsking(true)} disabled={!!busy} />
        </View>
      }
    >
      <View style={styles.timer} accessibilityLiveRegion="polite">
        <AppText variant="Caption/12" tone="secondary">
          Tienes para responder
        </AppText>
        <AppText variant="Display/32" tone="primary">
          {countdown(booking.offerExpiresAt, now)}
        </AppText>
        <AppText variant="Body/14" tone="secondary" style={styles.center}>
          Si no respondes a tiempo, se la ofrecemos a otro profesional.
        </AppText>
      </View>

      <PayBox job={job} />
      {booking.mode === 'chosen' ? <Chip label="El cliente te eligió" tone="marca" icon="star" /> : <Chip label="Arku te la asignó" tone="salvia" icon="sparkle" />}
      {error ? <StatusBanner tipo="Error" title="No pudimos responder" message={error} /> : null}

      <View style={styles.card}>
        <DetailRow icon="calendar" label="Cuándo" value={whenLabel(booking)} />
        <DetailRow icon="pin" label="Dónde" value={`Sector ${zoneName(booking.coverageZoneId)}`} note="La dirección exacta y el nombre del cliente aparecen cuando aceptas." />
        <DetailRow icon="ruler" label="Tamaño del jardín" value={SIZE_NAMES[booking.snapshot.sizeBand]} note={garden.photoCount ? `${garden.photoCount} ${garden.photoCount === 1 ? 'foto' : 'fotos'} del jardín` : undefined} />
        <DetailRow icon="leaf" label="Desechos verdes" value="Te los llevas tú" note="Siempre incluido en el servicio." />
        {booking.extraWish ? <DetailRow icon="note" label="El cliente pidió además" value={extraWishLabel(booking.extraWish)} note="No está en el precio. Si es un extra, lo propones con su precio al verlo." /> : null}
      </View>

      <ConfirmDialog
        visible={asking}
        title="¿No puedes tomar este trabajo?"
        message="Se lo ofreceremos a otro profesional. Rechazar seguido puede hacer que recibas menos ofertas."
        confirmLabel="Volver a la oferta"
        onConfirm={() => setAsking(false)}
        destructiveLabel="No puedo tomarlo"
        onDestructive={() => respond('decline')}
      />
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.sm },
  timer: { alignItems: 'center', gap: space.xs, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/accent-soft'], borderWidth: 1, borderColor: color['border/accent'] },
  center: { textAlign: 'center' },
  card: { gap: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
});
