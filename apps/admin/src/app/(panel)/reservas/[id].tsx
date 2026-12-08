import { BUYER_ID_KINDS, cardLabel, DAMAGE_COVERAGE_PERCENT, extraPayBreakdown, ISSUE_CATEGORIES, serviceChargeCents, providerPayBreakdown, REDO_PREFERENCES, type ExtraRequest, type Provider, type RedoPreference, type ServiceWindow } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Chip, EmptyState, Icon, InvoiceSummary, LoadingSkeleton, PrimaryButton, SecondaryButton, StatusBanner, TextField, Toast } from '@arku/app-ui';
import { ActivityCard } from '../../../components/ActivityList';
import { adminStatus, Card, Field, ListRow, money, Page, when } from '../../../components/ui';
import { useAdmin, useLive } from '../../../services';

/** Primero lo que pidió el cliente: el mismo profesional, o cualquiera menos él. */
const redoRank = (p: Provider, original: string | undefined, preference: RedoPreference) => ((p.id === original) === (preference === 'same') ? 0 : 1);

const phone = (p?: string) => (p ? `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}` : '—');

/** A04 · Detalle de reserva: datos, montos y lo que el equipo puede hacer. */
export default function Reserva() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { admin, bookings } = useAdmin();
  const { data: row, error, refresh } = useLive(useCallback(() => admin.getBooking(id), [admin, id]));
  const [free, setFree] = useState<Provider[]>();
  /** Profesionales libres para la visita de garantía. */
  const [redoFree, setRedoFree] = useState<Provider[]>();
  const [dialog, setDialog] = useState<'cancel' | 'resolve'>();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [toast, setToast] = useState<string>();

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    setActionError(undefined);
    try {
      await fn();
      setDialog(undefined);
      setText('');
      setFree(undefined);
      setRedoFree(undefined);
      setToast(done);
      setTimeout(() => setToast(undefined), 4000);
      refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo completar.');
    } finally {
      setBusy(undefined);
    }
  };

  const loadFree = async () => {
    setBusy('free');
    setActionError(undefined);
    try {
      setFree(await bookings.freeProvidersFor(id));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No pudimos buscar profesionales.');
    } finally {
      setBusy(undefined);
    }
  };

  const loadRedoFree = async (slot: { date: string; window: ServiceWindow }) => {
    setBusy('redo');
    setActionError(undefined);
    try {
      setRedoFree(await bookings.freeProvidersForRedo(id, slot));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No pudimos buscar profesionales.');
    } finally {
      setBusy(undefined);
    }
  };

  if (error && !row) {
    return (
      <Page title="Reserva">
        <EmptyState tone="peligro" icon="alert" title="No encontramos esta reserva" message="Puede que se haya borrado. Vuelve a la lista." actionLabel="Ver reservas" onAction={() => router.navigate('/reservas')} />
      </Page>
    );
  }
  if (!row) {
    return (
      <Page title="Reserva">
        <LoadingSkeleton count={3} />
      </Page>
    );
  }

  const b = row.booking;
  const s = adminStatus(b);
  const pay = providerPayBreakdown(b);
  const clientCents = serviceChargeCents(b);
  const canReassign = b.status === 'reassignment_pending' || b.status === 'awaiting_acceptance';
  const canCancel = (b.status === 'reassignment_pending' || b.status === 'awaiting_acceptance' || b.status === 'confirmed') && b.stage !== 'in_progress';
  const issue = b.issueReport;

  return (
    <Page
      title={`${b.snapshot.gardenName} · ${row.customerName}`}
      subtitle={when(b)}
      action={<SecondaryButton tipo="Texto" label="Volver a reservas" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/reservas'))} />}
    >
      <View style={styles.statusRow}>
        <Chip label={s.label} tone={s.tone} icon={s.icon} />
        {b.mode === 'arku' ? <Chip label="Arku eligió al profesional" /> : <Chip label="El cliente eligió al profesional" />}
        {b.redoOf ? <Chip label="Visita de garantía · la paga Arku" tone="marca" /> : null}
        {b.snapshot.sizeBand === 'XL' ? <Chip label={b.priceAgreement?.status === 'accepted' ? 'Precio XL acordado' : 'Precio XL por acordar'} tone="acento" /> : null}
      </View>

      {actionError ? <StatusBanner tipo="Error" title="No se pudo completar" message={actionError} /> : null}
      {b.status === 'reassignment_pending' ? (
        <StatusBanner tipo="Advertencia" title="Esta reserva no tiene profesional" message="El cliente también puede elegir a otro desde su app. Si lo haces tú, le avisamos." />
      ) : null}
      {b.status === 'cancelled' && b.cancelReason ? <StatusBanner tipo="Info" title="Cancelada por Arku" message={b.cancelReason} /> : null}

      {canReassign || canCancel ? (
        <Card title="Acciones">
          <View style={styles.actions}>
            {canReassign ? (
              <View style={styles.action}>
                <PrimaryButton label={b.status === 'reassignment_pending' ? 'Buscar profesional' : 'Ofrecer a otro profesional'} loading={busy === 'free'} onPress={() => loadFree()} />
              </View>
            ) : null}
            {canCancel ? (
              <View style={styles.action}>
                <SecondaryButton label="Cancelar reserva" onPress={() => setDialog('cancel')} />
              </View>
            ) : null}
          </View>
          {free ? (
            free.length ? (
              <View>
                <AppText variant="Label/14" tone="secondary">
                  Libres en {row.zoneName}, {when(b, true)}:
                </AppText>
                {free.map((p, i) => (
                  <ListRow
                    key={p.id}
                    title={`${p.firstName} ${p.lastName}`}
                    detail={`${p.yearsExperience} años de experiencia · ${p.jobsCompleted} trabajos con Arku`}
                    last={i === free.length - 1}
                    right={<SecondaryButton tipo="Texto" label={busy === p.id ? 'Ofreciendo…' : 'Ofrecer'} disabled={!!busy} onPress={() => run(p.id, () => admin.offerBooking(b.id, p.id), `Le ofrecimos la reserva a ${p.firstName}. Tiene 1 hora para responder.`)} />}
                  />
                ))}
              </View>
            ) : (
              <AppText tone="secondary">No hay profesionales libres en esa zona y horario. Puedes cancelar la reserva o pedirle al cliente que elija otro día.</AppText>
            )
          ) : null}
        </Card>
      ) : null}

      {issue ? (
        <Card title={issue.status === 'open' ? 'Problema reportado · abierto' : 'Problema reportado · resuelto'} action={issue.status === 'open' ? <SecondaryButton tipo="Texto" label="Resolver" onPress={() => setDialog('resolve')} /> : undefined}>
          <Field label={ISSUE_CATEGORIES[issue.category]} value={issue.detail} />
          {issue.category === 'damage' ? (
            <StatusBanner tipo="Info" title={`Protección por daños: Arku cubre el ${DAMAGE_COVERAGE_PERCENT} %`} message="Si el daño o la pérdida fue durante la visita, Arku paga la reparación o reposición. Escribe en la resolución qué se pagó y cuándo." />
          ) : null}
          {issue.redo ? <Field label="Garantía: volver a hacer sin costo" value={`${REDO_PREFERENCES[issue.redo.preference]} · ${when(issue.redo)}`} /> : null}
          {issue.resolution ? <Field label="Lo que hizo Arku" value={issue.resolution} /> : null}
          {issue.redo?.bookingId ? <SecondaryButton tipo="Texto" label="Ver visita de garantía" onPress={() => router.push(`/reservas/${issue.redo!.bookingId}`)} /> : null}
          {issue.status === 'open' && issue.redo ? (
            <View style={styles.actions}>
              <View style={styles.action}>
                <PrimaryButton label="Asignar visita de garantía" loading={busy === 'redo'} onPress={() => loadRedoFree(issue.redo!)} />
              </View>
            </View>
          ) : null}
          {issue.status === 'open' && issue.redo && redoFree ? (
            redoFree.length ? (
              <View>
                <AppText variant="Label/14" tone="secondary">
                  Libres en {row.zoneName}, {when(issue.redo, true)}:
                </AppText>
                {[...redoFree]
                  .sort((x, y) => redoRank(x, b.providerId, issue.redo!.preference) - redoRank(y, b.providerId, issue.redo!.preference))
                  .map((p, i) => (
                    <ListRow
                      key={p.id}
                      title={`${p.firstName} ${p.lastName}${p.id === b.providerId ? ' · hizo el trabajo' : ''}`}
                      detail={`${p.yearsExperience} años de experiencia · ${p.jobsCompleted} trabajos con Arku`}
                      last={i === redoFree.length - 1}
                      right={
                        <SecondaryButton
                          tipo="Texto"
                          label={busy === `redo-${p.id}` ? 'Asignando…' : 'Asignar'}
                          disabled={!!busy}
                          onPress={() => run(`redo-${p.id}`, () => admin.assignRedo(b.id, { providerId: p.id, date: issue.redo!.date, window: issue.redo!.window }), `Asignamos a ${p.firstName}. Avisamos al cliente y al profesional.`)}
                        />
                      }
                    />
                  ))}
              </View>
            ) : (
              <AppText tone="secondary">Nadie está libre en el día que pidió el cliente. Escríbele para acordar otro día y resuelve el reporte con lo que acuerden.</AppText>
            )
          ) : null}
        </Card>
      ) : null}

      <View style={styles.cols}>
        <Card title="Cliente" half>
          <Field label="Nombre" value={row.customerName} />
          <Field label="Celular" value={phone(row.customerPhone)} />
          <Field label="Dirección" value={b.snapshot.addressLine} />
          {b.snapshot.arrivalInstructions ? <Field label="Al llegar" value={b.snapshot.arrivalInstructions} /> : null}
          <SecondaryButton tipo="Texto" label="Ver cliente" onPress={() => router.push(`/clientes/${b.customerId}`)} />
        </Card>
        <Card title="Profesional" half>
          {row.providerName ? (
            <>
              <Field label="Nombre" value={row.providerName} />
              <Field label="Celular" value={phone(row.providerPhone)} />
              <SecondaryButton tipo="Texto" label="Ver profesional" onPress={() => router.push(`/profesionales/${b.providerId}`)} />
            </>
          ) : (
            <AppText tone="secondary">Todavía sin profesional.</AppText>
          )}
        </Card>
      </View>

      <View style={styles.cols}>
        <Card title="Jardín" half>
          <Field label="Tamaño" value={`${b.snapshot.sizeBand} · ${b.snapshot.photoCount} ${b.snapshot.photoCount === 1 ? 'foto' : 'fotos'}`} />
          <Field label="Zona" value={row.zoneName} />
          {b.snapshot.accessNotes ? <Field label="Notas" value={b.snapshot.accessNotes} /> : null}
          {b.arrivalCode ? <Field label="Código de llegada" value={b.arrivalCode} /> : null}
          {b.shareToken && b.status === 'confirmed' ? (
            <SecondaryButton tipo="Texto" label="Ver lo que ve quien abre la puerta" onPress={() => router.push(`/visita/${b.shareToken}`)} />
          ) : null}
        </Card>
        <Card title="Montos" half>
          <Field label="Paga el cliente" value={`${money(clientCents)}${b.tipCents ? ` + ${money(b.tipCents)} de propina` : ''}`} />
          {b.referralDiscount ? <Field label="Descuento por invitación (lo paga Arku)" value={`−${money(b.referralDiscount.cents)}`} /> : null}
          <Field label="Recibe el profesional" value={`${money(pay.workCents + pay.extrasCents)}${pay.tipCents ? ` + ${money(pay.tipCents)} de propina` : ''}`} />
          <Field label="Queda para Arku" value={money(clientCents - pay.workCents - pay.extrasCents)} />
          {(b.extras ?? []).map((e) => (
            <Field key={e.id} label={`Extra · ${e.status === 'approved' ? 'aprobado' : e.status === 'rejected' ? 'rechazado' : 'esperando'}`} value={extraLine(e)} />
          ))}
          {b.status === 'completed' ? <Field label="Pago al profesional" value="Se le transfiere cuando el procesador acredite el cobro en la cuenta de Arku." /> : null}
          <Field label="Tarjeta" value={b.payment ? cardLabel(b.payment) : 'Sin tarjeta (reserva anterior a los pagos)'} />
        </Card>
        {row.invoice ? (
          <Card title={`Factura ${row.invoice.number}`} half>
            <Field label="A nombre de" value={`${row.invoice.buyer.name} · ${BUYER_ID_KINDS[row.invoice.buyer.idKind]} ${row.invoice.buyer.idNumber}`} />
            <Field label="Enviada a" value={row.invoice.emailedTo ?? 'Sin correo: el cliente no ha puesto uno'} />
            <InvoiceSummary invoice={row.invoice} />
            {row.invoice.isDemo ? <AppText variant="Caption/12" tone="secondary">Factura de prueba: no se envía al SRI.</AppText> : null}
          </Card>
        ) : null}
      </View>

      <ActivityCard kind="booking" id={b.id} />

      <ActionDialog
        visible={dialog === 'cancel'}
        title="Cancelar reserva"
        message="El cliente y el profesional reciben el aviso con tu motivo. No se cobra nada."
        label="Motivo (lo lee el cliente)"
        placeholder="Ej.: El profesional se enfermó y no hay otro libre ese día."
        confirm="Cancelar reserva"
        danger
        value={text}
        onChange={setText}
        busy={busy === 'cancel'}
        error={actionError}
        onConfirm={() => run('cancel', () => admin.cancelBooking(b.id, text), 'Reserva cancelada. Avisamos al cliente.')}
        onClose={() => {
          setDialog(undefined);
          setActionError(undefined);
        }}
      />
      <ActionDialog
        visible={dialog === 'resolve'}
        title="Resolver problema"
        message="Cuéntale al cliente qué hizo Arku. Le llega como aviso en su app."
        label="Qué hizo Arku"
        placeholder="Ej.: Carlos vuelve el jueves a terminar sin costo."
        confirm="Marcar como resuelto"
        value={text}
        onChange={setText}
        busy={busy === 'resolve'}
        error={actionError}
        onConfirm={() => run('resolve', () => admin.resolveIssue(b.id, text), 'Problema resuelto. Avisamos al cliente.')}
        onClose={() => {
          setDialog(undefined);
          setActionError(undefined);
        }}
      />
      {toast ? <Toast icon="check" message={toast} bottom={32} /> : null}
    </Page>
  );
}

