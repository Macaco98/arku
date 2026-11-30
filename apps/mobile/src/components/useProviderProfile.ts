import type { ProviderProfile } from '@arku/domain';
import { useCallback, useEffect, useState } from 'react';
import { useCustomer, useServices } from '../services';

/** Carga el perfil de un profesional; `addressId` marca si ya vino a esa casa. */
export function useProviderProfile(providerId: string | undefined, addressId?: string) {
  const customer = useCustomer();
  const { bookings } = useServices();
  const [profile, setProfile] = useState<ProviderProfile>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    if (!providerId) return;
    setStatus('loading');
    try {
      setProfile(await bookings.getProvider(customer.id, providerId, addressId));
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [bookings, customer.id, providerId, addressId]);

  useEffect(() => {
    load();
  }, [load]);

  return { profile, status, retry: load };
}
