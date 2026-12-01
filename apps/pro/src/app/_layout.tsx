import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { color, text } from '@arku/ui';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ProServicesProvider } from '../services';

/** Arku Pro: la app de los profesionales que Arku verificó y activó. */
export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <ProServicesProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            headerStyle: { backgroundColor: color['bg/canvas'] },
            headerTintColor: color['text/primary'],
            headerTitleStyle: { fontFamily: text['Body/16 Strong'].fontFamily },
            headerTitleAlign: 'center',
            contentStyle: { backgroundColor: color['bg/canvas'] },
            headerBackButtonDisplayMode: 'minimal',
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="ingresar" options={{ title: '' }} />
          <Stack.Screen name="codigo" options={{ title: '' }} />
          <Stack.Screen name="postular" options={{ title: 'Quiero trabajar con Arku' }} />
          <Stack.Screen name="postulacion-enviada" options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="oferta/[id]" options={{ title: 'Nueva oferta' }} />
          <Stack.Screen name="trabajo/[id]" options={{ title: 'Trabajo' }} />
          <Stack.Screen name="horario/[id]" options={{ title: 'Otro horario' }} />
          <Stack.Screen name="extra/[id]" options={{ title: 'Extra' }} />
          <Stack.Screen name="terminar/[id]" options={{ title: 'Terminar' }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
          <Stack.Screen name="ganancias" options={{ title: 'Ganancias e historial' }} />
          <Stack.Screen name="notificaciones" options={{ title: 'Notificaciones' }} />
          <Stack.Screen name="disponibilidad" options={{ title: 'Días y horarios' }} />
        </Stack>
      </ProServicesProvider>
    </SafeAreaProvider>
  );
}
