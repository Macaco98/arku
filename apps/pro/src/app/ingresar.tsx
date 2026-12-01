import { DEMO_PROVIDERS, NotActivatedError, phoneSchema } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Icon, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { usePro } from '../services';

/** "0991234567" → "099 123 4567" mientras se escribe. */
function formatTyping(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
}

/** P02 · Ingresa tu celular. Solo pasan los números que Arku activó. */
export default function Ingresar() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { bookings } = usePro();
  const [phone, setPhone] = useState('');
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ reason: NotActivatedError['reason'] | 'other'; message: string }>();

  const parsed = phoneSchema.safeParse(phone);
  const fieldError = touched && !parsed.success ? parsed.error.issues[0]?.message : undefined;

  const send = async (value = phone) => {
    setTouched(true);
    const checked = phoneSchema.safeParse(value);
    if (!checked.success) return;
    setSending(true);
    setError(undefined);
    try {
      await bookings.signInProvider(checked.data);
      router.push({ pathname: '/codigo', params: { phone: checked.data } });
    } catch (e) {
      setError(e instanceof NotActivatedError ? { reason: e.reason, message: e.message } : { reason: 'other', message: e instanceof Error ? e.message : 'Inténtalo de nuevo.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            Ingresa a Arku Pro
          </AppText>
          <AppText tone="secondary">Usa el celular que registraste con Arku. Te enviaremos un código por SMS.</AppText>
        </View>
        <TextField
          label="Número de celular"
          placeholder="099 123 4567"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={formatTyping(phone)}
          onChangeText={(v) => {
            setPhone(v.replace(/\D/g, '').slice(0, 10));
            setError(undefined);
          }}
          onBlur={() => setTouched(true)}
          error={fieldError}
        />
        {error?.reason === 'unknown' ? (
          <StatusBanner tipo="Advertencia" title="Este número no está en Arku Pro" message="Si aún no trabajas con Arku, postula y te llamaremos para una entrevista." actionLabel="Quiero trabajar con Arku" onAction={() => router.push('/postular')} />
        ) : error?.reason === 'applied' || error?.reason === 'pending' ? (
          <StatusBanner tipo="Info" title={error.reason === 'pending' ? 'Tu cuenta está casi lista' : 'Tu postulación está en revisión'} message={error.message} />
        ) : error ? (
          <StatusBanner tipo="Error" title="No pudimos ingresar" message={error.message} />
        ) : null}

        {/* DEMO: profesionales de ejemplo. Toca uno para usar su celular. */}
        <View style={styles.demo}>
          <AppText variant="Label/14" tone="primary">
            Modo demostración
          </AppText>
          <AppText variant="Caption/12" tone="secondary">
            Toca un profesional de ejemplo para ingresar con su celular. El código es 123456.
          </AppText>
          {DEMO_PROVIDERS.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              onPress={() => {
                setPhone(p.phone ?? '');
                send(p.phone ?? '');
              }}
              style={({ pressed }) => [styles.demoRow, pressed && { opacity: 0.7 }]}
            >
              <AppText variant="Label/14" tone="primary" style={styles.flex}>
                {p.firstName} {p.lastName}
              </AppText>
              <AppText variant="Caption/12" tone="secondary">
                {formatTyping(p.phone ?? '')}
              </AppText>
              <Icon name="chevron-right" size={16} color={color['text/secondary']} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <PrimaryButton label={sending ? 'Revisando…' : 'Enviar código'} onPress={() => send()} loading={sending} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.xl },
  intro: { gap: space.sm },
  demo: { gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: color['bg/subtle'] },
  demoRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md },
});
