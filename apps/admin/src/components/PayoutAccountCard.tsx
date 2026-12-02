import { BANK_ACCOUNT_TYPES, ECUADOR_BANKS, HOLDER_ID_TYPES, payoutAccountErrors, type BankAccountType, type HolderIdType, type PayoutAccount, type PayoutAccountField, type PayoutAccountInput } from '@arku/domain';
import { space } from '@arku/ui';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, PrimaryButton, SecondaryButton, shortDate, StatusBanner, TextField } from '@arku/app-ui';
import { useAdmin } from '../services';
import { Card, Field } from './ui';

const OTHER = 'Otro';
const EMPTY: PayoutAccountInput = { bank: '', type: 'ahorros', number: '', holderName: '', holderIdType: 'cedula', holderId: '' };

/**
 * Cuenta bancaria del profesional en su ficha (A06). Solo un administrador la cambia; el resto del
 * equipo la ve para hacer la transferencia. Debe estar a nombre del profesional.
 */
export function PayoutAccountCard({ providerId, firstName, idLast4, onSaved }: { providerId: string; firstName: string; idLast4?: string; onSaved: (message: string) => void }) {
  const { admin, allowed } = useAdmin();
  const canEdit = allowed('editPayoutAccount');
  const [account, setAccount] = useState<PayoutAccount | null>();
  const [form, setForm] = useState<PayoutAccountInput & { other: boolean }>();
  const [errors, setErrors] = useState<Partial<Record<PayoutAccountField, string>>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    admin.getPayoutAccount(providerId).then((a) => setAccount(a ?? null), () => setError('No pudimos cargar la cuenta bancaria.'));
  }, [admin, providerId]);

  const edit = () => {
    const base = account ? { bank: account.bank, type: account.type, number: account.number, holderName: account.holderName, holderIdType: account.holderIdType ?? 'cedula', holderId: account.holderId } : EMPTY;
    setForm({ ...base, other: !!base.bank && !(ECUADOR_BANKS as readonly string[]).includes(base.bank) });
    setErrors({});
    setError(undefined);
  };

  const set = <K extends keyof PayoutAccountInput>(k: K, v: PayoutAccountInput[K]) => {
    setForm((f) => f && { ...f, [k]: v });
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const save = async () => {
    if (!form) return;
    const found = payoutAccountErrors(form, idLast4);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(undefined);
    try {
      setAccount(await admin.savePayoutAccount(providerId, form));
      setForm(undefined);
      onSaved('Cuenta bancaria guardada.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardar la cuenta.');
    } finally {
      setBusy(false);
    }
  };

  if (form) {
    return (
      <Card title="Cuenta bancaria para sus pagos">
        <AppText variant="Label/14" tone="body">
          Banco
        </AppText>
        <View style={styles.chips}>
          {ECUADOR_BANKS.map((b) => (
            <ChoiceChip key={b} label={b} selected={!form.other && form.bank === b} onPress={() => (setForm({ ...form, bank: b, other: false }), setErrors({ ...errors, bank: undefined }))} />
          ))}
          <ChoiceChip label={OTHER} selected={form.other} onPress={() => setForm({ ...form, bank: '', other: true })} />
        </View>
        {form.other ? (
          <View style={styles.cell}>
            <TextField label="Nombre del banco o cooperativa" value={form.bank} onChangeText={(v) => set('bank', v.slice(0, 60))} error={errors.bank} />
          </View>
        ) : errors.bank ? (
          <AppText variant="Caption/12" tone="danger">
            {errors.bank}
          </AppText>
        ) : null}
        <AppText variant="Label/14" tone="body">
          Tipo de cuenta
        </AppText>
        <View style={styles.chips}>
          {(Object.keys(BANK_ACCOUNT_TYPES) as BankAccountType[]).map((t) => (
            <ChoiceChip key={t} label={BANK_ACCOUNT_TYPES[t]} selected={form.type === t} onPress={() => set('type', t)} />
          ))}
        </View>
        <AppText variant="Label/14" tone="body">
          A su
        </AppText>
        <View style={styles.chips}>
          {(Object.keys(HOLDER_ID_TYPES) as HolderIdType[]).map((t) => (
            <ChoiceChip key={t} label={HOLDER_ID_TYPES[t]} selected={form.holderIdType === t} onPress={() => (set('holderIdType', t), set('holderId', form.holderId.slice(0, t === 'ruc' ? 13 : 10)))} />
          ))}
        </View>
        <View style={styles.grid}>
          <View style={styles.cell}>
            <TextField label="Número de cuenta" keyboardType="number-pad" value={form.number} onChangeText={(v) => set('number', v.replace(/[^\d -]/g, '').slice(0, 24))} error={errors.number} />
          </View>
          <View style={styles.cell}>
            <TextField label="Titular" placeholder="Como aparece en el banco" autoCapitalize="characters" value={form.holderName} onChangeText={(v) => set('holderName', v.slice(0, 80))} error={errors.holderName} />
          </View>
          <View style={styles.cell}>
            <TextField
              label={form.holderIdType === 'ruc' ? 'RUC del titular' : 'Cédula del titular'}
              keyboardType="number-pad"
              value={form.holderId}
              onChangeText={(v) => set('holderId', v.replace(/\D/g, '').slice(0, form.holderIdType === 'ruc' ? 13 : 10))}
              error={errors.holderId ?? errors.holderIdType}
              helper={`${form.holderIdType === 'ruc' ? 'Su cédula seguida de 001. ' : ''}${idLast4 ? `Debe ser la de ${firstName}, cuya cédula termina en ${idLast4}.` : `Debe ser la de ${firstName}.`}`}
            />
          </View>
        </View>
        {error ? <StatusBanner tipo="Error" title="No se guardó la cuenta" message={error} /> : null}
        <View style={styles.actions}>
          <View style={styles.button}>
            <PrimaryButton label="Guardar cuenta" loading={busy} disabled={busy} onPress={save} />
          </View>
          <SecondaryButton tipo="Texto" label="Cancelar" disabled={busy} onPress={() => setForm(undefined)} />
        </View>
      </Card>
    );
  }

  return (
    <Card title="Cuenta bancaria para sus pagos" action={canEdit && account !== undefined ? <SecondaryButton tipo="Texto" label={account ? 'Cambiar cuenta' : 'Agregar cuenta'} onPress={edit} /> : undefined}>
      {account ? (
        <>
          <View style={styles.grid}>
            <Field label="Banco" value={account.bank} />
            <Field label="Tipo" value={BANK_ACCOUNT_TYPES[account.type]} />
            <Field label="Número de cuenta" value={account.number} />
            <Field label="Titular" value={account.holderName} />
            <Field label={`${HOLDER_ID_TYPES[account.holderIdType ?? 'cedula']} del titular`} value={account.holderId} />
          </View>
          <AppText variant="Caption/12" tone="secondary">
            Actualizada el {shortDate(account.updatedAt)} por {account.updatedBy.replace(/\.$/, '')}. {firstName} ve en Arku Pro solo el banco y los últimos 4 dígitos.
          </AppText>
        </>
      ) : account === null ? (
        <AppText tone="secondary">Sin cuenta todavía. Hace falta para transferirle sus pagos; debe estar a su nombre.</AppText>
      ) : null}
      {error ? <StatusBanner tipo="Error" title="No se pudo cargar" message={error} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  cell: { flexBasis: 240, flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  button: { minWidth: 220, alignSelf: 'flex-start' },
});
