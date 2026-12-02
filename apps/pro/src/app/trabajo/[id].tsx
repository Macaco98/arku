import { canReschedule, extraPayBreakdown, extraWishLabel, formatUSD, providerPriceFromClient, isValidArrivalCode, needsPriceAgreement, parseUSD, pendingExtra, rescheduleProposalsLeft, type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AppText,
  bookingStatus,
  ChoiceChip,
  Chip,
  CodeInput,
  ConfirmDialog,
  DemoGardenPhoto,
  DetailRow,
  EmptyState,
  FooterLayout,
  LoadingSkeleton,
  PayBox,
  PriceProposalCard,
  PrimaryButton,
  RescheduleCard,
  ReviewCard,
  SecondaryButton,
  SIZE_NAMES,
  StatusBanner,
  StatusTimeline,
  TextField,
  whenLabel,
} from '@arku/app-ui';
import { usePro, useProvider } from '../../services';
import { usePolling } from '../../services/usePolling';

/** Minutos que el profesional puede elegir al salir. */
const ETA_OPTIONS = [10, 20, 30, 45];
const STAGE_INDEX = { scheduled: 0, en_route: 1, arrived: 2, in_progress: 3 } as const;

/** P07 · Trabajo aceptado y P16–P19 · Día del servicio: salir, llegar, código, precio XL, extras y terminar. */
export default function Trabajo() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [job, setJob] = useState<ProviderJob>();
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [eta, setEta] = useState(20);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState(false);
  const [price, setPrice] = useState('');
  const [priceError, setPriceError] = useState<string>();

  const load = useCallback(async () => {
    try {
      setJob(await bookings.getJob(provider.id, id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [bookings, provider.id, id]);
  usePolling(load, !busy);

  const run = async (kind: string, action: () => Promise<unknown>) => {
    setBusy(kind);
    setError(undefined);
    try {
      await action();
      await load();
      return true;
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
      return false;
    } finally {
      setBusy(undefined);
    }
  };

  const proposeTime = () => router.push({ pathname: '/horario/[id]', params: { id } });

  const cancelJob = async () => {
    setAsking(false);
    if (await run('cancel', () => bookings.cancelByProvider(provider.id, id))) router.replace('/inicio');
  };

  const startWork = async () => {
    setCodeError(false);
    const ok = await run('start', () => bookings.startWork(provider.id, id, code));
    if (!ok) {
      setCodeError(true);
      setCode('');
    }
  };

  const proposePrice = async () => {
    const cents = parseUSD(price);
    if (!cents) {
      setPriceError('Escribe el precio en dólares, por ejemplo 120.');
      return;
    }
    setPriceError(undefined);
    if (await run('price', () => bookings.proposePrice(provider.id, id, cents))) setPrice('');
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
  const completed = booking.status === 'completed';
  const confirmed = booking.status === 'confirmed';
  const stage = confirmed ? (booking.stage ?? 'scheduled') : undefined;
  const xlPending = confirmed && needsPriceAgreement(booking);
  const agreement = booking.priceAgreement;
  const extra = pendingExtra(booking);
  const approved = (booking.extras ?? []).filter((e) => e.status === 'approved');
  const canCancelJob = confirmed && (stage === 'scheduled' || stage === 'en_route' || (stage === 'arrived' && xlPending));
  const proposal = booking.reschedule;
  const proposalsLeft = rescheduleProposalsLeft(booking);
  const canPropose = canReschedule(booking) && !proposal && proposalsLeft > 0;
  const howToArrive = [address.reference && `Referencia: ${address.reference}`, address.arrivalInstructions].filter(Boolean).join('\n');
  const customer = job.customerName;

  const mainAction = (() => {
    switch (stage) {
      case 'scheduled':
        return <PrimaryButton label={`Salí, llego en ${eta} min`} loading={busy === 'route'} disabled={!!busy} onPress={() => run('route', () => bookings.startRoute(provider.id, id, eta))} />;
      case 'en_route':
        return <PrimaryButton label="Llegué" loading={busy === 'arrive'} disabled={!!busy} onPress={() => run('arrive', () => bookings.arrive(provider.id, id))} />;
      case 'arrived':
        return xlPending ? null : (
          <PrimaryButton label="Empezar trabajo" loading={busy === 'start'} disabled={!!busy || !isValidArrivalCode(code)} onPress={startWork} />
        );
      case 'in_progress':
        return (
          <>
            <PrimaryButton label="Terminar trabajo" disabled={!!busy || !!extra} onPress={() => router.push({ pathname: '/terminar/[id]', params: { id } })} />
            {!extra && !booking.redoOf ? <SecondaryButton label="Proponer un extra" disabled={!!busy} onPress={() => router.push({ pathname: '/extra/[id]', params: { id } })} /> : null}
          </>
        );
      default:
        return <PrimaryButton label="Volver a Inicio" onPress={() => router.navigate('/inicio')} />;
    }
  })();

  return (
    <FooterLayout
      footer={mainAction ? <View style={styles.actions}>{mainAction}</View> : undefined}
    >
      <View style={styles.heading}>
        <Chip label={status.label} tone={status.tone} icon={status.icon} />
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          {customer}
        </AppText>
        <AppText tone="secondary">{whenLabel(booking)}</AppText>
      </View>

      {stage || completed ? <StatusTimeline current={stage ? STAGE_INDEX[stage] : 4} /> : null}

      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}

      {proposal?.by === 'provider' ? (
        <RescheduleCard booking={booking} proposal={proposal} title={`Esperando respuesta de ${customer}`} message="Le propusiste otro horario; mientras tanto sigue el horario actual. Si no responde en 1 hora, Arku le pedirá que elija a otro profesional.">
          {proposalsLeft > 0 ? <SecondaryButton tipo="Texto" label="Cambiar mi propuesta" disabled={!!busy} onPress={proposeTime} /> : null}
        </RescheduleCard>
      ) : null}
      {proposal?.by === 'customer' ? (
        <RescheduleCard booking={booking} proposal={proposal} title={`${customer} propone otro horario`} message={proposalsLeft > 0 ? 'Acéptalo si puedes ir, o propón otro que te sirva. Si no respondes en 1 hora, el cliente buscará a otro profesional.' : 'Fue la última propuesta: acéptala si puedes ir o cancela el trabajo. Si no respondes en 1 hora, el cliente buscará a otro profesional.'}>
          <PrimaryButton label="Aceptar nuevo horario" loading={busy === 'reschedule'} disabled={!!busy} onPress={() => run('reschedule', () => bookings.acceptReschedule({ kind: 'provider', id: provider.id }, id))} />
          {proposalsLeft > 0 ? <SecondaryButton label="Proponer otro horario" disabled={!!busy} onPress={proposeTime} /> : null}
        </RescheduleCard>
      ) : null}

      {/* P16 · Antes de salir: cuánto tarda en llegar. */}
      {stage === 'scheduled' && !proposal ? (
        <View style={styles.step}>
          <AppText variant="Body/16 Strong" tone="primary">
            ¿En cuánto llegas?
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            Cuando salgas hacia la casa, avísale a {customer.replace(/\.$/, '')}: le diremos en cuánto llegas.
          </AppText>
          <View style={styles.chips}>
            {ETA_OPTIONS.map((m) => (
              <ChoiceChip key={m} label={`${m} min`} selected={eta === m} onPress={() => setEta(m)} />
            ))}
          </View>
        </View>
      ) : null}
      {stage === 'en_route' ? (
        <StatusBanner tipo="Info" title={`${customer} sabe que vas en camino`} message="Marca «Llegué» cuando estés en la dirección. Si te retrasas, escríbele por el chat." />
      ) : null}

      {/* P18 · Jardín XL: el precio se acuerda al verlo, antes de empezar. */}
      {stage === 'arrived' && xlPending ? (
        agreement?.status === 'proposed' ? (
          <PriceProposalCard side="pro" agreement={agreement} title={`Esperando que ${customer} acepte`} message="Le enviamos tu precio. Cuando lo acepte, pídele el código de llegada para empezar." />
        ) : (
          <View style={styles.step}>
            <AppText variant="Body/16 Strong" tone="primary">
              {agreement?.status === 'rejected' ? `${customer} no aceptó ${formatUSD(agreement.proposedProviderCents ?? providerPriceFromClient(agreement.proposedCents))}` : 'Propón el precio del jardín'}
            </AppText>
            <AppText variant="Body/14" tone="secondary">
              {agreement?.status === 'rejected'
                ? 'Conversen por el chat y propón otro precio. Si no llegan a un acuerdo, puedes cancelar el trabajo.'
                : `Es un jardín XL: revísalo y propón el precio. ${customer} tiene que aceptarlo antes de que empieces. Referencia: ${formatUSD(providerPriceFromClient(booking.priceCents))}.`}
            </AppText>
            <TextField label="Precio en dólares" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="Ej.: 120" error={priceError} />
            <PrimaryButton label="Proponer precio" loading={busy === 'price'} disabled={!!busy || !price.trim()} onPress={proposePrice} />
          </View>
        )
      ) : null}

      {/* P17 · Llegó: el cliente le da el código de 4 dígitos. */}
      {stage === 'arrived' && !xlPending ? (
        <View style={styles.step}>
          <AppText variant="Body/16 Strong" tone="primary">
            Pídele el código de llegada
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            {customer} lo ve en su app. Así sabe que eres la persona que Arku envió.
          </AppText>
          <CodeInput value={code} onChange={(v) => { setCode(v); setCodeError(false); }} length={4} error={codeError} busy={busy === 'start'} autoFocus={false} />
        </View>
      ) : null}

      {booking.redoOf && !cancelled ? (
        <StatusBanner
          tipo="Advertencia"
          title="Visita de garantía"
          message={`${customer} reportó que algo no quedó bien. Arréglalo sin costo para el cliente: Arku te paga esta visita y no se proponen extras.`}
        />
      ) : null}

      {/* P19 · Trabajando: extras y fotos. */}
      {stage === 'in_progress' && extra ? (
        <StatusBanner tipo="Advertencia" title={`Esperando que ${customer} responda el extra`} message={`${extra.description} · ${formatUSD(extra.priceCents)} (recibes ${formatUSD(extraPayBreakdown(extra).providerCents)}). No lo hagas hasta que lo apruebe. Podrás terminar cuando responda.`} />
      ) : null}
      {stage === 'in_progress' && !extra ? (
        <StatusBanner
          tipo="Info"
          title="Al terminar, sube las fotos"
          message={`Necesitas al menos una foto de cómo quedó el jardín.${booking.redoOf ? '' : ' Si ves algo más que hacer, propón un extra: solo lo haces si el cliente lo aprueba.'}`}
        />
      ) : null}

      {completed ? (
        <View style={styles.step}>
          <AppText variant="Body/16 Strong" tone="primary">
            ¡Trabajo terminado!
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            {job.review ? 'Así calificó tu trabajo:' : `Le pedimos a ${customer} que califique tu trabajo.`}
          </AppText>
          {booking.evidence ? (
            <View style={styles.photos}>
              {[...booking.evidence.before, ...booking.evidence.after].map((k) => (
                <View key={k} style={styles.photo}>
                  {k.startsWith('demo/') ? <DemoGardenPhoto storageKey={k} /> : null}
                </View>
              ))}
            </View>
          ) : null}
          {job.review ? <ReviewCard review={job.review} /> : null}
          {booking.tipCents ? (
            <AppText variant="Body/14" tone="secondary">
              {customer} te dejó {formatUSD(booking.tipCents)} de propina.
            </AppText>
          ) : null}
        </View>
      ) : null}

      {!cancelled ? <PayBox job={job} /> : null}
      {xlPending ? (
        <AppText variant="Caption/12" tone="secondary">
          Tu pago se calcula con el precio que acuerden.
        </AppText>
      ) : null}
      {cancelled ? <StatusBanner tipo="Advertencia" title="Esta reserva se canceló" message="Ya no tienes que ir. Quedó libre ese horario en tu agenda." /> : null}

      <View style={styles.card}>
        <DetailRow icon="pin" label="Dirección" value={address.line} note={howToArrive || undefined} />
        <DetailRow icon="leaf" label="Jardín" value={`${garden.name} · ${SIZE_NAMES[booking.snapshot.sizeBand]}`} note={garden.accessNotes || undefined} />
        {booking.extraWish ? <DetailRow icon="note" label="El cliente pidió además" value={extraWishLabel(booking.extraWish)} note="Si es un extra, propónlo con su precio durante el trabajo. Solo se hace si el cliente lo aprueba." /> : null}
        {approved.map((e) => (
          <DetailRow key={e.id} icon="sparkle" label="Extra aprobado" value={`${e.description} · ${formatUSD(e.priceCents)}`} note={`Recibes ${formatUSD(extraPayBreakdown(e).providerCents)} (90 %)`} />
        ))}
        {stage === 'scheduled' || stage === 'en_route' ? (
          <DetailRow icon="key" label="Código de llegada" value="Pídeselo al cliente al llegar" note="Son 4 dígitos que el cliente ve en su app. Con ese código empiezas el trabajo." />
        ) : null}
      </View>

      {confirmed ? <SecondaryButton label={`Chat con ${customer}`} onPress={() => router.push({ pathname: '/chat/[id]', params: { id } })} /> : null}

      {/* Cambios del trabajo: fuera del pie, para que la acción del momento sea la única fija abajo. */}
      {canPropose || canCancelJob ? (
        <View style={styles.changes}>
          <AppText variant="Body/16 Strong" tone="primary" accessibilityRole="header">
            ¿No puedes ir?
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            {canPropose ? `Propón otro horario a ${customer.replace(/\.$/, '')}; si no te sirve ningún día, cancela el trabajo.` : `Si no pueden acordar, cancela el trabajo y ${customer} elegirá a otro profesional.`}
          </AppText>
          {canPropose ? <SecondaryButton label="Proponer otro horario" disabled={!!busy} onPress={proposeTime} /> : null}
          {canCancelJob ? <SecondaryButton tipo="Texto" label={busy === 'cancel' ? 'Cancelando…' : 'Cancelar trabajo'} disabled={!!busy} onPress={() => setAsking(true)} /> : null}
        </View>
      ) : null}

      <ConfirmDialog
        visible={asking}
        title="¿Cancelar este trabajo?"
        message={
          stage === 'arrived'
            ? `Le avisaremos a ${customer} que no llegaron a un acuerdo de precio, para que elija a otro profesional.`
            : `Le avisaremos a ${customer} para que elija a otro profesional. Si puedes ir otro día, mejor propón otro horario. Cancelar seguido puede hacer que recibas menos ofertas.`
        }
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
  changes: { gap: space.sm, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: color['border/default'] },
  heading: { gap: space.sm, alignItems: 'flex-start' },
  step: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  photo: { width: 72, height: 72, borderRadius: radius.md, overflow: 'hidden', backgroundColor: color['bg/subtle'] },
  card: { gap: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
});
