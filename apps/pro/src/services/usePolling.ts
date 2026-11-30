import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

/** Cada cuánto se vuelven a leer ofertas y trabajos. */
export const POLL_MS = 3000;

/** Llama a `load` al entrar a la pantalla y cada POLL_MS mientras está visible. */
export function usePolling(load: () => unknown, enabled = true) {
  useFocusEffect(
    useCallback(() => {
      load();
      if (!enabled) return;
      const t = setInterval(load, POLL_MS);
      return () => clearInterval(t);
    }, [load, enabled]),
  );
}
