import { useLocalSearchParams, useRouter } from 'expo-router';
import { EmptyState } from '../../components/EmptyState';
import { FooterLayout } from '../../components/FooterLayout';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ProviderProfileView } from '../../components/ProviderProfileView';
import { useProviderProfile } from '../../components/useProviderProfile';
import { setRebookProvider } from '../../services/reserva';

/** C12 · Perfil del profesional fuera de la reserva, con «Pedir de nuevo». */
export default function Profesional() {
  const router = useRouter();
  const { id, direccion } = useLocalSearchParams<{ id: string; direccion?: string }>();
  const { profile, status, retry } = useProviderProfile(id, direccion);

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
      <ProviderProfileView profile={profile} />
    </FooterLayout>
  );
}
