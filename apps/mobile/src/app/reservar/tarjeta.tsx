import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { space } from '@arku/ui';
import { AppText } from '@arku/app-ui';
import { AddCardForm } from '../../components/AddCardForm';
import { useCustomer, useServices } from '../../services';
import { useReserva } from '../../services/reserva';

/** C50 · Agregar tarjeta durante la reserva: la primera vez es obligatoria para confirmar. */
export default function TarjetaReserva() {
  const router = useRouter();
  const customer = useCustomer();
  const { payments } = useServices();
  const { update } = useReserva();
  const [hasCards, setHasCards] = useState(false);

  useEffect(() => {
    payments.listCards(customer.id).then((c) => setHasCards(c.length > 0), () => undefined);
  }, [payments, customer.id]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          {hasCards ? 'Agregar otra tarjeta' : 'Agrega tu tarjeta'}
        </AppText>
        <AppText tone="secondary">
          {hasCards ? 'Quedará guardada para tus próximas reservas.' : 'La necesitas para tu primera reserva. Queda guardada y la verás cada vez que reserves; puedes cambiarla en tu perfil.'}
        </AppText>
        <AddCardForm
          submitLabel="Guardar y usar esta tarjeta"
          askDefault={hasCards}
          onAdded={(card) => {
            update({ cardId: card.id });
            // Vuelve al resumen aunque haya llegado desde «Elegir tarjeta».
            router.dismissTo('/reservar/resumen');
          }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, paddingTop: space.sm, gap: space.md },
});
