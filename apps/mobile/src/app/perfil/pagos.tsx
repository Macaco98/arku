import { cardLabel, isCardExpired, type PaymentCard } from '@arku/domain';
import { space, touchMin } from '@arku/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, ConfirmDialog, EmptyState, FooterLayout, LoadingSkeleton, PaymentMethodCard, PrimaryButton, StatusBanner, Toast } from '@arku/app-ui';
import { useCustomer, useServices } from '../../services';
import { takeFlash } from '../../services/flash';

/** C52 · Perfil › Métodos de pago: ver, agregar, elegir la principal y quitar tarjetas. */
export default function MetodosDePago() {
  const router = useRouter();
  const customer = useCustomer();
  const { payments } = useServices();
  const [cards, setCards] = useState<PaymentCard[]>();
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState<PaymentCard>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const now = new Date();

  const load = useCallback(async () => {
    try {
      setCards(await payments.listCards(customer.id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [payments, customer.id]);

  useFocusEffect(
    useCallback(() => {
      load();
      const flash = takeFlash();
      if (flash) setToast(flash);
    }, [load]),
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const act = async (kind: string, action: () => Promise<unknown>, done: string) => {
    setBusy(kind);
    setError(undefined);
    try {
      await action();
      await load();
      setToast(done);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <View style={styles.flex}>
      <FooterLayout footer={cards ? <PrimaryButton label="Agregar tarjeta" onPress={() => router.push('/perfil/tarjeta')} /> : undefined}>
        <AppText tone="secondary">La tarjeta principal es la que usamos al reservar. Puedes elegir otra en cada reserva.</AppText>
        {error ? <StatusBanner tipo="Error" title="No se pudo completar" message={error} /> : null}
        {failed && !cards ? (
          <EmptyState tone="peligro" icon="alert" title="No pudimos cargar tus tarjetas" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />
        ) : !cards ? (
          <LoadingSkeleton count={2} />
        ) : !cards.length ? (
          <EmptyState icon="card" title="Aún no tienes tarjetas" message="Agrega una tarjeta de crédito o débito para reservar. No se cobra nada al guardarla." />
        ) : (
          cards.map((c) => {
            const expired = isCardExpired(c, now);
            return (
              <PaymentMethodCard
                key={c.id}
                card={c}
                now={now}
                onRemove={busy ? undefined : () => setRemoving(c)}
                footer={
                  !c.isDefault && !expired ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={!!busy}
                      onPress={() => act(`d${c.id}`, () => payments.setDefault(customer.id, c.id), `${cardLabel(c)} es tu tarjeta principal.`)}
                      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                    >
                      <AppText variant="Label/14" tone="brand">
                        Usar como principal
                      </AppText>
                    </Pressable>
                  ) : undefined
                }
              />
            );
          })
        )}
      </FooterLayout>
      <ConfirmDialog
        visible={!!removing}
        title={removing ? `¿Quitar ${cardLabel(removing).replace(/ (crédito|débito)/, '')}?` : ''}
        message={
          removing?.isDefault && (cards?.length ?? 0) > 1
            ? 'Tus próximas reservas usarán otra de tus tarjetas como principal. Puedes volver a agregarla cuando quieras.'
            : 'Dejará de aparecer al reservar. Puedes volver a agregarla cuando quieras.'
        }
        confirmLabel="Mantener tarjeta"
        onConfirm={() => setRemoving(undefined)}
        destructiveLabel="Quitar tarjeta"
        onDestructive={() => {
          const c = removing!;
          setRemoving(undefined);
          act(`r${c.id}`, () => payments.removeCard(customer.id, c.id), 'Quitamos la tarjeta.');
        }}
      />
      {toast ? <Toast icon="check" message={toast} bottom={120} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Enlace compacto dentro de la tarjeta; mantiene 44 px de alto para el dedo.
  link: { minHeight: touchMin, justifyContent: 'center', alignSelf: 'flex-start', marginVertical: -space.sm },
  pressed: { opacity: 0.6 },
});
