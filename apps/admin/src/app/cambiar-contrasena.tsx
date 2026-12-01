import { MIN_PASSWORD, passwordError } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, PrimaryButton, SecondaryButton, StatusBanner } from '@arku/app-ui';
import { PasswordField } from '../components/ui';
import { useAdmin } from '../services';

/** A13 · Crear o cambiar la contraseña. Obligatorio después de entrar con una temporal. */
export default function CambiarContrasena() {
  const router = useRouter();
  const { member, signedIn, sessionStatus, mustChangePassword, changePassword, signOut } = useAdmin();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (sessionStatus === 'loading') return null;
  if (!signedIn) return <Redirect href="/ingresar" />;

  const nextError = tried ? passwordError(next, member?.email) : undefined;
  const repeatError = tried && repeat !== next ? 'Las contraseñas no coinciden.' : undefined;

  const submit = async () => {
    setTried(true);
    setError(undefined);
    if (passwordError(next, member?.email) || repeat !== next || !current) return;
    setBusy(true);
    try {
      await changePassword(current, next);
      router.replace('/resumen');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña.');
      setBusy(false);
    }
  };

  return (
    <View style={styles.page}>
      <View style={styles.card} accessibilityRole="form">
        <View style={styles.head}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            {mustChangePassword ? 'Crea tu contraseña' : 'Cambiar contraseña'}
          </AppText>
          <AppText tone="secondary">
            {mustChangePassword ? `Hola, ${member?.firstName}. Entraste con una contraseña temporal; crea una que solo tú sepas.` : 'Escribe tu contraseña actual y la nueva.'}
          </AppText>
        </View>
        <PasswordField label={mustChangePassword ? 'Contraseña temporal' : 'Contraseña actual'} value={current} onChangeText={setCurrent} autoComplete="current-password" error={tried && !current ? 'Escribe tu contraseña actual.' : undefined} />
        <PasswordField label="Nueva contraseña" value={next} onChangeText={setNext} autoComplete="new-password" textContentType="newPassword" error={nextError} helper={`Al menos ${MIN_PASSWORD} caracteres, con letras y números.`} />
        <PasswordField label="Repite la nueva contraseña" value={repeat} onChangeText={setRepeat} autoComplete="new-password" error={repeatError} onSubmitEditing={submit} />
        {error ? <StatusBanner tipo="Error" title="No se pudo cambiar" message={error} /> : null}
        <PrimaryButton label="Guardar contraseña" loading={busy} disabled={busy} onPress={submit} />
        {mustChangePassword ? (
          <SecondaryButton
            tipo="Texto"
            label="Salir"
            onPress={async () => {
              await signOut();
              router.replace('/ingresar');
            }}
          />
        ) : (
          <SecondaryButton tipo="Texto" label="Volver al panel" onPress={() => router.replace('/resumen')} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, backgroundColor: color['bg/canvas'] },
  card: { width: '100%', maxWidth: 420, gap: space.lg, padding: space.xl, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  head: { gap: space.xs, marginBottom: space.sm },
});