function ActionDialog(p: {
  visible: boolean;
  title: string;
  message: string;
  label: string;
  placeholder: string;
  confirm: string;
  danger?: boolean;
  value: string;
  onChange: (v: string) => void;
  busy: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={p.visible} transparent animationType="fade" onRequestClose={p.onClose}>
      <View style={styles.center}>
        <Pressable style={styles.scrim} onPress={p.onClose} accessibilityLabel="Cerrar" />
        <View style={styles.dialog} accessibilityViewIsModal>
          <View style={styles.dialogHead}>
            <AppText variant="Title/20" tone="primary" style={styles.flex} accessibilityRole="header">
              {p.title}
            </AppText>
            <Pressable onPress={p.onClose} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.close}>
              <Icon name="close" size={20} color={color['text/primary']} />
            </Pressable>
          </View>
          <AppText tone="secondary">{p.message}</AppText>
          <TextField label={p.label} placeholder={p.placeholder} value={p.value} onChangeText={p.onChange} multiline maxLength={p.danger ? 200 : 500} error={p.error} autoFocus />
          <PrimaryButton label={p.confirm} loading={p.busy} disabled={p.value.trim().length < 5 || p.busy} onPress={p.onConfirm} />
          <SecondaryButton tipo="Texto" label="Volver" onPress={p.onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  action: { flexBasis: 240, flexGrow: 1, maxWidth: 320 },
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: color['bg/brand'], opacity: 0.45 },
  dialog: { width: '100%', maxWidth: 480, gap: space.md, padding: space.xl, borderRadius: radius.lg, backgroundColor: color['bg/surface'] },
  dialogHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
});

/** «Podar el seto: cliente $10,00 · profesional $9,00 · Arku $1,00» (extras: 90 % y 10 %, sin redondeo). */
function extraLine(e: ExtraRequest) {
  const x = extraPayBreakdown(e);
  return `${e.description}: cliente ${money(x.priceCents)} · profesional ${money(x.providerCents)} · Arku ${money(x.arkuCents)}`;
}
