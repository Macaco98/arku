import { zodResolver } from '@hookform/resolvers/zod';
import { customerProfileSchema, formatUSDShort, isReferralCodeFormat, REFERRAL_DISCOUNT_CENTS, REFERRAL_VISITS, normalizeReferralCode, validateCedula, type CustomerProfileInput } from '@arku/domain';
import { space } from '@arku/ui';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, PrimaryButton, TextField } from '@arku/app-ui';
import { useServices } from '../services';
import { clearInviteCode, pendingInviteCode } from '../services/invitacion';

/** A03 · Tus datos: nombre, apellido y cédula ecuatoriana validada en línea, después de verificar el celular. */
export default function TusDatos() {
  const router = useRouter();
  const { completeProfile, session, customer, sessionStatus, bookings } = useServices();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [invite, setInvite] = useState(() => pendingInviteCode() ?? '');
  const [inviteError, setInviteError] = useState<string>();
  const { control, handleSubmit, watch, formState } = useForm<CustomerProfileInput>({
    resolver: zodResolver(customerProfileSchema),
    defaultValues: { firstName: '', lastName: '', idNumber: '' },
    mode: 'onTouched',
  });

  const cedula = validateCedula(watch('idNumber') ?? '');
  const canSubmit = cedula.status === 'valid' && watch('firstName').trim().length > 1 && watch('lastName').trim().length > 1;

  const onSubmit = handleSubmit(async (values) => {
    setSaving(true);
    setSaveError(undefined);
    setInviteError(undefined);
    const code = normalizeReferralCode(invite);
    // El código se revisa antes de crear la cuenta, para poder corregirlo.
    if (code) {
      const problem = !isReferralCodeFormat(code) ? 'El código tiene letras y 4 números, por ejemplo ANA4821.' : await bookings.referralInvite(code).then(() => undefined, (e: Error) => e.message);
      if (problem) {
        setInviteError(problem);
        setSaving(false);
        return;
      }
    }
    try {
      const created = await completeProfile(values);
      // Si no se pudo aplicar, el código queda guardado y se puede volver a intentar en «Invita a un vecino».
      const redeemed = code ? await bookings.redeemReferral(created.id, code).then(() => true, () => false) : true;
      if (redeemed) clearInviteCode();
      router.replace(redeemed ? '/inicio' : '/perfil/invitar');
    } catch (e) {
      setSaveError(e instanceof Error && e.name === 'ValidationError' ? e.message : 'No pudimos guardar tus datos. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  });

  if (sessionStatus === 'loading') return null;
  if (customer) return <Redirect href="/inicio" />;
  if (!session) return <Redirect href="/" />;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            Cuéntanos quién eres
          </AppText>
          <AppText tone="secondary">Usamos tu cédula para verificar tu identidad. No la compartimos con los profesionales.</AppText>
        </View>

        <Controller
          control={control}
          name="firstName"
          render={({ field, fieldState }) => (
            <TextField label="Nombre" placeholder="Ana" autoComplete="given-name" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
          )}
        />
        <Controller
          control={control}
          name="lastName"
          render={({ field, fieldState }) => (
            <TextField label="Apellido" placeholder="Pérez" autoComplete="family-name" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
          )}
        />
        <Controller
          control={control}
          name="idNumber"
          render={({ field }) => {
            const showError = cedula.status === 'invalid' || (cedula.status === 'incomplete' && formState.touchedFields.idNumber);
            return (
              <TextField
                label="Número de cédula"
                placeholder="10 dígitos"
                keyboardType="number-pad"
                maxLength={10}
                value={field.value}
                onChangeText={(v) => field.onChange(v.replace(/\D/g, ''))}
                onBlur={field.onBlur}
                error={showError ? cedula.message : undefined}
                success={cedula.status === 'valid' ? cedula.message : undefined}
                helper={cedula.status === 'incomplete' ? cedula.message : 'Cédula de ciudadanía ecuatoriana'}
              />
            );
          }}
        />
        <TextField
          label="Código de invitación (opcional)"
          placeholder="ANA4821"
          autoCapitalize="characters"
          maxLength={12}
          value={invite}
          onChangeText={(v) => {
            setInvite(v.toUpperCase());
            setInviteError(undefined);
          }}
          error={inviteError}
          helper={`Si un vecino te invitó, tienes ${formatUSDShort(REFERRAL_DISCOUNT_CENTS)} de descuento en tus ${REFERRAL_VISITS} primeras visitas.`}
        />
        {saveError ? <AppText tone="danger">{saveError}</AppText> : null}
      </ScrollView>
      <View style={styles.footer}>
        <PrimaryButton label="Continuar" onPress={onSubmit} disabled={!canSubmit} loading={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.xl, gap: space.xl },
  intro: { gap: space.sm },
  footer: { padding: space.xl, paddingTop: space.md },
});
