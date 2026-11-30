import { canCancel, etaMinutesLeft, formatUSD, ISSUE_CATEGORIES, pendingExtra, routeProgress, totalPaidCents, type Booking, type ProviderProfile, type Review } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, ArrivalCode, bookingStatus, Chip, ConfirmDialog, EmptyState, ExtraCard, FooterLayout, Icon, type IconName, LoadingSkeleton, countdown, PrimaryButton, ProviderCard, providerName, RescheduleCard, ReviewCard, SecondaryButton, StatusBanner, StatusTimeline, TrackingMap, whenLabel } from '@arku/app-ui';
import { BeforeAfter } from '../../../components/BeforeAfter';
import { DEMO_EVIDENCE } from '../../../components/EvidencePhoto';
import { useCustomer, useServices } from '../../../services';
import { setRebookProvider } from '../../../services/reserva';

/** Cada cuánto se vuelve a leer la reserva mientras está abierta. */
const POLL_MS = 3000;

/** Índice en la línea de estados para cada etapa. */
const STAGE_INDEX = { scheduled: 0, en_route: 1, arrived: 2, in_progress: 3 } as const;

/** DEMO: extras que «propone» el profesional simulado. Precios de demostración. */
const DEMO_EXTRAS = [
  { description: 'Podar el seto del frente', priceCents: 1000 },
  { description: 'Limpiar las hojas de la canaleta', priceCents: 800 },
];


