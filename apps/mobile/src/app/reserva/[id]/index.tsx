import { formatUSD, type Booking, type ProviderProfile } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/AppText';
import { BOOKING_STATUS, whenLabel } from '../../../components/BookingCard';
import { Chip } from '../../../components/Chip';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { EmptyState } from '../../../components/EmptyState';
import { FooterLayout } from '../../../components/FooterLayout';
import { Icon, type IconName } from '../../../components/Icon';
import { LoadingSkeleton } from '../../../components/LoadingSkeleton';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ProviderCard, providerName } from '../../../components/ProviderCard';
import { SecondaryButton } from '../../../components/SecondaryButton';
import { StatusBanner } from '../../../components/StatusBanner';
import { useCustomer, useServices } from '../../../services';
import { setRebookProvider } from '../../../services/reserva';

const STEPS: { key: string; label: string }[] = [
  { key: 'confirmed', label: 'Confirmada' },
  { key: 'en_route', label: 'En camino' },
  { key: 'arrived', label: 'Llegó' },
  { key: 'in_progress', label: 'Trabajando' },
  { key: 'done', label: 'Terminado' },
];

function countdown(expiresAt: string | undefined, now: number) {
  if (!expiresAt) return '';
  const left = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** C14 · Esperando aceptación, C33 · Reasignación y reserva confirmada. */
export default function Reserva() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking>();
  const [pro, setPro] = useState<ProviderProfile>();
  /** Quien no aceptó por última vez, para nombrarlo en C33. */
  const [lastDeclined, setLastDeclined] = useState<string>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [now, setNow] = useState(Date.now());

  const show = useCallback(
    async (b: Booking) => {
      setBooking(b);
      setPro(b.providerId ? await bookings.getProvider(customer.id, b.providerId, b.addressId) : undefined);
      const declined = b.status === 'reassignment_pending' && b.mode === 'chosen' ? b.declinedProviderIds.at(-1) : undefined;
      setLastDeclined(declined ? (await bookings.getProvider(customer.id, declined).catch(() => undefined))?.provider.firstName : undefined);
      setStatus('ready');
    },
    [bookings, customer.id],
  );

  const load = useCallback(async () => {
    try {
      await show(await bookings.getBooking(customer.id, id));
    } catch {
      setStatus('error');
    }
  }, [bookings, customer.id, id, show]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Cuenta regresiva de la oferta; al vencer, se recarga y la regla del dominio decide.
  const waiting = booking?.status === 'awaiting_acceptance';
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waiting]);
  const expired = waiting && booking?.offerExpiresAt && new Date(booking.offerExpiresAt).getTime() <= now;
  useEffect(() => {
    if (expired) load();
  }, [expired, load]);

  const run = async (kind: string, action: () => Promise<Booking>) => {
    setBusy(kind);
    setError(undefined);
    try {
      await show(await action());
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
    } finally {
      setBusy(undefined);
    }
  };

  if (status !== 'ready' || !booking) {
    return (
      <FooterLayout>
        {status === 'error' ? (
          <EmptyState tone="peligro" icon="alert" title="No pudimos cargar la reserva" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />
        ) : (
          <LoadingSkeleton count={2} />
        )}
      </FooterLayout>
    );
  }

  const name = pro ? pro.provider.firstName : 'El profesional';
  const open = booking.status === 'awaiting_acceptance' || booking.status === 'confirmed' || booking.status === 'reassignment_pending';
  const hidePro = booking.status === 'awaiting_acceptance' && booking.mode === 'arku';
  const openProfile = () => pro && router.push({ pathname: '/profesional/[id]', params: { id: pro.provider.id, direccion: booking.addressId } });

  const hero = (() => {
    switch (booking.status) {
      case 'awaiting_acceptance':
        return booking.mode === 'arku'
          ? { icon: 'sparkle' as IconName, title: 'Buscando a tu profesional', text: `${booking.lastIssue ? 'El primero no pudo, así que se la ofrecimos a otro profesional.' : 'Le ofrecimos tu reserva al mejor profesional disponible.'} Tiene ${countdown(booking.offerExpiresAt, now)} para aceptar.` }
          : { icon: 'clock' as IconName, title: `Esperando a que ${name} acepte`, text: `Tiene ${countdown(booking.offerExpiresAt, now)} para responder. Te avisamos apenas acepte.` };
      case 'reassignment_pending':
        return {
          icon: 'alert' as IconName,
          title:
            booking.lastIssue === 'no_providers'
              ? 'No encontramos a nadie libre'
              : booking.lastIssue === 'timeout'
                ? `${lastDeclined ?? 'El profesional'} no respondió a tiempo`
                : `${lastDeclined ?? 'El profesional'} no puede ir en ese horario`,
          text:
            booking.lastIssue === 'no_providers'
              ? 'Nadie más está libre en ese horario. Puedes cancelar sin costo y reservar otro día.'
              : 'Elige a otro profesional o deja que Arku elija. El precio no cambia.',
        };
      case 'confirmed':
        return { icon: 'check' as IconName, title: '¡Reserva confirmada!', text: `${name} aceptó tu reserva. Te avisaremos cuando esté en camino.` };
      case 'completed':
        return { icon: 'leaf' as IconName, title: 'Servicio terminado', text: `${name} cuidó tu jardín.` };
      case 'cancelled':
        return { icon: 'close' as IconName, title: 'Reserva cancelada', text: 'Se canceló sin costo.' };
    }
  })();

  const footer = (() => {
    if (booking.status === 'reassignment_pending') {
      return (
        <>
          {booking.lastIssue !== 'no_providers' ? (
            <PrimaryButton label="Que Arku elija" loading={busy === 'arku'} disabled={!!busy} onPress={() => run('arku', () => bookings.reassign(customer.id, booking.id, { mode: 'arku' }))} />
          ) : null}
          {booking.lastIssue !== 'no_providers' ? (
            <SecondaryButton label="Elegir otro profesional" disabled={!!busy} onPress={() => router.push({ pathname: '/reserva/[id]/cambiar', params: { id: booking.id } })} />
          ) : null}
          <SecondaryButton tipo="Texto" label="Cancelar reserva" disabled={!!busy} onPress={() => setAsking(true)} />
        </>
      );
    }
    if (booking.status === 'completed' && pro) {
      return (
        <PrimaryButton
          label={`Pedir de nuevo a ${pro.provider.firstName}`}
          onPress={() => {
            setRebookProvider(pro.provider.id);
            router.push('/cotizar');
          }}
        />
      );
    }
    if (open) return <SecondaryButton tipo="Texto" label="Cancelar reserva" disabled={!!busy} onPress={() => setAsking(true)} />;
    return <PrimaryButton label="Ir a Inicio" onPress={() => router.navigate('/inicio')} />;
  })();

  return (
    <FooterLayout footer={footer}>
      <View style={[styles.hero, booking.status === 'confirmed' && styles.heroOk]}>
        <View style={styles.heroIcon}>
          <Icon name={hero.icon} size={28} color={color['text/on-brand']} />
        </View>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header" style={styles.center} accessibilityLiveRegion="polite">
          {hero.title}
        </AppText>
        <AppText variant="Body/14" tone="secondary" style={styles.center}>
          {hero.text}
        </AppText>
        <Chip label={BOOKING_STATUS[booking.status].label} tone={BOOKING_STATUS[booking.status].tone} />
      </View>

      {booking.status === 'confirmed' ? <Timeline current={0} /> : null}

      {pro && !hidePro ? <ProviderCard card={pro} onPress={openProfile} /> : null}

      <View style={styles.card}>
        <Detail icon="leaf" title={booking.snapshot.gardenName} detail={booking.snapshot.addressLine} />
        <Detail icon="calendar" title={whenLabel(booking)} detail="El profesional llega dentro de esa franja." />
        <Detail
          icon="shield"
          title={`${formatUSD(booking.priceCents)} · precio garantizado`}
          detail={booking.isDemoPrice ? 'Precio de demostración. No se hizo ningún cobro.' : 'No se hizo ningún cobro todavía.'}
          last
        />
      </View>

      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}

      {/* DEMO: mientras no exista la app del profesional, el cliente simula su respuesta. */}
      {booking.status === 'awaiting_acceptance' ? (
        <View style={styles.demo}>
          <AppText variant="Label/14" tone="primary">
            Demo: aún no existe la app del profesional
          </AppText>
          <AppText variant="Caption/12" tone="secondary">
            Simula lo que responde el profesional para ver cada caso.
          </AppText>
          <View style={styles.demoActions}>
            <View style={styles.flex}>
              <SecondaryButton label={busy === 'accept' ? 'Simulando…' : 'Acepta'} disabled={!!busy} onPress={() => run('accept', () => bookings.respondToOffer(booking.id, 'accept'))} />
            </View>
            <View style={styles.flex}>
              <SecondaryButton label={busy === 'decline' ? 'Simulando…' : 'No puede'} disabled={!!busy} onPress={() => run('decline', () => bookings.respondToOffer(booking.id, 'decline'))} />
            </View>
          </View>
        </View>
      ) : null}

      <ConfirmDialog
        visible={asking}
        title="¿Cancelar la reserva?"
        message={`Es gratis. ${pro && booking.status === 'confirmed' ? `Le avisaremos a ${name}.` : ''}`.trim()}
        confirmLabel="Mantener reserva"
        onConfirm={() => setAsking(false)}
        destructiveLabel="Cancelar reserva"
        onDestructive={() => {
          setAsking(false);
          run('cancel', () => bookings.cancel(customer.id, booking.id));
        }}
      />
    </FooterLayout>
  );
}

