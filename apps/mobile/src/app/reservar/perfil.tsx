import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { EmptyState } from '../../components/EmptyState';
import { FooterLayout } from '../../components/FooterLayout';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ProviderProfileView } from '../../components/ProviderProfileView';
import { useProviderProfile } from '../../components/useProviderProfile';
import { useCustomer, useServices } from '../../services';
import { useReserva } from '../../services/reserva';

/** C12 · Perfil dentro de la reserva: «Elegir a Carlos» vuelve a la lista con él seleccionado. */
export default function PerfilEnReserva() {
  const router = useRouter();
  const customer = useCustomer();
  const { gardens } = useServices();
  const { draft, update } = useReserva();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [addressId, setAddressId] = useState<string>();

  useEffect(() => {
    gardens
      .getQuote(customer.id, draft.quoteId)
      .then((q) => gardens.getGarden(customer.id, q.gardenId))
      .then(({ address }) => setAddressId(address.id))
      .catch(() => undefined);
  }, [gardens, customer.id, draft.quoteId]);

  const { profile, status, retry } = useProviderProfile(addressId ? id : undefined, addressId);

  if (status === 'error') {
    return (
      <FooterLayout>
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el perfil" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={retry} />
      </FooterLayout>
    );
  }
  if (!profile) {
    return (
      <FooterLayout>
        <LoadingSkeleton count={2} />
      </FooterLayout>
    );
  }

  return (
    <FooterLayout
      footer={
        <PrimaryButton
          label={`Elegir a ${profile.provider.firstName}`}
          onPress={() => {
            update({ mode: 'chosen', providerId: profile.provider.id });
            router.back();
          }}
        />
      }
    >
      <ProviderProfileView profile={profile} />
    </FooterLayout>
  );
}
