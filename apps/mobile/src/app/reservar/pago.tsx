import { isCardExpired, type PaymentCard } from '@arku/domain';
import { space } from '@arku/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppText, EmptyState, FooterLayout, LoadingSkeleton, PaymentMethodCard, PrimaryButton, SecondaryButton } from '@arku/app-ui';
import { StyleSheet, View } from 'react-native';
import { useCustomer, useServices } from '../../services';
import { useReserva } from '../../services/reserva';

/** C51 · Elegir con qué tarjeta pagar esta reserva. */
export default function ElegirPago() {
  const router = useRouter();
  const customer = useCustomer();
  const { payments } = useServices();
  const { draft, update } = useReserva();
  const [cards, setCards] = useState<PaymentCard[]>();
  const [failed, setFailed] = useState(false);
  const now = new Date();

  useFocusEffect(
    useCallback(() => {
      payments.listCards(customer.id).then(
        (c) => {
          setCards(c);
          setFailed(false);
        },
        () => setFailed(true),
      );
    }, [payments, customer.id]),
  );

  const chosen = draft.cardId ?? cards?.find((c) => c.isDefault)?.id;

  return (
    <FooterLayout
      footer={
        <>
          <PrimaryButton label="Usar esta tarjeta" disabled={!chosen} onPress={() => router.back()} />
          <SecondaryButton label="Agregar otra tarjeta" onPress={() => router.push('/reservar/tarjeta')} />
        </>
      }
    >
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        ¿Con qué tarjeta pagas?
      </AppText>
      {failed ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar tus tarjetas" message="Inténtalo de nuevo en un momento." />
      ) : !cards ? (
        <LoadingSkeleton count={2} />
      ) : (
        <View style={styles.list} accessibilityRole="radiogroup">
          {cards.map((c) => {
            const expired = isCardExpired(c, now);
            return <PaymentMethodCard key={c.id} card={c} now={now} selected={c.id === chosen} onPress={expired ? undefined : () => update({ cardId: c.id })} />;
          })}
        </View>
      )}
    </FooterLayout>
  );
}

const styles = StyleSheet.create({ list: { gap: space.sm } });
