import { monthLabel } from '@arku/app-ui';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, EmptyState, LoadingSkeleton, SecondaryButton } from '@arku/app-ui';
import { BookingRow, Card, money, Page, Stat } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

/** A02 · Resumen: lo que hay que atender hoy y cómo va el mes. */
export default function Resumen() {
  const router = useRouter();
  const { admin } = useAdmin();
  const { data: o, error, refresh } = useLive(useCallback(() => admin.overview(), [admin]));

  return (
    <Page title="Resumen" subtitle="Lo que hay que atender hoy. Se actualiza solo.">
      {error && !o ? <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el resumen" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} /> : null}
      {!o ? (
        error ? null : <LoadingSkeleton count={3} />
      ) : (
        <>
          <View style={styles.stats}>
            <Stat icon="alert" tone={o.unassigned.length ? 'peligro' : 'marca'} label="Sin profesional" value={String(o.unassigned.length)} hint="Nadie aceptó o el profesional canceló." onPress={() => router.navigate({ pathname: '/reservas', params: { filtro: 'sin' } })} />
            <Stat icon="clock" tone="acento" label="Esperando al profesional" value={String(o.awaitingCount)} hint="Tienen 1 hora para responder." onPress={() => router.navigate({ pathname: '/reservas', params: { filtro: 'esperando' } })} />
            <Stat icon="calendar" label="Visitas de hoy" value={String(o.todayBookings.length)} onPress={() => router.navigate({ pathname: '/reservas', params: { filtro: 'abiertas' } })} />
            <Stat icon="chat" tone={o.openIssues ? 'peligro' : 'marca'} label="Problemas abiertos" value={String(o.openIssues)} onPress={() => router.navigate('/problemas')} />
            <Stat icon="note" tone={o.newApplications ? 'acento' : 'marca'} label="Postulaciones por llamar" value={String(o.newApplications)} hint="Quieren trabajar con Arku." onPress={() => router.navigate('/postulaciones')} />
            <Stat icon="card" tone={o.payoutsDue ? 'acento' : 'marca'} label="Profesionales por pagar" value={String(o.payoutsDue)} hint="El procesador ya acreditó su dinero." onPress={() => router.navigate('/pagos')} />
          </View>

          <Card title="Necesitan un profesional">
            {o.unassigned.length ? (
              o.unassigned.map((r, i) => <BookingRow key={r.booking.id} row={r} last={i === o.unassigned.length - 1} onPress={() => router.push(`/reservas/${r.booking.id}`)} />)
            ) : (
              <AppText tone="secondary">Todo en orden: cada reserva tiene profesional o está esperando su respuesta.</AppText>
            )}
          </Card>

          <Card title="Visitas de hoy">
            {o.todayBookings.length ? (
              o.todayBookings.map((r, i) => <BookingRow key={r.booking.id} row={r} last={i === o.todayBookings.length - 1} onPress={() => router.push(`/reservas/${r.booking.id}`)} />)
            ) : (
              <AppText tone="secondary">No hay visitas para hoy.</AppText>
            )}
          </Card>

          <Card title={`${monthLabel(o.month.month)} · trabajos terminados`} action={<SecondaryButton tipo="Texto" label="Ver profesionales" onPress={() => router.navigate('/profesionales')} />}>
            <View style={styles.stats}>
              <Money label="Pagaron los clientes" value={money(o.month.clientCents)} detail={`${o.month.completed} ${o.month.completed === 1 ? 'jardín' : 'jardines'}, con extras`} />
              <Money label="Reciben los profesionales" value={money(o.month.providerCents)} detail="Sin contar propinas" />
              <Money label="Queda para Arku" value={money(o.month.arkuCents)} detail="Margen de los jardines y el 10 % de los extras" strong />
              <Money label="Propinas" value={money(o.month.tipsCents)} detail="100 % para los profesionales" />
            </View>
            <AppText variant="Caption/12" tone="secondary">
              Versión de prueba: todavía no se cobra con tarjeta. Al cliente se le cobra cuando el profesional termina; al profesional se le paga cuando el procesador acredita ese cobro en la cuenta de Arku.
            </AppText>
          </Card>
        </>
      )}
    </Page>
  );
}

function Money({ label, value, detail, strong }: { label: string; value: string; detail: string; strong?: boolean }) {
  return (
    <View style={styles.money}>
      <AppText variant="Caption/12" tone="secondary">
        {label}
      </AppText>
      <AppText variant={strong ? 'Heading/24' : 'Title/20'} tone={strong ? 'brand' : 'primary'}>
        {value}
      </AppText>
      <AppText variant="Caption/12" tone="secondary">
        {detail}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  money: { flexGrow: 1, flexBasis: 180, gap: 2 },
});
