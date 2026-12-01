import { addDays, QUALITY_WINDOW_DAYS, type ProviderQuality, type WeekReport } from '@arku/domain';
import { color, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Chip, EmptyState, LoadingSkeleton } from '@arku/app-ui';
import { Card, ListRow, money, Page, Stat } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** «30 nov – 6 dic» */
function weekLabel(monday: string) {
  const f = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
  return `${f(monday)} – ${f(addDays(monday, 6))}`;
}
const decimal = (n?: number) => (n === undefined ? '—' : n.toFixed(1).replace('.', ','));
const minutes = (n?: number) => (n === undefined ? '—' : n < 1 ? 'Menos de 1 min' : n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${n % 60} min`);

const COLUMNS: { label: string; width: number; value: (w: WeekReport) => string }[] = [
  { label: 'Semana', width: 128, value: (w) => weekLabel(w.week) },
  { label: 'Reservas', width: 80, value: (w) => String(w.booked) },
  { label: 'Terminados', width: 92, value: (w) => String(w.completed) },
  { label: 'Cobrado', width: 104, value: (w) => money(w.clientCents) },
  { label: 'Canceladas', width: 92, value: (w) => String(w.cancelled) },
  { label: 'Canceló el profesional', width: 104, value: (w) => String(w.providerCancellations) },
  { label: 'Sin respuesta', width: 96, value: (w) => String(w.timeouts) },
  { label: 'Tardan en aceptar', width: 112, value: (w) => minutes(w.medianAcceptMinutes) },
  { label: 'Calificación', width: 96, value: (w) => (w.reviews ? `${decimal(w.rating)} (${w.reviews})` : '—') },
  { label: 'Problemas', width: 88, value: (w) => String(w.issues) },
  { label: 'Garantías', width: 84, value: (w) => String(w.redos) },
];

function qualityLine(q: ProviderQuality) {
  const parts = [`${q.completed} ${q.completed === 1 ? 'trabajo' : 'trabajos'} en ${QUALITY_WINDOW_DAYS} días`];
  parts.push(q.reviews ? `${decimal(q.rating)} ★ (${q.reviews})` : 'Sin reseñas');
  if (q.acceptRate !== undefined) parts.push(`acepta el ${q.acceptRate} %`);
  if (q.cancellations) parts.push(`${q.cancellations} ${q.cancellations === 1 ? 'cancelación' : 'cancelaciones'}`);
  return parts.join(' · ');
}

/** A17 · Reportes y calidad: cómo va Arku semana a semana y qué profesionales necesitan atención. */
export default function Reportes() {
  const router = useRouter();
  const { admin } = useAdmin();
  const { data, error, refresh } = useLive(useCallback(() => admin.qualityReport(), [admin]));

  if (!data) {
    return (
      <Page title="Reportes y calidad">
        {error ? <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los reportes" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} /> : <LoadingSkeleton count={3} />}
      </Page>
    );
  }

  const [now, before] = data.weeks;
  const flagged = data.providers.filter((q) => q.alerts.length);
  const vs = (b?: number) => (b === undefined ? undefined : `Semana pasada: ${b}`);

  return (
    <Page title="Reportes y calidad" subtitle={`Cómo va Arku semana a semana y qué profesionales necesitan atención. Las alertas miran los últimos ${QUALITY_WINDOW_DAYS} días.`}>
      {now ? (
        <View style={styles.stats}>
          <Stat icon="calendar" label="Reservas esta semana" value={String(now.booked)} hint={vs(before?.booked)} />
          <Stat icon="check" label="Trabajos terminados" value={String(now.completed)} hint={vs(before?.completed)} />
          <Stat icon="star" tone={now.rating !== undefined && now.rating < 4 ? 'peligro' : 'marca'} label="Calificación de la semana" value={decimal(now.rating)} hint={now.reviews ? `${now.reviews} ${now.reviews === 1 ? 'reseña' : 'reseñas'}` : 'Sin reseñas todavía'} />
        </View>
      ) : null}

      <Card title="Profesionales con alertas">
        {flagged.length ? (
          flagged.map((q, i) => (
            <ListRow
              key={q.provider.id}
              last={i === flagged.length - 1}
              title={`${q.provider.firstName} ${q.provider.lastName}`}
              detail={q.alerts.map((a) => a.text).join(' · ')}
              right={<Chip label={q.alerts.length === 1 ? '1 alerta' : `${q.alerts.length} alertas`} tone="peligro" />}
              onPress={() => router.push(`/profesionales/${q.provider.id}`)}
            />
          ))
        ) : (
          <AppText tone="secondary">Ningún profesional tiene alertas.</AppText>
        )}
        <AppText variant="Caption/12" tone="secondary">
          Hay alerta con calificación menor a 4,0 (desde 3 reseñas) o 2 reseñas de 1 o 2 estrellas, 2 cancelaciones después de aceptar, 3 ofertas sin responder, 2 problemas reportados o 2 visitas de garantía.
        </AppText>
      </Card>

      <Card title="Por semana">
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>
            <View style={[styles.tr, styles.th]}>
              {COLUMNS.map((c) => (
                <AppText key={c.label} variant="Caption/12" tone="secondary" style={[styles.td, { width: c.width }]}>
                  {c.label}
                </AppText>
              ))}
            </View>
            {data.weeks.map((w, i) => (
              <View key={w.week} style={[styles.tr, i < data.weeks.length - 1 && styles.line]} accessible accessibilityLabel={COLUMNS.map((c) => `${c.label}: ${c.value(w)}`).join(', ')}>
                {COLUMNS.map((c, j) => (
                  <AppText key={c.label} variant={j === 0 ? 'Label/14' : 'Body/14'} tone="primary" style={[styles.td, { width: c.width }]}>
                    {c.value(w)}
                  </AppText>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
        <AppText variant="Caption/12" tone="secondary">
          «Cobrado» es lo que pagaron los clientes por los trabajos terminados (jardín y extras, sin propina). «Tardan en aceptar»: la mitad de las ofertas se aceptó en menos de ese tiempo.
        </AppText>
      </Card>

      <Card title="Todos los profesionales activos">
        {data.providers.map((q, i) => (
          <ListRow
            key={q.provider.id}
            last={i === data.providers.length - 1}
            title={`${q.provider.firstName} ${q.provider.lastName}`}
            detail={qualityLine(q)}
            right={<Chip label={q.alerts.length ? 'Con alertas' : 'Sin alertas'} tone={q.alerts.length ? 'peligro' : 'marca'} />}
            onPress={() => router.push(`/profesionales/${q.provider.id}`)}
          />
        ))}
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: space.sm },
  th: { borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  td: { paddingRight: space.md },
  line: { borderBottomWidth: 1, borderBottomColor: color['border/default'] },
});
