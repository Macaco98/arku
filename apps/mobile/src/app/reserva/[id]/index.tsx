import { canCancel, canRepeatVisit, cardLabel, DAMAGE_COVERAGE_PERCENT, extraWishLabel, etaMinutesLeft, formatUSD, guaranteeEndsAt, ISSUE_CATEGORIES, isUnderGuarantee, needsPriceAgreement, REDO_PREFERENCES, REMINDER_WEEKS, pendingExtra, rescheduleProposalsLeft, routeProgress, totalPaidCents, type Booking, type CustomerCharge, type Invoice, type ProviderProfile, type Review } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { AppText, ArrivalCode, bookingStatus, Chip, ChoiceChip, ConfirmDialog, dayMonth, EmptyState, ExtraCard, FooterLayout, Icon, type IconName, LoadingSkeleton, countdown, PriceProposalCard, PrimaryButton, ProviderCard, providerName, RescheduleCard, ReviewCard, SecondaryButton, shortDate, StatusBanner, StatusHero, StatusTimeline, TrackingMap, whenLabel } from '@arku/app-ui';
import { BeforeAfter } from '../../../components/BeforeAfter';
import { useCustomer, useServices } from '../../../services';
import { setRebookProvider } from '../../../services/reserva';
import { useRepeatVisit } from '../../../services/useRepeatVisit';
import { openSupportChat } from '../../../services/support';

/** Cada cuánto se vuelve a leer la reserva mientras está abierta. */
const POLL_MS = 3000;

/** Página web del enlace para quien abre la puerta (Arku Admin, sin inicio de sesión). */
// Bernardo, 2026-12-01: queda arku.ec/visita; el dominio sigue pendiente.
const VISIT_URL = process.env.EXPO_PUBLIC_VISIT_URL ?? 'https://arku.ec/visita';

