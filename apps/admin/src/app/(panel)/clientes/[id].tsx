import { SIZE_NAMES } from '@arku/app-ui';
import { space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, EmptyState, LoadingSkeleton, SecondaryButton } from '@arku/app-ui';
import { BookingRow, Card, Field, ListRow, Page } from '../../../components/ui';
import { useAdmin, useLive } from '../../../services';

const phone = (p: string) => `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}`;

/** A08 · Cliente: sus datos, direcciones, jardines y reservas. */
export default function Cliente() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { admin } = useAdmin();
  const { data: d, error } = useLive(useCallback(() => admin.getCustomer(id), [admin, id]));

  if (error && !d) {
    return (
      <Page title="Cliente">
        <EmptyState tone="peligro" icon="alert" title="No encontramos a este cliente" message="Vuelve a la lista de clientes." actionLabel="Ver clientes" onAction={() => router.navigate('/clientes')} />
      </Page>
    );
  }
  if (!d) {
    return (
      <Page title="Cliente">
        <LoadingSkeleton count={3} />
      </Page>
    );
  }

  const c = d.customer;
  return (
    <Page title={`${c.firstName} ${c.lastName}`} subtitle={`Cliente desde ${new Date(c.createdAt).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' })}`} action={<SecondaryButton tipo="Texto" label="Volver a clientes" onPress={() => router.navigate('/clientes')} />}>
      <View style={styles.cols}>
        <Card title="Datos" half>
          <Field label="Celular" value={phone(c.phone)} />
          <Field label="Cédula" value={c.idNumber} />
        </Card>
        <Card title="Direcciones" half>
          {d.addresses.length ? (
            d.addresses.map((a, i) => <ListRow key={a.id} title={a.label === 'Otro' && a.customLabel ? a.customLabel : a.label} detail={`${a.line}${a.reference ? ` · ${a.reference}` : ''} · ${admin.zoneName(a.coverageZoneId ?? '')}`} last={i === d.addresses.length - 1} />)
          ) : (
            <AppText tone="secondary">Sin direcciones.</AppText>
          )}
        </Card>
      </View>
      <Card title="Jardines">
        {d.gardens.length ? (
          d.gardens.map((g, i) => <ListRow key={g.id} title={g.name} detail={`${SIZE_NAMES[g.sizeBand]} · ${g.photos.length} ${g.photos.length === 1 ? 'foto' : 'fotos'}${g.accessNotes ? ` · ${g.accessNotes}` : ''}`} last={i === d.gardens.length - 1} />)
        ) : (
          <AppText tone="secondary">Todavía no registra jardines.</AppText>
        )}
      </Card>
      <Card title="Reservas">
        {d.bookings.length ? (
          d.bookings.map((r, i) => <BookingRow key={r.booking.id} row={r} last={i === d.bookings.length - 1} onPress={() => router.push(`/reservas/${r.booking.id}`)} />)
        ) : (
          <AppText tone="secondary">Todavía no reserva.</AppText>
        )}
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
});
