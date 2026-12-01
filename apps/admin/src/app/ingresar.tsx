import { color, radius, space } from '@arku/ui';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Logo, PrimaryButton, TextField } from '@arku/app-ui';
import { DEMO_ACCESS_CODE, useAdmin } from '../services';

/** A01 · Entrar al panel. Solo el equipo de Arku. */
export default function Ingresar() {
  const router = useRouter();
  const { signIn, signedIn, sessionStatus } = useAdmin();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (sessionStatus === 'ready' && signedIn) return <Redirect href="/resumen" />;

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await signIn(code);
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
          <AppText tone="secondary">Reservas, profesionales, clientes y problemas en un solo lugar.</AppText>
        </View>
        <TextField
          label="Código de acceso"
          value={code}
          onChangeText={(v) => {
            setCode(v.replace(/\D/g, '').slice(0, 6));
            setError(undefined);
          }}
          keyboardType="number-pad"
          secureTextEntry
          autoFocus
          onSubmitEditing={submit}
          error={error}
          helper={`Versión de prueba: ${DEMO_ACCESS_CODE}. En el piloto cada persona entra con su propia cuenta.`}
        />
        <PrimaryButton label="Entrar" loading={busy} disabled={code.length < 6 || busy} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, backgroundColor: color['bg/canvas'] },
  card: { width: '100%', maxWidth: 420, gap: space.xl, padding: space.xl, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  head: { gap: space.xs },
});
