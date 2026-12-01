import { color, radius, text, touchMin } from '@arku/ui';
import { Redirect, Stack, useGlobalSearchParams, useNavigation } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon } from '@arku/app-ui';
import { useServices } from '../../services';
import { ReservaProvider, takeRebookProvider } from '../../services/reserva';

const TITLES: Record<string, string> = { index: 'Reservar', profesional: 'Reservar', perfil: 'Profesional', resumen: 'Revisa tu reserva', pago: 'Método de pago', tarjeta: 'Agregar tarjeta' };

/** C09–C13 · Reservar: cuándo, quién y resumen. El borrador vive aquí hasta «Confirmar reserva». */
export default function ReservarLayout() {
  const { customer, sessionStatus } = useServices();
  const parent = useNavigation();
  const { cotizacion } = useGlobalSearchParams<{ cotizacion?: string }>();
  const [initial] = useState(() => {
    const rebookProviderId = takeRebookProvider();
    return {
      quoteId: cotizacion ?? '',
      mode: rebookProviderId ? ('chosen' as const) : ('arku' as const),
      providerId: rebookProviderId,
      rebookProviderId,
    };
  });

  if (sessionStatus === 'loading') return null;
  if (!customer) return <Redirect href="/" />;
  if (!initial.quoteId) return <Redirect href="/jardines" />;

  return (
    <ReservaProvider initial={initial}>
      <Stack
        screenOptions={({ route }) => ({
          title: TITLES[route.name] ?? 'Reservar',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: color['bg/canvas'] },
          headerTintColor: color['text/primary'],
          headerTitleStyle: { fontFamily: text['Body/16 Strong'].fontFamily },
          headerTitleAlign: 'center',
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: color['bg/canvas'] },
          headerLeft:
            route.name === 'index'
              ? () => (
                  <Pressable
                    onPress={() => parent.canGoBack() && parent.goBack()}
                    accessibilityRole="button"
                    accessibilityLabel="Salir de la reserva"
                    style={styles.close}
                  >
                    <Icon name="close" size={24} color={color['text/primary']} />
                  </Pressable>
                )
              : undefined,
        })}
      />
    </ReservaProvider>
  );
}

const styles = StyleSheet.create({
  close: { width: touchMin, height: touchMin, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', marginLeft: -8 },
});