/** C14 · Esperando aceptación, C33 · Reasignación, C16 · Confirmada, C17 · Seguimiento y C18 · Extras. */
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
  const [calling, setCalling] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [review, setReview] = useState<Review>();

  const show = useCallback(
    async (b: Booking) => {
      setBooking(b);
      setPro(b.providerId ? await bookings.getProvider(customer.id, b.providerId, b.addressId) : undefined);
      setReview(b.reviewId ? await bookings.getReview(customer.id, b.id).catch(() => undefined) : undefined);
      const declined = b.status === 'reassignment_pending' ? (b.lastProviderId ?? (b.mode === 'chosen' ? b.declinedProviderIds.at(-1) : undefined)) : undefined;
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
  const tracking = waiting || booking?.stage === 'en_route';
  useEffect(() => {
    if (!tracking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [tracking]);
  // Lo que hace el profesional en Arku Pro (aceptar, salir, llegar…) aparece solo.
  const live = waiting || booking?.status === 'confirmed';
  useEffect(() => {
    if (!live || busy) return;
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [live, busy, load]);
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
  const shown = bookingStatus(booking);
  const stage = booking.status === 'confirmed' ? (booking.stage ?? 'scheduled') : undefined;
  const eta = etaMinutesLeft(booking, new Date(now));
  const extra = pendingExtra(booking);
  const approved = (booking.extras ?? []).filter((e) => e.status === 'approved');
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
                : booking.lastIssue === 'provider_cancelled'
                  ? `${lastDeclined ?? 'El profesional'} canceló tu reserva`
                  : booking.lastIssue === 'reschedule_declined'
                    ? 'Elige a otro profesional'
                    : `${lastDeclined ?? 'El profesional'} no puede ir en ese horario`,
          text:
            booking.lastIssue === 'no_providers'
              ? 'Nadie más está libre en ese horario. Puedes cancelar sin costo y reservar otro día.'
              : booking.lastIssue === 'timeout'
                ? 'Pasó 1 hora sin respuesta. Puedes volver a solicitarle, elegir a otro profesional o dejar que Arku elija. El precio no cambia.'
                : booking.lastIssue === 'reschedule_declined'
                  ? `No te sirvió el horario que propuso ${lastDeclined ?? 'el profesional'}. Elige a otro para tu horario original o deja que Arku elija. El precio no cambia.`
                  : 'Elige a otro profesional o deja que Arku elija. El precio no cambia.',
        };
      case 'confirmed':
        switch (stage) {
          case 'en_route':
            return { icon: 'navigation' as IconName, title: `${name} va en camino`, text: eta ? `Llega en unos ${eta} min.` : 'Está por llegar.' };
          case 'arrived':
            return { icon: 'home' as IconName, title: `${name} llegó`, text: 'Dale tu código de llegada para que empiece.' };
          case 'in_progress':
            return { icon: 'leaf' as IconName, title: `${name} está trabajando`, text: 'Te avisamos cuando termine. Si propone un extra, lo verás aquí.' };
          default:
            if (booking.reschedule?.by === 'customer') return { icon: 'calendar' as IconName, title: 'Propusiste otro día', text: `Esperamos la respuesta de ${name}. Mientras tanto sigue tu horario actual.` };
            if (booking.reschedule?.by === 'provider') return { icon: 'calendar' as IconName, title: `${name} necesita cambiar el horario`, text: 'No puede ir en tu horario actual. Revisa su propuesta.' };
            return { icon: 'check' as IconName, title: '¡Reserva confirmada!', text: `${name} aceptó tu reserva. Te avisaremos cuando salga hacia tu casa.` };
        }
      case 'completed':
        return { icon: 'leaf' as IconName, title: 'Servicio terminado', text: `${name} terminó el trabajo en tu jardín.` };
      case 'cancelled':
        return { icon: 'close' as IconName, title: 'Reserva cancelada', text: 'Se canceló sin costo.' };
    }
  })();

  const footer = (() => {
    if (booking.status === 'reassignment_pending') {
      return (
        <>
          {booking.lastIssue === 'timeout' && booking.lastProviderId ? (
            <SecondaryButton label={`Volver a solicitar a ${lastDeclined ?? 'este profesional'}`} disabled={!!busy} onPress={() => run('retry', () => bookings.retrySameProvider(customer.id, booking.id))} />
          ) : null}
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
      const rebook = () => {
        setRebookProvider(pro.provider.id);
        router.push('/cotizar');
      };
      return (
        <>
          {booking.reviewId ? (
            <PrimaryButton label={`Pedir de nuevo a ${pro.provider.firstName}`} onPress={rebook} />
          ) : (
            <>
              <PrimaryButton label={`Calificar a ${pro.provider.firstName}`} onPress={() => router.push({ pathname: '/reserva/[id]/calificar', params: { id: booking.id } })} />
              <SecondaryButton label={`Pedir de nuevo a ${pro.provider.firstName}`} onPress={rebook} />
            </>
          )}
          {booking.issueReport?.status !== 'open' ? (
            <SecondaryButton tipo="Texto" label="Reportar un problema" onPress={() => router.push({ pathname: '/reserva/[id]/problema', params: { id: booking.id } })} />
          ) : null}
        </>
      );
    }
    if (canCancel(booking)) return <SecondaryButton tipo="Texto" label="Cancelar reserva" disabled={!!busy} onPress={() => setAsking(true)} />;
    if (booking.status === 'confirmed') return <SecondaryButton tipo="Texto" label="Ayuda con esta reserva" onPress={() => router.push('/perfil/ayuda')} />;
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
        <Chip label={shown.label} tone={shown.tone} />
      </View>

      {stage || booking.status === 'completed' ? <StatusTimeline current={stage ? STAGE_INDEX[stage] : 4} /> : null}

      {booking.issueReport?.status === 'open' ? (
        <StatusBanner
          tipo="Info"
          title="Reportaste un problema"
          message={`${ISSUE_CATEGORIES[booking.issueReport.category]}. El equipo de Arku lo está revisando y te responderá por la app.`}
        />
      ) : null}

      {booking.evidence ? <BeforeAfter before={booking.evidence.before} after={booking.evidence.after} /> : null}

      {review ? (
        <View style={styles.rated}>
          <AppText variant="Title/20" tone="primary" accessibilityRole="header">
            Tu calificación
          </AppText>
          <ReviewCard review={review} />
          {booking.tipCents ? (
            <AppText variant="Body/14" tone="secondary">
              Dejaste {formatUSD(booking.tipCents)} de propina para {name}. ¡Gracias!
            </AppText>
          ) : null}
        </View>
      ) : null}

      {stage === 'en_route' && pro ? (
        <TrackingMap provider={pro.provider} progress={routeProgress(booking, new Date(now))} label={eta ? `Llega en ${eta} min` : 'Por llegar'} />
      ) : null}

      {booking.reschedule?.by === 'provider' && stage === 'scheduled' ? (
        <RescheduleCard booking={booking} proposal={booking.reschedule} title={`${name} propone otro horario`} message="Mismo profesional, mismo precio y el mismo código de llegada. ¿Te sirve?">
          <PrimaryButton label="Aceptar nuevo horario" loading={busy === 'reschedule'} disabled={!!busy} onPress={() => run('reschedule', () => bookings.acceptReschedule({ kind: 'customer', id: customer.id }, booking.id))} />
          <SecondaryButton label="Proponer otro día" disabled={!!busy} onPress={() => router.push({ pathname: '/reserva/[id]/horario', params: { id: booking.id } })} />
          <SecondaryButton tipo="Texto" label="Prefiero otro profesional" disabled={!!busy} onPress={() => run('decline', () => bookings.declineReschedule(customer.id, booking.id))} />
        </RescheduleCard>
      ) : null}
      {booking.reschedule?.by === 'customer' && stage === 'scheduled' ? (
        <RescheduleCard booking={booking} proposal={booking.reschedule} title={`Esperando respuesta de ${name}`} message="Le propusiste otro día. Te avisaremos cuando responda; mientras tanto sigue tu horario actual.">
          <SecondaryButton tipo="Texto" label="Cambiar mi propuesta" disabled={!!busy} onPress={() => router.push({ pathname: '/reserva/[id]/horario', params: { id: booking.id } })} />
        </RescheduleCard>
      ) : null}

      {extra ? (
        <ExtraCard
          extra={extra}
          name={name}
          busy={!!busy}
          onApprove={() => run('extra', () => bookings.decideExtra(customer.id, booking.id, extra.id, 'approve'))}
          onReject={() => run('extra', () => bookings.decideExtra(customer.id, booking.id, extra.id, 'reject'))}
        />
      ) : null}

      {booking.arrivalCode && (stage === 'scheduled' || stage === 'en_route' || stage === 'arrived') ? (
        <ArrivalCode code={booking.arrivalCode} name={name} highlight={stage === 'arrived'} />
      ) : null}

      {pro && !hidePro ? <ProviderCard card={pro} onPress={openProfile} /> : null}

      {stage ? (
        <View style={styles.contact}>
          <View style={styles.flex}>
            <SecondaryButton label="Chat" onPress={() => router.push({ pathname: '/reserva/[id]/chat', params: { id: booking.id } })} />
          </View>
          <View style={styles.flex}>
            <SecondaryButton label="Llamar" onPress={() => setCalling(true)} />
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <Detail icon="leaf" title={booking.snapshot.gardenName} detail={booking.snapshot.addressLine} />
        <Detail icon="calendar" title={whenLabel(booking)} detail="El profesional llega dentro de esa franja." />
        {approved.map((e) => (
          <Detail key={e.id} icon="sparkle" title={`${e.description} · +${formatUSD(e.priceCents)}`} detail="Extra que aprobaste." />
        ))}
        {booking.tipCents ? <Detail icon="star" title={`Propina · +${formatUSD(booking.tipCents)}`} detail={`100 % para ${name}.`} /> : null}
        <Detail
          icon="shield"
          title={approved.length || booking.tipCents ? `${formatUSD(totalPaidCents(booking))} · total` : `${formatUSD(booking.priceCents)} · precio garantizado`}
          detail={`${approved.length || booking.tipCents ? `Precio garantizado ${formatUSD(booking.priceCents)}${approved.length ? ' más extras aprobados' : ''}${booking.tipCents ? ' más propina' : ''}. ` : ''}${
            booking.isDemoPrice ? 'Precios de demostración. No se hizo ningún cobro.' : 'No se hizo ningún cobro todavía.'
          }`}
          last
        />
      </View>

      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}

      {/* DEMO: aceptar o rechazar ya se hace en Arku Pro; el día del servicio se simula hasta el bloque P2. */}
      {booking.status === 'awaiting_acceptance' ? (
        <StatusBanner tipo="Info" title="Demo: responde desde Arku Pro" message={`Ingresa a Arku Pro como ${hidePro || !pro ? 'el profesional que recibió la oferta' : name} para aceptar o rechazar la oferta. Esta pantalla se actualiza sola.`} />
      ) : stage === 'scheduled' ? (
        <Demo text="Simula el día del servicio paso a paso.">
          <SecondaryButton label={busy ? 'Simulando…' : `${name} sale`} disabled={!!busy} onPress={() => run('route', () => bookings.startRoute(booking.id, 12))} />
        </Demo>
      ) : stage === 'en_route' ? (
        <Demo text="En la app real el profesional marca «Llegué».">
          <SecondaryButton label={busy ? 'Simulando…' : `${name} llega`} disabled={!!busy} onPress={() => run('arrive', () => bookings.arrive(booking.id))} />
        </Demo>
      ) : stage === 'arrived' ? (
        <Demo text="En la app real el profesional escribe tu código para empezar.">
          <SecondaryButton
            label={busy ? 'Simulando…' : 'Ingresa tu código'}
            disabled={!!busy}
            onPress={() => run('start', () => bookings.startWork(booking.id, booking.arrivalCode ?? ''))}
          />
        </Demo>
      ) : stage === 'in_progress' ? (
        <Demo text="En la app real el profesional propone extras y termina subiendo fotos de antes y después.">
          {!extra && (booking.extras?.length ?? 0) < DEMO_EXTRAS.length ? (
            <SecondaryButton
              label={busy ? 'Simulando…' : 'Propone un extra'}
              disabled={!!busy}
              onPress={() => run('propose', () => bookings.proposeExtra(booking.id, { ...DEMO_EXTRAS[booking.extras?.length ?? 0]!, isDemoPrice: true }))}
            />
          ) : null}
          <SecondaryButton label={busy ? 'Simulando…' : 'Termina'} disabled={!!busy || !!extra} onPress={() => run('finish', () => bookings.finish(booking.id, DEMO_EVIDENCE))} />
        </Demo>
      ) : null}

      <ConfirmDialog
        visible={calling}
        title={`Llamar a ${name}`}
        message="La llamada pasa por Arku: ninguno de los dos ve el número del otro. En esta versión de prueba no se hace la llamada."
        confirmLabel="Entendido"
        onConfirm={() => setCalling(false)}
      />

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

function Demo({ text, children }: { text: string; children: ReactNode }) {
  return (
    <View style={styles.demo}>
      <AppText variant="Label/14" tone="primary">
        Demo: Arku Pro aún no hace esta parte
      </AppText>
      <AppText variant="Caption/12" tone="secondary">
        {text}
      </AppText>
      <View style={styles.demoActions}>
        {(Array.isArray(children) ? children : [children]).filter(Boolean).map((c, i) => (
          <View key={i} style={styles.flex}>
            {c}
          </View>
        ))}
      </View>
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
  contact: { flexDirection: 'row', gap: space.sm },
  rated: { gap: space.sm },
});
