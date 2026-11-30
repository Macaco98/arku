import type { Booking, Provider, ProviderCard } from '@arku/domain';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useCustomer, useServices } from '.';
import type { ListStatus } from './useGardenList';

/** Reservas del cliente y sus profesionales («Tus profesionales»), recargadas al volver a la pantalla. */
export function useBookingList() {
  const customer = useCustomer();
  const { bookings } = useServices();
  const [status, setStatus] = useState<ListStatus>('loading');
  const [list, setList] = useState<Booking[]>([]);
  const [providers, setProviders] = useState<Record<string, Provider>>({});
  const [mine, setMine] = useState<ProviderCard[]>([]);

  const load = useCallback(async () => {
    try {
      const [all, myPros] = await Promise.all([bookings.listBookings(customer.id), bookings.myProviders(customer.id)]);
      const ids = [...new Set(all.map((b) => b.providerId).filter((x): x is string => !!x))];
      const profiles = await Promise.all(ids.map((id) => bookings.getProvider(customer.id, id).catch(() => undefined)));
      setProviders(Object.fromEntries(profiles.filter((p) => !!p).map((p) => [p.provider.id, p.provider])));
      setList(all);
      setMine(myPros);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [bookings, customer.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const providerOf = useCallback((b: Booking) => (b.providerId ? providers[b.providerId] : undefined), [providers]);
  return { status, list, providerOf, myProviders: mine, retry: load };
}
