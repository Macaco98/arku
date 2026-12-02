import { createDevSettingsRepository, loadSettings, startingPriceCents, type Cents } from '@arku/domain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { backend } from './backend';

/**
 * «Desde $45» de la bienvenida, antes de crear cuenta. En demostración lee los precios que el equipo
 * cambia en Arku Admin (mismas claves del dispositivo); con Supabase, el servidor aún usa los fijos.
 */
export function useStartingPrice(): Cents {
  const [cents, setCents] = useState(() => startingPriceCents());
  useEffect(() => {
    if (backend !== 'demo') return;
    loadSettings(createDevSettingsRepository(AsyncStorage))
      .then((s) => setCents(startingPriceCents(s)))
      .catch(() => undefined);
  }, []);
  return cents;
}
