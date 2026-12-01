import { isOpenBooking, type AdminBookingRow } from '@arku/domain';
import { space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmptyState, LoadingSkeleton, TextField } from '@arku/app-ui';
import { BookingRow, Card, Page, Tabs } from '../../../components/ui';
import { useAdmin, useLive } from '../../../services';

type Filtro = 'abiertas' | 'sin' | 'esperando' | 'terminadas' | 'canceladas' | 'todas';

const MATCH: Record<Filtro, (r: AdminBookingRow) => boolean> = {
  abiertas: (r) => isOpenBooking(r.booking),
  sin: (r) => r.booking.status === 'reassignment_pending',
  esperando: (r) => r.booking.status === 'awaiting_acceptance',
  terminadas: (r) => r.booking.status === 'completed',
  canceladas: (r) => r.booking.status === 'cancelled',
  todas: () => true,
};

/** A03 · Reservas: todas, con filtros y búsqueda por cliente, profesional o jardín. */
export default function Reservas() {
  const router = useRouter();
  const { admin } = useAdmin();
  const params = useLocalSearchParams<{ filtro?: Filtro }>();
  const [filtro, setFiltro] = useState<Filtro>(params.filtro && params.filtro in MATCH ? params.filtro : 'abiertas');
  const [q, setQ] = useState('');
  const { data, error, refresh } = useLive(useCallback(() => admin.listBookings(), [admin]));

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? [])
      .filter(MATCH[filtro])
      .filter((r) => !needle || [r.customerName, r.providerName ?? '', r.booking.snapshot.gardenName, r.zoneName].some((s) => s.toLowerCase().includes(needle)));
  }, [data, filtro, q]);

  const count = (f: Filtro) => (data ?? []).filter(MATCH[f]).length;

  return (
    <Page title="Reservas" subtitle="Toca una reserva para ver el detalle, reasignarla o cancelarla.">
      <Tabs
        value={filtro}
        onChange={setFiltro}
        options={[
          { value: 'abiertas', label: 'Abiertas', count: count('abiertas') },
          { value: 'sin', label: 'Sin profesional', count: count('sin') },
          { value: 'esperando', label: 'Esperando', count: count('esperando') },
          { value: 'terminadas', label: 'Terminadas', count: count('terminadas') },
          { value: 'canceladas', label: 'Canceladas', count: count('canceladas') },
          { value: 'todas', label: 'Todas' },
        ]}
      />
      <View style={styles.search}>
        <TextField label="Buscar" placeholder="Cliente, profesional, jardín o zona" value={q} onChangeText={setQ} autoCorrect={false} />
      </View>
      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar las reservas" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={4} />
      ) : rows.length ? (
        <Card>{rows.map((r, i) => <BookingRow key={r.booking.id} row={r} last={i === rows.length - 1} onPress={() => router.push(`/reservas/${r.booking.id}`)} />)}</Card>
      ) : (
        <EmptyState icon="calendar" title={q ? 'No hay resultados' : 'No hay reservas aquí'} message={q ? 'Prueba con otro nombre o cambia el filtro.' : 'Cuando un cliente reserve, aparecerá en esta lista.'} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  search: { maxWidth: 420, gap: space.xs },
});
