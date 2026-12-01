import { color, space } from '@arku/ui';
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Chip, Logo, PrimaryButton, SecondaryButton } from '@arku/app-ui';
import { usePro } from '../services';

/** P01 · Bienvenida de Arku Pro. Con sesión, pasa directo a Inicio. */
export default function Bienvenida() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { provider, sessionStatus } = usePro();

  if (sessionStatus === 'loading') return <View style={styles.screen} />;
  if (provider) return <Redirect href="/inicio" />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, space.xl) }]}>
      <StatusBar style="light" />
      <View style={styles.brand}>
        <Logo version="Blanco" height={72} />
        <View>
          <Chip label="Pro" tone="demo" />
        </View>
      </View>
      <View style={styles.bottom}>
        <View style={styles.copy}>
          <AppText variant="Heading/24" tone="on-brand" accessibilityRole="header">
            Tu trabajo con Arku, en un solo lugar
          </AppText>
          <AppText variant="Body/16" tone="on-brand">
            Recibe ofertas de trabajo, organiza tu agenda y atiende a cada cliente desde aquí.
          </AppText>
        </View>
        <PrimaryButton label="Ingresar" tone="acento" onPress={() => router.push('/ingresar')} />
        <SecondaryButton label="Quiero trabajar con Arku" sobreMarca onPress={() => router.push('/postular')} />
        <AppText variant="Caption/12" tone="on-brand" style={styles.center}>
          Ingresas cuando Arku te entrevista, te verifica en persona y activa tu cuenta.
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color['bg/brand-deep'], paddingHorizontal: space.xl },
  brand: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  bottom: { gap: space.md },
  copy: { gap: space.sm, marginBottom: space.md },
  center: { textAlign: 'center' },
});
