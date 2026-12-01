import { color, radius, space } from '@arku/ui';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DEMO_TEAM, TEAM_ROLES } from '@arku/domain';
import { AppText, ChoiceChip, Logo, PrimaryButton, TextField } from '@arku/app-ui';
import { DEMO_ACCESS_CODE, useAdmin } from '../services';

/** "0991234567" → "099 123 4567" mientras se escribe. */
const formatPhone = (v: string) => [v.slice(0, 3), v.slice(3, 6), v.slice(6)].filter(Boolean).join(' ');

/** A01 · Entrar al panel. Cada persona del equipo entra con su celular y un código por SMS. */
export default function Ingresar() {
  const router = useRouter();
  const { signIn, signedIn, sessionStatus } = useAdmin();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (sessionStatus === 'ready' && signedIn) return <Redirect href="/resumen" />;

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await signIn(phone, code);
      router.replace('/resumen');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos entrar.');
      setBusy(false);
    }
  };

  return (
    <View style={styles.page}>
      <View style={styles.card}>
        <Logo height={36} />
        <View style={styles.head}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            Panel de Arku
          </AppText>
          <AppText tone="secondary">Solo para el equipo de Arku. Entra con tu celular.</AppText>
        </View>
        <TextField
          label="Tu celular"
          placeholder="099 123 4567"
          value={formatPhone(phone)}
          onChangeText={(v) => {
            setPhone(v.replace(/\D/g, '').slice(0, 10));
            setError(undefined);
          }}
          keyboardType="phone-pad"
          autoComplete="tel"
          autoFocus
        />
        <TextField
          label="Código que te llegó por SMS"
          value={code}
          onChangeText={(v) => {
            setCode(v.replace(/\D/g, '').slice(0, 6));
            setError(undefined);
          }}
          keyboardType="number-pad"
          onSubmitEditing={submit}
          error={error}
          helper={`Versión de prueba: el código es ${DEMO_ACCESS_CODE}.`}
        />
        <PrimaryButton label="Entrar" loading={busy} disabled={phone.length < 10 || code.length < 6 || busy} onPress={submit} />
        <View style={styles.demo}>
          <AppText variant="Caption/12" tone="secondary" style={styles.demoLabel}>
            Versión de prueba: entra como
          </AppText>
          {DEMO_TEAM.map((m) => (
            <ChoiceChip
              key={m.id}
              label={`${m.firstName} · ${TEAM_ROLES[m.role].label}`}
              selected={phone === m.phone}
              onPress={() => {
                setPhone(m.phone);
                setCode(DEMO_ACCESS_CODE);
                setError(undefined);
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, backgroundColor: color['bg/canvas'] },
  card: { width: '100%', maxWidth: 420, gap: space.xl, padding: space.xl, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  head: { gap: space.xs },
  demoLabel: { width: '100%' },
  demo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
