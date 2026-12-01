import { cardLabel } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { AppText } from '@arku/app-ui';
import { AddCardForm } from '../../components/AddCardForm';
import { useCustomer, useServices } from '../../services';
import { setFlash } from '../../services/flash';

/** C50 · Agregar tarjeta desde Perfil › Métodos de pago. */
export default function TarjetaPerfil() {
  const router = useRouter();
  const customer = useCustomer();
  const { payments } = useServices();
  const [hasCards, setHasCards] = useState(false);

  useEffect(() => {
    payments.listCards(customer.id).then((c) => setHasCards(c.length > 0), () => undefined);
  }, [payments, customer.id]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText tone="secondary">Crédito o débito. La usaremos cuando reserves; no se cobra nada al guardarla.</AppText>
        <AddCardForm
          submitLabel="Guardar tarjeta"
          askDefault={hasCards}
          onAdded={(card) => {
            setFlash(`Guardamos tu ${cardLabel(card)}.`);
            router.back();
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
