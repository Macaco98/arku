import { ARKU_ISSUER, IVA_PERCENT } from '@arku/domain';
import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, EmptyState, LoadingSkeleton, shortDate, StatusBanner } from '@arku/app-ui';
import { Card, ListRow, money, Page, Stat } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

/**
 * A23 · Facturas: las facturas electrónicas que Arku emite al cobrar cada visita (Bernardo, 2026-12-08).
 * Los precios incluyen el IVA del 15 %. En esta versión son de prueba y no se envían al SRI.
 */
export default function Facturas() {
  const router = useRouter();
  const { admin } = useAdmin();
  const { data, error, refresh } = useLive(useCallback(() => admin.invoicesBoard(), [admin]));

  return (
    <Page title="Facturas" subtitle={`Una por cada visita cobrada. Los precios incluyen el IVA del ${IVA_PERCENT} %.`}>
      {ARKU_ISSUER.isDemo ? (
        <StatusBanner tipo="Info" title="Facturas de prueba" message="Para emitirlas de verdad faltan el RUC de Arku, la firma electrónica y el proveedor de facturación autorizado por el SRI." />
      ) : null}
      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar las facturas" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={4} />
      ) : (
        <>
          <View style={styles.stats}>
            <Stat icon="receipt" label="Facturado este mes" value={money(data.month.totalCents)} hint={`${data.month.count} ${data.month.count === 1 ? 'factura' : 'facturas'}`} />
            <Stat icon="card" label={`IVA ${IVA_PERCENT} % del mes`} value={money(data.month.ivaCents)} hint="Lo que Arku declara al SRI." />
            <Stat icon="mail" tone={data.notEmailed ? 'acento' : 'marca'} label="Sin correo" value={String(data.notEmailed)} hint={data.notEmailed ? 'Clientes que no pusieron correo.' : 'Todas llegaron al correo.'} />
          </View>
          {data.rows.length ? (
            <Card>
              {data.rows.map(({ invoice: inv, customerName }, i) => (
                <ListRow
                  key={inv.id}
                  title={`${inv.number} · ${customerName}`}
                  detail={`${shortDate(inv.issuedAt)} · ${inv.gardenName}${inv.buyer.name === customerName ? "" : ` · a nombre de ${inv.buyer.name}`}`}
                  right={
                    <View style={styles.right}>
                      <Chip label={money(inv.totalCents)} tone="marca" />
                      {inv.emailedTo ? null : <Chip label="Sin correo" tone="acento" />}
                    </View>
                  }
                  last={i === data.rows.length - 1}
                  onPress={() => router.push(`/reservas/${inv.bookingId}`)}
                />
              ))}
            </Card>
          ) : (
            <EmptyState icon="receipt" title="Aún no hay facturas" message="Se emiten solas cuando el profesional termina una visita y se cobra." />
          )}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  right: { flexDirection: 'row', gap: space.xs, alignItems: 'center' },
});
