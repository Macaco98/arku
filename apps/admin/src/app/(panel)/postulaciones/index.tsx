import { APPLICATION_STATUS, isOpenApplication, type ApplicationStatus } from '@arku/domain';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppText, Chip, EmptyState, LoadingSkeleton, serviceDay, shortDate } from '@arku/app-ui';
import { Card, ListRow, Page, Tabs } from '../../../components/ui';
import { useAdmin, useLive } from '../../../services';

const TONE: Record<ApplicationStatus, 'acento' | 'marca' | 'neutro'> = { received: 'acento', interview: 'marca', approved: 'marca', declined: 'neutro' };

/** A09 · Postulaciones: profesionales que tocaron «Quiero trabajar con Arku» en Arku Pro. */
export default function Postulaciones() {
  const router = useRouter();
  const { admin } = useAdmin();
  const { data, error, refresh } = useLive(useCallback(() => admin.listApplications(), [admin]));
  const [tab, setTab] = useState<'open' | 'closed'>('open');
  const open = data?.filter(isOpenApplication) ?? [];
  const closed = data?.filter((a) => !isOpenApplication(a)) ?? [];
  const list = tab === 'open' ? open : closed;

  return (
    <Page title="Postulaciones" subtitle="Llama a cada persona, agenda la entrevista y, si la apruebas, completa su verificación en la ficha del profesional.">
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'open', label: 'Por atender', count: open.length },
          { value: 'closed', label: 'Cerradas', count: closed.length },
        ]}
      />
      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar las postulaciones" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={3} />
      ) : list.length ? (
        <Card>
          {list.map((a, i) => (
            <ListRow
              key={a.id}
              title={`${a.firstName} ${a.lastName}`}
              detail={`${a.coverageZoneIds.map((z) => admin.zoneName(z)).join(' y ')} · ${a.yearsExperience} ${a.yearsExperience === 1 ? 'año' : 'años'} de experiencia · ${
                a.status === 'interview' && a.interview ? `Entrevista: ${serviceDay(a.interview.date)}, ${a.interview.time}` : `Postuló el ${shortDate(a.createdAt)}`
              }`}
              last={i === list.length - 1}
              onPress={() => router.push(`/postulaciones/${a.id}`)}
              right={<Chip label={APPLICATION_STATUS[a.status]} tone={TONE[a.status]} />}
            />
          ))}
        </Card>
      ) : (
        <EmptyState
          icon="user"
          title={tab === 'open' ? 'No hay postulaciones por atender' : 'Aún no hay postulaciones cerradas'}
          message={tab === 'open' ? 'Cuando alguien toque «Quiero trabajar con Arku» en Arku Pro, aparecerá aquí.' : 'Aquí quedan las aprobadas y las que no siguieron.'}
        />
      )}
      <AppText variant="Caption/12" tone="secondary">
        La postulación no pide cédula: la revisas en persona en la entrevista. Al aprobar, su ficha guarda solo los últimos 4 dígitos.
      </AppText>
    </Page>
  );
}
