import { type Invoice } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, EmptyState, InvoiceRow, LoadingSkeleton, SecondaryButton, shortDate, StatusBanner } from '@arku/app-ui';
import { useCustomer, useServices } from '../../services';

/** C48 · Mis facturas: una por cada visita cobrada, de la más nueva a la más antigua. */
export default function Facturas() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const [items, setItems] = useState<Invoice[]>();
  const [email, setEmail] = useState<string>();
  const [error, setError] = useState<string>();

  useFocusEffect(
    useCallback(() => {
      bookings.invoices(customer.id).then(setItems, () => setError('No pudimos cargar tus facturas. Revisa tu conexión.'));
      bookings.billingProfile(customer.id).then((p) => setEmail(p.saved ? p.email : ''), () => undefined);
    }, [bookings, customer.id]),
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {email === '' ? (
        <StatusBanner tipo="Advertencia" title="Agrega tu correo" message="Así te enviamos cada factura apenas se emite." actionLabel="Agregar correo" onAction={() => router.push('/perfil/facturacion')} />
      ) : null}
      {error ? (
        <StatusBanner tipo="Error" title="No se pudo cargar" message={error} />
      ) : !items ? (
        <LoadingSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyState icon="receipt" title="Aún no tienes facturas" message="Cuando un profesional termine tu visita y se haga el cobro, tu factura aparece aquí." />
      ) : (
        <View style={styles.card}>
          {items.map((inv, i) => (
            <InvoiceRow key={inv.id} invoice={inv} date={shortDate(inv.issuedAt)} divider={i > 0} onPress={() => router.push({ pathname: '/factura/[id]', params: { id: inv.id } })} />
          ))}
        </View>
      )}
      {email ? (
        <View style={styles.mail}>
          <AppText variant="Caption/12" tone="secondary">
            Las enviamos a {email}.
          </AppText>
          <SecondaryButton tipo="Texto" label="Cambiar datos de facturación" onPress={() => router.push('/perfil/facturacion')} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.lg },
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'], overflow: 'hidden' },
  mail: { alignItems: 'center', gap: space.xs },
});
