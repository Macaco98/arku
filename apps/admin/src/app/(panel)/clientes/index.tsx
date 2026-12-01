import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmptyState, LoadingSkeleton, serviceDay, TextField } from '@arku/app-ui';
import { ecuadorClock } from '@arku/domain';
import { Card, ListRow, Page } from '../../../components/ui';
import { useAdmin, useLive } from '../../../services';

/** A07 · Clientes: quiénes usan Arku, con sus jardines y reservas. */
export default function Clientes() {
  const router = useRouter();
  const { admin } = useAdmin();
  const [q, setQ] = useState('');
  const { data, error, refresh } = useLive(useCallback(() => admin.listCustomers(), [admin]));
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (data ?? []).filter((r) => !n || `${r.customer.firstName} ${r.customer.lastName} ${r.customer.phone}`.toLowerCase().includes(n.replace(/\s/g, '')) || `${r.customer.firstName} ${r.customer.lastName}`.toLowerCase().includes(n));
  }, [data, q]);

  return (
    <Page title="Clientes" subtitle="Busca por nombre o celular.">
      <View style={styles.search}>
        <TextField label="Buscar" placeholder="Nombre o celular" value={q} onChangeText={setQ} autoCorrect={false} />
      </View>
      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los clientes" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={4} />
      ) : rows.length ? (
        <Card>
          {rows.map((r, i) => (
            <ListRow
              key={r.customer.id}
              title={`${r.customer.firstName} ${r.customer.lastName}`}
              detail={`${r.gardens} ${r.gardens === 1 ? 'jardín' : 'jardines'} · ${r.bookings} ${r.bookings === 1 ? 'reserva' : 'reservas'}${r.lastBookingDate ? ` · última: ${serviceDay(r.lastBookingDate, ecuadorClock(new Date()).date)}` : ''}`}
              last={i === rows.length - 1}
              onPress={() => router.push(`/clientes/${r.customer.id}`)}
            />
          ))}
        </Card>
      ) : (
        <EmptyState icon="leaf" title={q ? 'No hay resultados' : 'Aún no hay clientes'} message={q ? 'Prueba con otro nombre o número.' : 'Cuando alguien cree su cuenta en Arku, aparecerá aquí.'} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  search: { maxWidth: 420, gap: space.xs },
});
