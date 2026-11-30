import { space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, CodeInput, PrimaryButton, StatusBanner } from '@arku/app-ui';
import { CODE_LENGTH, DEMO_CODE, usePro } from '../services';

const formatPhone = (p: string) => `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}`;

/** P03 · Código de verificación. */
export default function Codigo() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { verifyCode } = usePro();
  const { phone = '' } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string>();
  const tried = useRef('');

  const verify = async (value = code) => {
    if (value.length !== CODE_LENGTH || verifying) return;
    tried.current = value;
    setVerifying(true);
    setError(undefined);
    try {
      await verifyCode(phone, value);
      router.dismissAll();
      router.replace('/inicio');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Inténtalo de nuevo.');
      setVerifying(false);
    }
  };

  const onChange = (digits: string) => {
    setCode(digits);
    setError(undefined);
    if (digits.length === CODE_LENGTH && digits !== tried.current) verify(digits);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            Ingresa el código
          </AppText>
          <AppText tone="secondary">Lo enviamos al {formatPhone(phone)}.</AppText>
        </View>
        <CodeInput value={code} onChange={onChange} length={CODE_LENGTH} error={!!error} busy={verifying} />
        {error ? <StatusBanner tipo="Error" title="No pudimos verificar el código" message={error} /> : null}
        <StatusBanner tipo="Info" title="Modo demostración" message={`No se envía ningún SMS. Usa el código ${DEMO_CODE}.`} />
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <PrimaryButton label={verifying ? 'Verificando…' : 'Verificar'} onPress={() => verify()} loading={verifying} disabled={code.length !== CODE_LENGTH} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.sm, gap: space.xl },
  intro: { gap: space.sm },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md },
});
