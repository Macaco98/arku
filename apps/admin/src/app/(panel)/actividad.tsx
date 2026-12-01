import { ACTIVITY_AREAS, ACTIVITY_PAGE, type ActivityArea } from '@arku/domain';
import { space } from '@arku/ui';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, EmptyState, LoadingSkeleton } from '@arku/app-ui';
import { ActivityList } from '../../components/ActivityList';
import { Card, Page, Tabs } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

type AreaFilter = ActivityArea | 'all';
const AREAS: AreaFilter[] = ['all', 'bookings', 'providers', 'applications', 'payouts', 'settings', 'access'];

/** A15 · Actividad: qué hizo cada persona del equipo y cuándo. Nadie lo puede editar ni borrar. */
export default function Actividad() {
  const { admin } = useAdmin();
  const [area, setArea] = useState<AreaFilter>('all');
  const [actorId, setActorId] = useState<string>();
  const { data, error, refresh } = useLive(useCallback(() => admin.listActivity({ area: area === 'all' ? undefined : area, actorId }), [admin, area, actorId]));
  const { data: team } = useLive(useCallback(() => admin.listTeam(), [admin]));

  return (
    <Page title="Actividad" subtitle="Lo que hizo cada persona del equipo en el panel, con la hora. No se puede editar ni borrar.">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Tabs value={area} onChange={setArea} options={AREAS.map((a) => ({ value: a, label: a === 'all' ? 'Todo' : ACTIVITY_AREAS[a] }))} />
      </ScrollView>
      {team && team.length > 1 ? (
        <View style={styles.people}>
          <AppText variant="Label/14" tone="body">
            Persona
          </AppText>
          <View style={styles.chips}>
            <ChoiceChip label="Todas" selected={!actorId} onPress={() => setActorId(undefined)} />
            {team.map((m) => (
              <ChoiceChip key={m.id} label={`${m.firstName} ${m.lastName}`} selected={actorId === m.id} onPress={() => setActorId(actorId === m.id ? undefined : m.id)} />
            ))}
          </View>
        </View>
      ) : null}

      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar la actividad" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={3} />
      ) : (
        <Card>
          <ActivityList entries={data} empty={area === 'all' && !actorId ? 'Todavía no hay actividad. Aquí verás cada cambio que haga el equipo.' : 'No hay actividad con estos filtros.'} />
          {data.length >= ACTIVITY_PAGE ? (
            <AppText variant="Caption/12" tone="secondary">
              Se muestran los {ACTIVITY_PAGE} registros más recientes. Usa los filtros para ver otros.
            </AppText>
          ) : null}
        </Card>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm },
  people: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
