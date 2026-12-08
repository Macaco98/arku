import { billingErrors, BUYER_ID_KINDS, type BillingInput, type BuyerIdKind } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, ChoiceChip, Icon, LoadingSkeleton, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { useCustomer, useServices } from '../../services';
import { setFlash } from '../../services/flash';

/** C47 · Datos de facturación: correo para recibir las facturas y a nombre de quién salen (cédula o RUC). */
export default function Facturacion() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const customer = useCustomer();
  const { bookings } = useServices();
  const [form, setForm] = useState<BillingInput>();
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    bookings.billingProfile(customer.id).then(
      (p) => setForm({ email: p.email, idKind: p.idKind, idNumber: p.idNumber, name: p.name, address: p.address ?? '' }),
      () => setError('No pudimos cargar tus datos de facturación.'),
    );
  }, [bookings, customer.id]);

  if (!form) {
    return <View style={styles.content}>{error ? <StatusBanner tipo="Error" title="No se pudo cargar" message={error} /> : <LoadingSkeleton count={3} />}</View>;
  }

  const errors = tried ? billingErrors(form) : {};
  const set = (patch: Partial<BillingInput>) => setForm({ ...form, ...patch });
  const ruc = form.idKind === 'ruc';
  const kind = (k: BuyerIdKind) => {
    if (k === form.idKind) return;
    // Al volver a cédula se usan otra vez los datos de la cuenta.
    set(k === 'cedula' ? { idKind: k, idNumber: customer.idNumber, name: `${customer.firstName} ${customer.lastName}` } : { idKind: k, idNumber: `${customer.idNumber}001`, name: '' });
  };

  const save = async () => {
    setTried(true);
    if (Object.keys(billingErrors(form)).length) return;
    setSaving(true);
    setError(undefined);
    try {
      await bookings.saveBillingProfile(customer.id, form);
      setFlash('Datos de facturación guardados');
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardar. Inténtalo de nuevo.');
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText variant="Body/14" tone="secondary">
          Arku te envía la factura electrónica de cada visita a este correo. También la encuentras en Perfil › Mis facturas.
        </AppText>
        <TextField
          label="Correo para tus facturas"
          placeholder="maria@gmail.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={form.email}
          onChangeText={(email) => set({ email })}
          error={errors.email}
        />

        <View style={styles.group}>
          <AppText variant="Label/14" tone="primary" accessibilityRole="header">
            Factura a nombre de
          </AppText>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {(Object.keys(BUYER_ID_KINDS) as BuyerIdKind[]).map((k) => (
              <ChoiceChip key={k} label={k === 'cedula' ? 'Mi nombre (cédula)' : 'Empresa o negocio (RUC)'} selected={form.idKind === k} onPress={() => kind(k)} />
            ))}
          </View>
        </View>

        <TextField
          label={ruc ? 'RUC' : 'Cédula'}
          placeholder={ruc ? '13 números, termina en 001' : '10 números'}
          keyboardType="number-pad"
          maxLength={ruc ? 13 : 10}
          value={form.idNumber}
          onChangeText={(v) => set({ idNumber: v.replace(/\D/g, '') })}
          error={errors.idNumber}
          helper={ruc ? 'Si eres persona natural con RUC, es tu cédula más 001.' : undefined}
        />
        <TextField label={ruc ? 'Razón social' : 'Nombre completo'} autoComplete={ruc ? 'organization' : 'name'} value={form.name} onChangeText={(name) => set({ name })} error={errors.name} />
        <TextField
          label={ruc ? 'Dirección de la empresa' : 'Dirección (opcional)'}
          placeholder="Av. Amazonas N24-10 y Colón"
          value={form.address ?? ''}
          onChangeText={(address) => set({ address })}
          error={errors.address}
          helper={ruc ? undefined : 'Si la dejas vacía, usamos la dirección del jardín.'}
        />

        <View style={styles.note}>
          <Icon name="info" size={20} color={color['text/brand']} />
          <AppText variant="Caption/12" tone="secondary" style={styles.flex}>
            Los precios de Arku ya incluyen el IVA. Los cambios valen para las próximas facturas; las que ya se emitieron no cambian.
          </AppText>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        {error ? <StatusBanner tipo="Error" title="No se guardaron los datos" message={error} /> : null}
        <PrimaryButton label={saving ? 'Guardando…' : 'Guardar'} onPress={save} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, paddingTop: space.sm, gap: space.lg },
  group: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  note: { flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: color['bg/subtle'] },
  footer: { gap: space.xs, paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color['border/default'], backgroundColor: color['bg/canvas'] },
});
