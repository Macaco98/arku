import { ISSUE_CATEGORIES } from '@arku/domain';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Chip, EmptyState, LoadingSkeleton } from '@arku/app-ui';
import { Card, ListRow, Page, when } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

/** A09 · Problemas que reportaron los clientes después del servicio. */
export default function Problemas() {
  const router = useRouter();
  const { admin } = useAdmin();
  const { data, error, refresh } = useLive(useCallback(() => admin.listIssues(), [admin]));

  return (
    <Page title="Problemas" subtitle="Lo que reportaron los clientes. Al resolverlo, el cliente recibe tu respuesta en su app.">
      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los problemas" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={3} />
      ) : data.length ? (
        <Card>
          {data.map((r, i) => {
            const issue = r.booking.issueReport!;
            return (
              <ListRow
                key={r.booking.id}
                title={`${ISSUE_CATEGORIES[issue.category]} · ${r.customerName}`}
                detail={`${issue.detail} · ${r.booking.snapshot.gardenName}, ${when(r.booking)} · ${r.providerName ?? 'Sin profesional'}`}
                last={i === data.length - 1}
                right={<Chip label={issue.status === 'open' ? 'Abierto' : 'Resuelto'} tone={issue.status === 'open' ? 'peligro' : 'neutro'} />}
                onPress={() => router.push(`/reservas/${r.booking.id}`)}
              />
            );
          })}
        </Card>
      ) : (
        <EmptyState icon="check" title="No hay problemas reportados" message="Cuando un cliente reporte algo después del servicio, aparecerá aquí." />
      )}
    </Page>
  );
}
