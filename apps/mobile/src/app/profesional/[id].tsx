import { useLocalSearchParams, useRouter } from 'expo-router';
import { EmptyState, FooterLayout, LoadingSkeleton, PrimaryButton, ProviderProfileView } from '@arku/app-ui';
import { useProviderProfile } from '../../components/useProviderProfile';
import { setRebookProvider } from '../../services/reserva';

/** C12 · Perfil del profesional fuera de la reserva, con «Pedir de nuevo». */
export default function Profesional() {
  const router = useRouter();
  const { id, direccion } = useLocalSearchParams<{ id: string; direccion?: string }>();
  const { profile, status, retry, toggleFavorite } = useProviderProfile(id, direccion);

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
        profile.lastVisitDate ? (
          <PrimaryButton
            label={`Pedir de nuevo a ${profile.provider.firstName}`}
            onPress={() => {
              setRebookProvider(profile.provider.id);
              router.push('/cotizar');
            }}
          />
        ) : undefined
      }
    >
      <ProviderProfileView profile={profile} onToggleFavorite={toggleFavorite} />
    </FooterLayout>
  );
}
