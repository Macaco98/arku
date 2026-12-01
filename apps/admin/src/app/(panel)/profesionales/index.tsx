import { space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, EmptyState, LoadingSkeleton, PrimaryButton } from '@arku/app-ui';
import { Card, ListRow, money, Page } from '../../../components/ui';
import { useAdmin, useLive } from '../../../services';

/** A05 · Profesionales: quién está activo, cómo lo califican y cuánto recibe este mes. */
export default function Profesionales() {
  const router = useRouter();
  const { admin } = useAdmin();
  const { data, error, refresh } = useLive(useCallback(() => admin.listProviders(), [admin]));

  return (
    <Page
      title="Profesionales"
      subtitle="Solo entran a Arku Pro los que están activos y verificados."
      action={
        <View style={styles.add}>
          <PrimaryButton label="Agregar profesional" onPress={() => router.push('/profesionales/nuevo')} />
        </View>
      }
    >
      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los profesionales" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={4} />
      ) : data.length ? (
        <Card>
          {data.map((r, i) => {
            const p = r.provider;
            const zones = p.coverageZoneIds.map((z) => admin.zoneName(z)).join(' y ');
            const rating = r.rating.count ? `${r.rating.average.toFixed(1).replace('.', ',')} ★ (${r.rating.count})` : 'Sin reseñas';
            return (
              <ListRow
                key={p.id}
                title={`${p.firstName} ${p.lastName}`}
                detail={`${zones} · ${rating} · ${r.upcomingJobs} por hacer · Este mes: ${r.monthJobs} ${r.monthJobs === 1 ? 'jardín' : 'jardines'}, recibe ${money(r.monthPayCents)}`}
                last={i === data.length - 1}
                onPress={() => router.push(`/profesionales/${p.id}`)}
                right={<Chip label={!p.active ? 'Inactivo' : p.verifiedAt ? 'Activo' : 'Sin verificar'} tone={!p.active ? 'neutro' : p.verifiedAt ? 'marca' : 'acento'} />}
              />
            );
          })}
        </Card>
      ) : (
        <EmptyState icon="user" title="Aún no hay profesionales" message="Agrega al primero para que pueda entrar a Arku Pro." actionLabel="Agregar profesional" onAction={() => router.push('/profesionales/nuevo')} />
      )}
      <AppText variant="Caption/12" tone="secondary">
        Los profesionales ven solo lo que reciben, nunca el precio al cliente ni la comisión de Arku.
      </AppText>
    </Page>
  );
}

const styles = StyleSheet.create({
  add: { minWidth: 220 },
});
