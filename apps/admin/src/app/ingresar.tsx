import { DEMO_TEAM, DEMO_TEAM_PASSWORD, TEAM_ROLES } from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, Logo, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { PasswordField } from '../components/ui';
import { useAdmin } from '../services';

/** A11 · Entrar al panel con correo y contraseña. Solo el equipo de Arku. */
export default function Ingresar() {
  const { signIn, signedIn, sessionStatus, mustChangePassword } = useAdmin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  if (sessionStatus === 'ready' && signedIn) return <Redirect href={mustChangePassword ? '/cambiar-contrasena' : '/resumen'} />;

  const submit = async () => {
    if (!email.trim() || !password) return;
    setBusy(true);
    setError(undefined);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos entrar.');
      setBusy(false);
    }
  };

  return (
    <View style={styles.page}>
      <View style={styles.card} accessibilityRole="form">
        <Logo height={36} />
        <View style={styles.head}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            Panel de Arku
          </AppText>
          <AppText tone="secondary">Solo para el equipo de Arku.</AppText>
        </View>
        <View style={styles.fields}>
          <TextField
            label="Correo"
            placeholder="nombre@arku.ec"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setError(undefined);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="username"
            autoFocus
          />
          <PasswordField
            label="Contraseña"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setError(undefined);
            }}
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={submit}
          />
        </View>
        {error ? <StatusBanner tipo="Error" title="No pudimos entrar" message={error} /> : null}
        <PrimaryButton label="Entrar" loading={busy} disabled={!email.trim() || !password || busy} onPress={submit} />
        <View style={styles.forgot}>
          <Pressable onPress={() => setForgot((f) => !f)} accessibilityRole="button" accessibilityState={{ expanded: forgot }} style={styles.link}>
            <AppText variant="Label/14" tone="brand">
              ¿Olvidaste tu contraseña?
            </AppText>
          </Pressable>
          {forgot ? (
            <AppText variant="Body/14" tone="secondary">
              Pídele a un administrador de Arku que te dé una contraseña temporal desde Equipo. Al entrar con ella, crearás una nueva.
            </AppText>
          ) : null}
        </View>
        <View style={styles.demo}>
          <AppText variant="Caption/12" tone="secondary" style={styles.demoLabel}>
            Versión de prueba: elige una cuenta para entrar (contraseña {DEMO_TEAM_PASSWORD}).
          </AppText>
          {DEMO_TEAM.map((m) => (
            <ChoiceChip
              key={m.id}
              label={`${m.firstName} · ${TEAM_ROLES[m.role].label}`}
              selected={email === m.email}
              onPress={() => {
                setEmail(m.email);
                setPassword(DEMO_TEAM_PASSWORD);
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
  fields: { gap: space.lg },
  forgot: { gap: space.xs, alignItems: 'flex-start', marginTop: -space.md },
  link: { minHeight: touchMin, justifyContent: 'center' },
  demoLabel: { width: '100%' },
  demo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: color['border/default'] },
});
