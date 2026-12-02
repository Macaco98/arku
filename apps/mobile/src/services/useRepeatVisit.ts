import type { Booking } from '@arku/domain';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useCustomer, useServices } from './index';
import { setRebookProvider } from './reserva';

/**
 * «Repetir esta visita»: vuelve a cotizar el mismo jardín y, si el precio sale al instante,
 * lo acepta y abre Reservar con el mismo profesional. El cliente solo elige el día y confirma.
 * Si el jardín necesita algo más (L sin foto), abre la cotización como siempre.
 */
export function useRepeatVisit() {
  const router = useRouter();
  const customer = useCustomer();
  const { gardens } = useServices();
  const [busyId, setBusyId] = useState<string>();
  const [error, setError] = useState<string>();

  const repeat = async (b: Booking) => {
    setBusyId(b.id);
    setError(undefined);
    try {
      const quote = await gardens.requestQuote(customer.id, b.gardenId);
      if (quote.status !== 'automatic') {
        router.push({ pathname: '/cotizacion/[id]', params: { id: quote.id } });
        return;
      }
      await gardens.respondToQuote(customer.id, quote.id, 'accepted');
      setRebookProvider(b.providerId);
      router.push({ pathname: '/reservar', params: { cotizacion: quote.id } });
    } catch {
      setError('No pudimos preparar la visita. Revisa que el jardín siga guardado e inténtalo de nuevo.');
    } finally {
      setBusyId(undefined);
    }
  };

  return { repeat, busyId, error };
}