/** Línea de estados. En el Bloque B avanza con el seguimiento. */
function Timeline({ current }: { current: number }) {
  return (
    <View style={styles.timeline} accessibilityLabel={`Estado: ${STEPS[current]!.label}`}>
      {STEPS.map((s, i) => {
        const done = i <= current;
        return (
          <View key={s.key} style={styles.step}>
            <View style={styles.stepTrack}>
              <View style={[styles.bar, i === 0 && styles.hidden, { backgroundColor: done ? color['action/primary'] : color['border/default'] }]} />
              <View style={[styles.dot, done ? styles.dotDone : null]}>{done ? <Icon name="check" size={12} color={color['text/on-brand']} /> : null}</View>
              <View
                style={[styles.bar, i === STEPS.length - 1 && styles.hidden, { backgroundColor: i < current ? color['action/primary'] : color['border/default'] }]}
              />
            </View>
            <AppText variant="Caption/12" tone={done ? 'primary' : 'secondary'} style={styles.center}>
              {s.label}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

function Detail({ icon, title, detail, last }: { icon: IconName; title: string; detail: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.last]}>
      <Icon name={icon} size={20} color={color['text/primary']} />
      <View style={styles.flex}>
        <AppText variant="Label/14" tone="primary">
          {title}
        </AppText>
        <AppText variant="Caption/12" tone="secondary">
          {detail}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  hero: { alignItems: 'center', gap: space.sm, padding: space.xl, borderRadius: radius.xl, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  heroOk: { backgroundColor: color['bg/success-soft'], borderColor: color['border/success'] },
  heroIcon: { width: 56, height: 56, borderRadius: radius.full, backgroundColor: color['action/primary'], alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'], boxShadow: elevation[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  last: { borderBottomWidth: 0 },
  demo: { gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: color['border/accent'], backgroundColor: color['bg/accent-soft'] },
  demoActions: { flexDirection: 'row', gap: space.sm },
  timeline: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: space.xs },
  stepTrack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  bar: { flex: 1, height: 2 },
  hidden: { opacity: 0 },
  dot: { width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, borderColor: color['border/default'], backgroundColor: color['bg/surface'], alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: color['action/primary'], borderColor: color['action/primary'] },
});
