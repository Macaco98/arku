import { BANK_ACCOUNT_TYPES, HOLDER_ID_TYPES, CHARGE_PART_LABEL, payoutReferenceError, type AdminChargeRow, type AdminPayoutDue } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, ConfirmDialog, EmptyState, LoadingSkeleton, PrimaryButton, SecondaryButton, shortDate, StatusBanner, TextField, Toast } from '@arku/app-ui';
import { Card, Field, ListRow, money, Page, Stat } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

/**
 * A14 · Pagos a profesionales. Al profesional se le transfiere apenas el procesador acredita el cobro
 * en la cuenta de Arku (Bernardo, 2026-12-01). Primero se marca lo acreditado; luego se transfiere
 * desde el banco y se registra el pago con el número del comprobante.
 */
export default function Pagos() {
  const router = useRouter();
  const { admin, allowed } = useAdmin();
  const { data, error: loadError, refresh } = useLive(useCallback(() => admin.payoutsBoard(), [admin]));
  const [paying, setPaying] = useState<AdminPayoutDue>();
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const [settleAll, setSettleAll] = useState(false);
  const canPay = allowed('payProviders');

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      refresh();
      setToast(message);
      setTimeout(() => setToast(undefined), 4000);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openPay = (d: AdminPayoutDue) => {
    setPaying(d);
    setReference('');
    setError(undefined);
  };

  const register = async () => {
    if (!paying) return;
    const problem = payoutReferenceError(reference);
    if (problem) return setError(problem);
    const ok = await run(() => admin.registerPayout(paying.provider.id, reference, paying.totalCents), `Pago a ${paying.provider.firstName} registrado. Le avisamos en Arku Pro.`);
    if (ok) setPaying(undefined);
  };

  if (!data) {
    return (
      <Page title="Pagos">
        {loadError ? <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los pagos" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} /> : <LoadingSkeleton count={3} />}
      </Page>
    );
  }

  return (
    <Page title="Pagos" subtitle="A cada profesional se le transfiere apenas el procesador acredita el cobro en la cuenta de Arku. No se espera a fin de mes.">
      <View style={styles.stats}>
        <Stat icon="card" tone={data.dueCents ? 'acento' : 'marca'} label="Por transferir" value={money(data.dueCents)} hint={data.due.length ? `${data.due.length} ${data.due.length === 1 ? 'profesional' : 'profesionales'}` : 'Nada pendiente.'} />
        <Stat icon="clock" label="Esperando al procesador" value={money(data.waitingCents)} hint="Ya se le cobró al cliente." />
        <Stat icon="check" label="Pagado este mes" value={money(data.paidThisMonthCents)} />
      </View>

      {paying ? (
        <Card title={`Pagar a ${paying.provider.firstName} ${paying.provider.lastName}`}>
          {paying.account ? (
            <>
              <AppText variant="Body/14" tone="secondary">
                1. Desde la banca de Arku, transfiere {money(paying.totalCents)} a esta cuenta. 2. Escribe el número del comprobante y registra el pago.
              </AppText>
              <View style={styles.grid}>
                <Field label="Monto" value={money(paying.totalCents)} />
                <Field label="Banco" value={paying.account.bank} />
                <Field label="Tipo" value={BANK_ACCOUNT_TYPES[paying.account.type]} />
                <Field label="Número de cuenta" value={paying.account.number} />
                <Field label="Titular" value={paying.account.holderName} />
                <Field label={`${HOLDER_ID_TYPES[paying.account.holderIdType ?? 'cedula']} del titular`} value={paying.account.holderId} />
              </View>
            </>
          ) : (
            <StatusBanner
              tipo="Advertencia"
              title={`Falta la cuenta bancaria de ${paying.provider.firstName}`}
              message={allowed('editPayoutAccount') ? 'Agrégala en su ficha y vuelve aquí para pagarle.' : 'Pídele a un administrador que la agregue en su ficha.'}
              actionLabel={allowed('editPayoutAccount') ? 'Abrir ficha' : undefined}
              onAction={() => router.push(`/profesionales/${paying.provider.id}`)}
            />
          )}

          <AppText variant="Label/14" tone="body">
            Incluye
          </AppText>
          {paying.charges.map((r, i) => (
            <ChargeRow key={r.charge.id} row={r} last={i === paying.charges.length - 1} />
          ))}

          {paying.account ? (
            <View style={styles.reference}>
              <TextField
                label="Número del comprobante"
                placeholder="Ej.: 0012345678"
                autoCapitalize="characters"
                autoCorrect={false}
                value={reference}
                onChangeText={(v) => {
                  setReference(v);
                  setError(undefined);
                }}
                helper="Lo ve el profesional en Arku Pro, por si necesita reclamar al banco."
              />
            </View>
          ) : null}
          {error ? <StatusBanner tipo="Error" title="No se registró el pago" message={error} /> : null}
          <View style={styles.actions}>
            {paying.account ? (
              <View style={styles.button}>
                <PrimaryButton label={`Registrar pago de ${money(paying.totalCents)}`} loading={busy} disabled={busy || !reference.trim()} onPress={register} />
              </View>
            ) : null}
            <SecondaryButton tipo="Texto" label="Cancelar" disabled={busy} onPress={() => setPaying(undefined)} />
          </View>
        </Card>
      ) : null}

      <Card title="Por transferir">
        {data.due.length ? (
          data.due.map((d, i) => (
            <ListRow
              key={d.provider.id}
              title={`${d.provider.firstName} ${d.provider.lastName}`}
              detail={`${d.charges.length} ${d.charges.length === 1 ? 'cobro acreditado' : 'cobros acreditados'} · ${d.account ? `${d.account.bank} •••• ${d.account.number.slice(-4)}` : 'Falta su cuenta bancaria'}`}
              last={i === data.due.length - 1}
              right={
                <View style={styles.rowRight}>
                  <AppText variant="Body/16 Strong" tone="primary" style={styles.center}>
                    {money(d.totalCents)}
                  </AppText>
                  {canPay ? <SecondaryButton tipo="Texto" label="Pagar" disabled={busy} onPress={() => openPay(d)} /> : null}
                </View>
              }
            />
          ))
        ) : (
          <AppText tone="secondary">Nada por transferir. Cuando marques un cobro como acreditado, aparece aquí.</AppText>
        )}
      </Card>

      <Card
        title="Esperando al procesador"
        action={canPay && data.waiting.length > 1 ? <SecondaryButton tipo="Texto" label="Marcar todo como acreditado" disabled={busy} onPress={() => setSettleAll(true)} /> : undefined}
      >
        {data.waiting.length ? (
          data.waiting.map((r, i) => (
            <ChargeRow
              key={r.charge.id}
              row={r}
              withProvider
              last={i === data.waiting.length - 1}
              action={canPay ? <SecondaryButton tipo="Texto" label="Marcar acreditado" disabled={busy} onPress={() => run(() => admin.markChargesSettled([r.charge.id]), 'Cobro marcado como acreditado.')} /> : undefined}
            />
          ))
        ) : (
          <AppText tone="secondary">No hay cobros esperando al procesador.</AppText>
        )}
        <AppText variant="Caption/12" tone="secondary">
          Cuando veas el dinero en el estado de cuenta de Arku, márcalo como acreditado. Cuando conectemos el procesador, esto será automático. Versión de prueba: todavía no se cobra con tarjeta.
        </AppText>
      </Card>

      <Card title="Pagos hechos">
        {data.paid.length ? (
          data.paid.map((p, i) => (
            <ListRow
              key={p.id}
              title={p.providerName}
              detail={`${shortDate(p.paidAt)} · ${p.account.bank} •••• ${p.account.last4} · Comprobante ${p.reference} · Registró ${p.paidByName}`}
              last={i === data.paid.length - 1}
              right={
                <AppText variant="Body/16 Strong" tone="primary" style={styles.center}>
                  {money(p.totalCents)}
                </AppText>
              }
            />
          ))
        ) : (
          <AppText tone="secondary">Todavía no hay pagos registrados.</AppText>
        )}
      </Card>

      {error && !paying ? <StatusBanner tipo="Error" title="No se pudo guardar" message={error} /> : null}

      <ConfirmDialog
        visible={settleAll}
        title={`¿Marcar ${data.waiting.length} cobros como acreditados?`}
        message={`Suman ${money(data.waitingCents)} para los profesionales. Hazlo solo si ya viste todo ese dinero en la cuenta de Arku.`}
        confirmLabel="Volver"
        onConfirm={() => setSettleAll(false)}
        destructiveLabel="Marcar como acreditados"
        onDestructive={() => {
          setSettleAll(false);
          run(() => admin.markChargesSettled(data.waiting.map((r) => r.charge.id)), 'Cobros marcados como acreditados.');
        }}
      />
      {toast ? <Toast icon="check" message={toast} bottom={32} /> : null}
    </Page>
  );
}

function ChargeRow({ row, last, withProvider, action }: { row: AdminChargeRow; last?: boolean; withProvider?: boolean; action?: ReactNode }) {
  const c = row.charge;
  return (
    <ListRow
      title={withProvider ? `${row.gardenName} · ${row.providerName}` : row.gardenName}
      detail={c.part === 'warranty' ? `${row.customerName} · ${CHARGE_PART_LABEL[c.part]} · terminada el ${shortDate(c.chargedAt)}` : `${row.customerName} · ${CHARGE_PART_LABEL[c.part]} · cobrado el ${shortDate(c.chargedAt)}${c.settledBy ? ` · acreditado (marcó ${c.settledBy})` : ''}`}
      last={last}
      right={
        <View style={styles.rowRight}>
          <AppText variant="Body/16" tone="primary" style={styles.center}>
            {money(c.providerCents)}
          </AppText>
          {action}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  reference: { maxWidth: 360 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  button: { minWidth: 260, alignSelf: 'flex-start' },
  center: { alignSelf: 'center' },
  rowRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: space.sm },
});
