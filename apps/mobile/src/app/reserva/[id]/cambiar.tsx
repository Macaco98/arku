import { type Booking, type ProviderCard as Card } from '@arku/domain';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppText } from '../../../components/AppText';
import { EmptyState } from '../../../components/EmptyState';
import { FooterLayout } from '../../../components/FooterLayout';
import { LoadingSkeleton } from '../../../components/LoadingSkeleton';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ProviderCard } from '../../../components/ProviderCard';
import { StatusBanner } from '../../../components/StatusBanner';
import { useCustomer, useServices } from '../../../services';

/** C33 · Elegir otro profesional para el mismo horario y el mismo precio. */
export default function CambiarProfesional() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking>();
  const [cards, setCards] = useState<Card[]>();
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setError(undefined);
    try {
      const b = await bookings.getBooking(customer.id, id);
      setBooking(b);
      setCards(await bookings.listCandidates(customer.id, b.quoteId, b.date, b.window, b.declinedProviderIds));
    } catch {
      setError('No pudimos cargar los profesionales.');
    }
  }, [bookings, customer.id, id]);

  useEffect(() => {
    load();
  }, [load]);

  const offer = async () => {
    if (!selected) return;
    setBusy(true);
    setError(undefined);
    try {
      await bookings.reassign(customer.id, id, { mode: 'chosen', providerId: selected });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar.');
      setBusy(false);
    }
  };

  const name = cards?.find((c) => c.provider.id === selected)?.provider.firstName;

  return (
    <FooterLayout footer={<PrimaryButton label={name ? `Ofrecer a ${name}` : 'Elige un profesional'} disabled={!selected} loading={busy} onPress={offer} />}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        Elige a otro profesional
      </AppText>
      <AppText variant="Body/14" tone="secondary">
        Mismo horario y mismo precio. No te mostramos a quien ya no pudo ir.
      </AppText>
      {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}
      {!cards ? (
        <LoadingSkeleton count={3} />
      ) : cards.length === 0 ? (
        <EmptyState icon="calendar" title="Nadie más está libre" message="Vuelve y cancela sin costo para reservar otro día." actionLabel="Volver" onAction={() => router.back()} />
      ) : (
        cards.map((c) => (
          <ProviderCard
            key={c.provider.id}
            card={c}
            selected={selected === c.provider.id}
            onPress={() => setSelected(c.provider.id)}
            onProfile={() => router.push({ pathname: '/profesional/[id]', params: { id: c.provider.id, direccion: booking?.addressId } })}
          />
        ))
      )}
    </FooterLayout>
  );
}