/** Índice en la línea de estados para cada etapa. */
const STAGE_INDEX = { scheduled: 0, en_route: 1, arrived: 2, in_progress: 3 } as const;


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
  const { repeat, busyId: repeatingId, error: repeatError } = useRepeatVisit();
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [calling, setCalling] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [review, setReview] = useState<Review>();
  const [charges, setCharges] = useState<CustomerCharge[]>([]);
  const [sharedLink, setSharedLink] = useState<string>();
  const [invoice, setInvoice] = useState<Invoice>();

  const show = useCallback(
    async (b: Booking) => {
      setBooking(b);
      setPro(b.providerId ? await bookings.getProvider(customer.id, b.providerId, b.addressId) : undefined);
      setReview(b.reviewId ? await bookings.getReview(customer.id, b.id).catch(() => undefined) : undefined);
      setCharges(b.status === 'completed' ? await bookings.bookingCharges(customer.id, b.id).catch(() => []) : []);
      setInvoice(b.status === 'completed' ? await bookings.invoiceForBooking(customer.id, b.id).catch(() => undefined) : undefined);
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
  const xlPending = booking.status === 'confirmed' && needsPriceAgreement(booking);
  const hidePro = booking.status === 'awaiting_acceptance' && booking.mode === 'arku';
  const underGuarantee = isUnderGuarantee(booking, new Date(now));
  const guaranteeEnd = guaranteeEndsAt(booking);
  const discount = booking.referralDiscount?.cents ?? 0;
  const redo = booking.issueReport?.redo;
  const share = async () => {
    setBusy('share');
    setError(undefined);
    let link: string | undefined;
    try {
      link = `${VISIT_URL}/${await bookings.shareVisit(customer.id, booking.id)}`;
      await Share.share({ message: `Viene ${pro ? providerName(pro.provider) : 'un profesional'} de Arku a cuidar el jardín (${whenLabel(booking)}). Mira quién es y el código de llegada: ${link}` });
    } catch (e) {
      // Sin menú para compartir (algunos navegadores), se muestra el enlace para copiarlo.
      if (link) setSharedLink(link);
      else setError(e instanceof Error && e.message ? e.message : 'No se pudo crear el enlace. Inténtalo de nuevo.');
    } finally {
      setBusy(undefined);
    }
  };
  const openProfile = () => pro && router.push({ pathname: '/profesional/[id]', params: { id: pro.provider.id, direccion: booking.addressId } });

  const hero = (() => {
    switch (booking.status) {
      case 'awaiting_acceptance':
        return booking.mode === 'arku'
          ? { tone: 'info' as const, icon: 'sparkle' as IconName, title: 'Buscando a tu profesional', text: `${booking.lastIssue ? 'El primero no pudo, así que se la ofrecimos a otro profesional.' : 'Le ofrecimos tu reserva al mejor profesional disponible.'} Tiene ${countdown(booking.offerExpiresAt, now)} para aceptar.` }
          : { tone: 'info' as const, icon: 'clock' as IconName, title: `Esperando a que ${name} acepte`, text: `Tiene ${countdown(booking.offerExpiresAt, now)} para responder. Te avisamos apenas acepte.` };
      case 'reassignment_pending':
        return {
          tone: 'error' as const,
          icon: 'close' as IconName,
          title:
            booking.lastIssue === 'no_providers'
              ? 'No encontramos a nadie libre'
              : booking.lastIssue === 'timeout'
                ? `${lastDeclined ?? 'El profesional'} no respondió a tiempo`
                : booking.lastIssue === 'provider_cancelled'
                  ? `${lastDeclined ?? 'El profesional'} canceló tu reserva`
                  : booking.lastIssue === 'reschedule_declined'
                    ? 'Elige a otro profesional'
                    : booking.lastIssue === 'reschedule_expired'
                      ? 'Venció el cambio de horario'
                      : `${lastDeclined ?? 'El profesional'} no puede ir en ese horario`,
          text:
            booking.lastIssue === 'no_providers'
              ? 'Nadie más está libre en ese horario. Puedes cancelar sin costo y reservar otro día.'
              : booking.lastIssue === 'timeout'
                ? 'Pasó 1 hora sin respuesta. Puedes volver a solicitarle, elegir a otro profesional o dejar que Arku elija. El precio no cambia.'
                : booking.lastIssue === 'reschedule_declined'
                  ? `No te sirvió el horario que propuso ${lastDeclined ?? 'el profesional'}. Elige a otro para tu horario original o deja que Arku elija. El precio no cambia.`
                  : booking.lastIssue === 'reschedule_expired'
                    ? 'Pasó 1 hora sin respuesta a la propuesta de horario. Elige a otro profesional para tu horario original o deja que Arku elija. El precio no cambia.'
                    : 'Elige a otro profesional o deja que Arku elija. El precio no cambia.',
        };
      case 'confirmed':
        switch (stage) {
          case 'en_route':
            return { tone: 'info' as const, icon: 'navigation' as IconName, title: `${name} va en camino`, text: eta ? `Llega en unos ${eta} min.` : 'Está por llegar.' };
          case 'arrived':
            return { tone: 'info' as const, icon: 'home' as IconName, title: `${name} llegó`, text: xlPending ? 'Primero acuerden el precio de tu jardín; después dale tu código de llegada.' : 'Dale tu código de llegada para que empiece.' };
          case 'in_progress':
            return { tone: 'info' as const, icon: 'leaf' as IconName, title: `${name} está trabajando`, text: 'Te avisamos cuando termine. Si propone un extra, lo verás aquí.' };
          default:
            if (booking.reschedule?.by === 'customer') return { tone: 'info' as const, icon: 'calendar' as IconName, title: 'Propusiste otro día', text: `Esperamos la respuesta de ${name}. Mientras tanto sigue tu horario actual.` };
            if (booking.reschedule?.by === 'provider') return { tone: 'warning' as const, icon: 'alert' as IconName, title: `${name} necesita cambiar el horario`, text: 'No puede ir en tu horario actual. Revisa su propuesta.' };
            if (booking.redoOf) return { tone: 'success' as const, icon: 'shield' as IconName, title: 'Visita de garantía confirmada', text: `${name} va a arreglar lo que no quedó bien. No tiene costo. Te avisaremos cuando salga hacia tu casa.` };
            return { tone: 'success' as const, icon: 'check' as IconName, title: '¡Reserva confirmada!', text: `${name} aceptó tu reserva. Te avisaremos cuando salga hacia tu casa.` };
        }
      case 'completed':
        return booking.redoOf
          ? { tone: 'success' as const, icon: 'shield' as IconName, title: 'Garantía cumplida', text: `${name} arregló lo que no quedó bien, sin costo.` }
          : { tone: 'success' as const, icon: 'check' as IconName, title: 'Servicio terminado', text: `${name} terminó el trabajo en tu jardín.` };
      case 'cancelled':
        return booking.cancelledBy === 'arku'
          ? { tone: 'error' as const, icon: 'close' as IconName, title: 'Arku canceló tu reserva', text: `${booking.cancelReason ?? ''} No se te cobra nada.`.trim() }
          : { tone: 'info' as const, icon: 'close' as IconName, title: 'Reserva cancelada', text: 'Se canceló sin costo.' };
    }
  })();

  const helpWithBooking = () =>
    openSupportChat(`Hola, Arku. Necesito ayuda con mi reserva de ${booking.snapshot.gardenName} (${whenLabel(booking)}). Reserva ${booking.id.slice(-6).toUpperCase()}.`);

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
      // Mismo jardín y mismo profesional: solo elige el día. Una visita de garantía se pide de nuevo eligiendo jardín.
      const rebook = canRepeatVisit(booking)
        ? () => repeat(booking)
        : () => {
            setRebookProvider(pro.provider.id);
            router.push('/cotizar');
          };
      const repeating = repeatingId === booking.id;
      const rebookLabel = canRepeatVisit(booking) ? `Repetir con ${pro.provider.firstName}` : `Pedir de nuevo a ${pro.provider.firstName}`;
      return (
        <>
          {booking.reviewId ? (
            <PrimaryButton label={rebookLabel} loading={repeating} onPress={rebook} />
          ) : (
            <>
              <PrimaryButton label={`Calificar a ${pro.provider.firstName}`} onPress={() => router.push({ pathname: '/reserva/[id]/calificar', params: { id: booking.id } })} />
              <SecondaryButton label={rebookLabel} disabled={repeating} onPress={rebook} />
            </>
          )}
          {repeatError ? <StatusBanner tipo="Error" title="No se pudo repetir" message={repeatError} /> : null}
          {underGuarantee && !booking.issueReport ? (
            <SecondaryButton tipo="Texto" label="Reportar un problema" onPress={() => router.push({ pathname: '/reserva/[id]/problema', params: { id: booking.id } })} />
          ) : null}
        </>
      );
    }
    if (canCancel(booking)) return <SecondaryButton tipo="Texto" label="Cancelar reserva" disabled={!!busy} onPress={() => setAsking(true)} />;
    if (booking.status === 'confirmed') return <SecondaryButton tipo="Texto" label="Ayuda con esta reserva" onPress={helpWithBooking} />;
    return <PrimaryButton label="Ir a Inicio" onPress={() => router.navigate('/inicio')} />;
  })();

  return (
    <FooterLayout footer={footer}>
      <StatusHero tone={hero.tone} icon={hero.icon} title={hero.title} text={hero.text}>
        <Chip label={shown.label} tone={shown.tone} icon={shown.icon} />
      </StatusHero>

      {stage || booking.status === 'completed' ? <StatusTimeline current={stage ? STAGE_INDEX[stage] : 4} /> : null}

      {booking.status === 'completed' && !booking.redoOf && underGuarantee && !booking.issueReport && guaranteeEnd ? (
        <StatusBanner
          tipo="Info"
          title="Bien hecho o lo volvemos a hacer"
          message={`Si algo no quedó bien, repórtalo hasta el ${dayMonth(guaranteeEnd.toISOString().slice(0, 10))} y lo arreglamos sin costo. Si algo se dañó, Arku paga el ${DAMAGE_COVERAGE_PERCENT} % de la reparación.`}
        />
      ) : null}
      {booking.issueReport?.status === 'open' ? (
        <StatusBanner
          tipo="Info"
          title={redo ? 'Pediste que se vuelva a hacer' : 'Reportaste un problema'}
          message={
            redo
              ? `${REDO_PREFERENCES[redo.preference]}. Día que prefieres: ${whenLabel(redo)}. Te avisamos por la app cuando Arku asigne al profesional.`
              : `${ISSUE_CATEGORIES[booking.issueReport.category]}. El equipo de Arku lo está revisando y te responderá por la app.`
          }
        />
      ) : null}
      {booking.issueReport?.status === 'resolved' && booking.issueReport.resolution ? (
        <StatusBanner
          tipo="Éxito"
          title={redo?.bookingId ? 'Arku asignó tu visita de garantía' : 'Arku revisó tu reporte'}
          message={booking.issueReport.resolution}
          actionLabel={redo?.bookingId ? 'Ver visita de garantía' : undefined}
          onAction={redo?.bookingId ? () => router.push({ pathname: '/reserva/[id]', params: { id: redo.bookingId! } }) : undefined}
        />
      ) : null}

      {booking.evidence ? <BeforeAfter before={booking.evidence.before} after={booking.evidence.after} /> : null}

      {booking.providerNote ? (
        <View style={styles.note}>
          <AppText variant="Label/14" tone="primary">
            Nota de {name}
          </AppText>
          <AppText variant="Body/14" tone="body">
            {booking.providerNote}
          </AppText>
          <AppText variant="Caption/12" tone="secondary">
            Queda guardada en el historial de {booking.snapshot.gardenName}.
          </AppText>
        </View>
      ) : null}

      {booking.status === 'completed' ? (
        <View style={styles.stack}>
          <AppText variant="Title/20" tone="primary" accessibilityRole="header">
            Próximo mantenimiento
          </AppText>
          {booking.reminder ? (
            <>
              <AppText variant="Body/14" tone="secondary">
                {booking.reminder.sentAt
                  ? 'Ya te avisamos. Reserva cuando quieras.'
                  : `Te avisaremos el ${dayMonth(booking.reminder.remindAt.slice(0, 10))}, en ${booking.reminder.weeks} semanas.`}
              </AppText>
              {!booking.reminder.sentAt ? (
                <SecondaryButton tipo="Texto" label="Quitar recordatorio" disabled={!!busy} onPress={() => run('reminder', () => bookings.cancelReminder(customer.id, booking.id))} />
              ) : null}
            </>
          ) : (
            <>
              <AppText variant="Body/14" tone="secondary">
                ¿Te recordamos cuándo toca volver a cuidarlo?
              </AppText>
              <View style={styles.chips}>
                {REMINDER_WEEKS.map((w) => (
                  <ChoiceChip key={w} label={`En ${w} semanas`} selected={false} onPress={() => run('reminder', () => bookings.remindMe(customer.id, booking.id, w))} />
                ))}
              </View>
            </>
          )}
        </View>
      ) : null}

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
        <RescheduleCard booking={booking} proposal={booking.reschedule} now={now} title={`${name} propone otro horario${booking.reschedule.reason === 'rain' ? ' por lluvia' : ''}`} message={`Mismo profesional, mismo precio y el mismo código de llegada. ${rescheduleProposalsLeft(booking) > 0 ? '¿Te sirve?' : 'Fue la última propuesta: acéptala o elige a otro profesional.'}`}>
          <PrimaryButton label="Aceptar nuevo horario" loading={busy === 'reschedule'} disabled={!!busy} onPress={() => run('reschedule', () => bookings.acceptReschedule({ kind: 'customer', id: customer.id }, booking.id))} />
          {rescheduleProposalsLeft(booking) > 0 ? <SecondaryButton label="Proponer otro día" disabled={!!busy} onPress={() => router.push({ pathname: '/reserva/[id]/horario', params: { id: booking.id } })} /> : null}
          <SecondaryButton tipo="Texto" label="Prefiero otro profesional" disabled={!!busy} onPress={() => run('decline', () => bookings.declineReschedule(customer.id, booking.id))} />
        </RescheduleCard>
      ) : null}
      {booking.reschedule?.by === 'customer' && stage === 'scheduled' ? (
        <RescheduleCard booking={booking} proposal={booking.reschedule} now={now} title={`Esperando respuesta de ${name}`} message="Le propusiste otro día; mientras tanto sigue tu horario actual. Si no responde en 1 hora, podrás elegir a otro profesional.">
          {rescheduleProposalsLeft(booking) > 0 ? <SecondaryButton tipo="Texto" label="Cambiar mi propuesta" disabled={!!busy} onPress={() => router.push({ pathname: '/reserva/[id]/horario', params: { id: booking.id } })} /> : null}
        </RescheduleCard>
      ) : null}

      {booking.priceAgreement?.status === 'proposed' && booking.status === 'confirmed' ? (
        <PriceProposalCard agreement={booking.priceAgreement} title={`${name} propone el precio de tu jardín`} message="Tu jardín es XL, así que el precio se acuerda al verlo. Si lo aceptas, empieza el trabajo; si no, pueden conversarlo por el chat.">
          <PrimaryButton label={`Aceptar ${formatUSD(booking.priceAgreement.proposedCents)}`} loading={busy === 'price'} disabled={!!busy} onPress={() => run('price', () => bookings.decidePrice(customer.id, booking.id, 'accept'))} />
          <SecondaryButton tipo="Texto" label="No acepto este precio" disabled={!!busy} onPress={() => run('price', () => bookings.decidePrice(customer.id, booking.id, 'reject'))} />
        </PriceProposalCard>
      ) : null}
      {xlPending && booking.priceAgreement?.status !== 'proposed' ? (
        <StatusBanner
          tipo="Info"
          title={booking.priceAgreement?.status === 'rejected' ? 'No aceptaste el precio propuesto' : 'El precio se acuerda con el profesional'}
          message={
            booking.priceAgreement?.status === 'rejected'
              ? `${name} puede proponer otro precio. Si no llegan a un acuerdo, puedes cancelar sin costo.`
              : `Tu jardín es XL: ${name} te propondrá el precio al verlo y empieza solo si lo aceptas. Referencia: ${formatUSD(booking.priceCents)}.`
          }
        />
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

      {stage === 'scheduled' || stage === 'en_route' ? (
        <View style={styles.stack}>
          <SecondaryButton label={busy === 'share' ? 'Preparando enlace…' : 'Avisar a quien abre la puerta'} disabled={!!busy} onPress={share} />
          <AppText variant="Caption/12" tone="secondary">
            Envía un enlace al guardia o a quien esté en casa. Lo abre en el navegador, sin la app, y ve quién llega y tu código. Deja de funcionar al terminar la visita.
          </AppText>
          {sharedLink ? (
            <AppText variant="Body/14" tone="primary" selectable>
              Copia y envía este enlace: {sharedLink}
            </AppText>
          ) : null}
        </View>
      ) : null}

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
        {booking.extraWish ? <Detail icon="note" title={`Pediste además: ${extraWishLabel(booking.extraWish)}`} detail="Si es un extra, el profesional te dice cuánto cuesta y solo se hace si lo apruebas." /> : null}
        {approved.map((e) => (
          <Detail key={e.id} icon="sparkle" title={`${e.description} · +${formatUSD(e.priceCents)}`} detail="Extra que aprobaste." />
        ))}
        {booking.tipCents && !charges.some((c) => c.part === 'tip') ? <Detail icon="star" title={`Propina · +${formatUSD(booking.tipCents)}`} detail={`100 % para ${name}.`} /> : null}
        {booking.payment && charges.length ? (
          charges.map((c) => (
            <Detail
              key={c.part}
              icon={c.part === 'tip' ? 'star' : 'card'}
              title={`${c.part === 'tip' ? 'Propina, cobro aparte' : 'Cobro del servicio'} · ${formatUSD(c.cents)}`}
              detail={`${shortDate(c.chargedAt)}, a tu ${cardLabel(booking.payment!)}. ${c.part === 'tip' ? `Cuando calificaste. 100 % para ${name}.` : `Cuando ${name} terminó.`}`}
            />
          ))
        ) : booking.payment ? (
          <Detail icon="card" title={`Pagas con ${cardLabel(booking.payment)}`} detail="Se cobra cuando el profesional termine el trabajo. Si dejas propina al calificar, se cobra aparte." />
        ) : null}
        {booking.redoOf ? (
          <Detail icon="shield" title="Sin costo · garantía de Arku" detail="Esta visita arregla lo que no quedó bien. No se cobra nada." last />
        ) : (
        <Detail
          icon="shield"
          title={
            xlPending
              ? `${formatUSD(booking.priceCents)} · precio de referencia`
              : approved.length || booking.tipCents || discount
                ? `${formatUSD(totalPaidCents(booking))} · total`
                : `${formatUSD(booking.priceCents)} · precio ${booking.priceAgreement?.status === 'accepted' ? 'acordado' : 'garantizado'}`
          }
          detail={`${approved.length || booking.tipCents || discount ? `Precio ${booking.priceAgreement?.status === 'accepted' ? 'acordado' : xlPending ? 'de referencia' : 'garantizado'} ${formatUSD(booking.priceCents)}${approved.length ? ' más extras aprobados' : ''}${discount ? `, menos ${formatUSD(discount)} de descuento por invitación` : ''}${booking.tipCents ? ', más propina' : ''}. ` : ''}${
            charges.length ? 'En esta versión de prueba los cobros son simulados.' : booking.isDemoPrice ? 'Precios de demostración. No se hizo ningún cobro.' : 'No se hizo ningún cobro todavía.'
          }`}
          last
        />
        )}
      </View>

      {invoice ? (
        <SecondaryButton label={`Ver factura N.º ${invoice.number}`} onPress={() => router.push({ pathname: '/factura/[id]', params: { id: invoice.id } })} />
      ) : null}

      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}

      {/* DEMO: en la vista previa, todo lo del profesional se hace en Arku Pro, al lado. */}
      {booking.status === 'awaiting_acceptance' ? (
        <StatusBanner tipo="Info" title="Demo: responde desde Arku Pro" message={`Ingresa a Arku Pro como ${hidePro || !pro ? 'el profesional que recibió la oferta' : name} para aceptar o rechazar la oferta. Esta pantalla se actualiza sola.`} />
      ) : stage && stage !== 'in_progress' ? (
        <StatusBanner tipo="Info" title="Demo: sigue el día del servicio desde Arku Pro" message={`Ingresa a Arku Pro como ${name}: ahí marca que salió, que llegó, escribe tu código y termina. Esta pantalla se actualiza sola.`} />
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
  card: { borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'], boxShadow: elevation[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  last: { borderBottomWidth: 0 },
  contact: { flexDirection: 'row', gap: space.sm },
  rated: { gap: space.sm },
  note: { gap: space.xs, padding: space.md, borderRadius: radius.lg, backgroundColor: color['bg/brand-soft'] },
  stack: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
