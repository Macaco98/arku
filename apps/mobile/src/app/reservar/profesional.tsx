import { formatUSD, type ProviderCard as Card, type Quote } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, ArkuChoiceCard, EmptyState, LoadingSkeleton, PrimaryButton, ProviderCard, StatusBanner, StepLayout } from '@arku/app-ui';
import { useCustomer, useServices } from '../../services';
import { RESERVA_STEPS, useReserva } from '../../services/reserva';

/** C10 + C11 · ¿Quién va a tu casa? «Arku elige por mí» o elegir de la lista. */
export default function ElegirProfesional() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings, gardens } = useServices();
  const { draft, update } = useReserva();
  const [cards, setCards] = useState<Card[]>();
  const [quote, setQuote] = useState<Quote>();
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!draft.date || !draft.window) return;
    setError(false);
    try {
      const [list, q] = await Promise.all([
        bookings.listCandidates(customer.id, draft.quoteId, draft.date, draft.window),
        gardens.getQuote(customer.id, draft.quoteId),
      ]);
      setCards(list);
      setQuote(q);
      // Si el profesional elegido ya no está libre en este horario, vuelve a «Arku elige».
      if (draft.mode === 'chosen' && !list.some((c) => c.provider.id === draft.providerId)) update({ mode: 'arku', providerId: undefined });
      // Tu profesional de confianza (favorito o quien ya vino) queda elegido la primera vez, si está libre.
      const trusted = list.find((c) => c.favorite || c.servedHere);
      if (!draft.trustedApplied && draft.mode === 'arku' && trusted) update({ mode: 'chosen', providerId: trusted.provider.id, trustedApplied: true });
      else if (!draft.trustedApplied) update({ trustedApplied: true });
    } catch {
      setError(true);
    }
    // Solo al cambiar el horario; elegir en la lista no recarga.
  }, [bookings, gardens, customer.id, draft.quoteId, draft.date, draft.window]);

  useEffect(() => {
    load();
  }, [load]);

  const served = cards?.filter((c) => c.favorite || c.servedHere) ?? [];
  const others = cards?.filter((c) => !c.favorite && !c.servedHere) ?? [];
  const choose = (id: string) => update({ mode: 'chosen', providerId: id });
  const openProfile = (id: string) => router.push({ pathname: '/reservar/perfil', params: { id } });
  const canContinue = draft.mode === 'arku' ? !!cards?.length : !!draft.providerId;

  const renderCard = (c: Card) => (
    <ProviderCard
      key={c.provider.id}
      card={c}
      selected={draft.mode === 'chosen' && draft.providerId === c.provider.id}
      onPress={() => choose(c.provider.id)}
      onProfile={() => openProfile(c.provider.id)}
    />
  );

  return (
    <StepLayout
      step={2}
      total={RESERVA_STEPS}
      stepLabel="Profesional"
      title="¿Quién va a tu casa?"
      subtitle="Todos son verificados por Arku. El precio es el mismo con cualquiera."
      footer={<PrimaryButton label="Continuar" disabled={!canContinue} onPress={() => router.push('/reservar/resumen')} />}
    >
      {error ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los profesionales" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />
      ) : !cards ? (
        <LoadingSkeleton count={3} />
      ) : cards.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="Nadie está libre en ese horario"
          message="Prueba con otro día o franja."
          actionLabel="Cambiar horario"
          onAction={() => router.back()}
        />
      ) : (
        <>
          <ArkuChoiceCard selected={draft.mode === 'arku'} onPress={() => update({ mode: 'arku', providerId: undefined })} />

          {served.length ? (
            <View style={styles.group}>
              <AppText variant="Title/20" tone="primary" accessibilityRole="header">
                Tus profesionales de confianza
              </AppText>
              {served.map(renderCard)}
            </View>
          ) : null}

          <View style={styles.group}>
            <AppText variant="Title/20" tone="primary" accessibilityRole="header">
              {served.length ? 'Otros disponibles' : 'O elige tú'}
            </AppText>
            {others.length ? (
              others.map(renderCard)
            ) : (
              <AppText variant="Body/14" tone="secondary">
                No hay más profesionales libres en ese horario.
              </AppText>
            )}
          </View>

          {quote?.price ? (
            <StatusBanner
              tipo="Info"
              title={`Precio garantizado: ${formatUSD(quote.price.baseCents)}`}
              message="Profesionales y reseñas de ejemplo para el prototipo. El precio no cambia según quién vaya."
            />
          ) : null}
        </>
      )}
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.md, marginTop: space.sm },
});
