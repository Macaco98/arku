import { ecuadorClock, type ActivityEntry, type ActivityTargetKind } from '@arku/domain';
import { color, space, touchMin } from '@arku/ui';
import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Icon, LoadingSkeleton, serviceDay } from '@arku/app-ui';
import { useAdmin, useLive } from '../services';
import { Card } from './ui';

/** Hora de Ecuador «14:05». */
function clockTime(iso: string) {
  const local = new Date(new Date(iso).getTime() - 5 * 3_600_000);
  return `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
}

const HREF: Record<ActivityTargetKind, (id: string) => Href> = {
  booking: (id) => `/reservas/${id}`,
  provider: (id) => `/profesionales/${id}`,
  application: (id) => `/postulaciones/${id}`,
  team: () => '/equipo',
  payouts: () => '/pagos',
  settings: () => '/precios',
};

/**
 * Registros agrupados por día (hora de Ecuador). `linkTargets`: cada registro abre lo que cambió;
 * en el historial de una ficha no hace falta, porque ya estás en ella.
 */
export function ActivityList({ entries, linkTargets = true, empty }: { entries: ActivityEntry[]; linkTargets?: boolean; empty: string }) {
  const router = useRouter();
  if (!entries.length) return <AppText tone="secondary">{empty}</AppText>;
  const today = ecuadorClock(new Date()).date;
  const days: { date: string; items: ActivityEntry[] }[] = [];
  for (const e of entries) {
    const date = ecuadorClock(new Date(e.at)).date;
    const last = days[days.length - 1];
    if (last?.date === date) last.items.push(e);
    else days.push({ date, items: [e] });
  }
  return (
    <View style={styles.list}>
      {days.map((d) => (
        <View key={d.date} style={styles.day}>
          <AppText variant="Label/14" tone="secondary" accessibilityRole="header" style={styles.dayLabel}>
            {serviceDay(d.date, today).replace(/^./, (c) => c.toUpperCase())}
          </AppText>
          {d.items.map((e, i) => {
            const open = linkTargets && e.target ? () => router.push(HREF[e.target!.kind](e.target!.id)) : undefined;
            const body = (
              <>
                <AppText variant="Body/14" tone="secondary" style={styles.time}>
                  {clockTime(e.at)}
                </AppText>
                <View style={styles.main}>
                  <AppText variant="Body/14" tone="primary">
                    <AppText variant="Label/14" tone="primary">
                      {e.actorName}
                    </AppText>
                    {` · ${e.summary}`}
                  </AppText>
                  {e.detail ? (
                    <AppText variant="Caption/12" tone="secondary">
                      {e.detail}
                    </AppText>
                  ) : null}
                </View>
                {open ? (
                  <View style={styles.chevron}>
                    <Icon name="chevron-right" size={20} color={color['text/secondary']} />
                  </View>
                ) : null}
              </>
            );
            const style = styles.row;
            const item = open ? (
              <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={`${clockTime(e.at)}, ${e.actorName}: ${e.summary}`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [style, hovered && styles.hover]}>
                {body}
              </Pressable>
            ) : (
              <View style={style} accessible accessibilityLabel={`${clockTime(e.at)}, ${e.actorName}: ${e.summary}`}>
                {body}
              </View>
            );
            // La línea va fuera de la fila: así el fondo redondeado al pasar el mouse no la recorta.
            return (
              <View key={e.id} style={i < d.items.length - 1 && styles.line}>
                {item}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Historial de una reserva, un profesional o una postulación, para ponerlo al final de su ficha. */
export function ActivityCard({ kind, id }: { kind: ActivityTargetKind; id: string }) {
  const { admin } = useAdmin();
  const { data } = useLive(useCallback(() => admin.listActivity({ target: { kind, id }, limit: 30 }), [admin, kind, id]));
  return (
    <Card title="Historial">
      {data ? <ActivityList entries={data} linkTargets={false} empty="Todavía nadie del equipo ha hecho cambios aquí." /> : <LoadingSkeleton count={1} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.lg },
  day: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: touchMin, paddingVertical: space.md, paddingHorizontal: space.sm, borderRadius: space.sm },
  line: { borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  hover: { backgroundColor: color['bg/subtle'] },
  dayLabel: { paddingHorizontal: space.sm },
  // Misma variante que el título: la hora queda en la misma línea base.
  time: { width: 48, fontVariant: ['tabular-nums'] },
  chevron: { alignSelf: 'center' },
  main: { flex: 1, gap: 2 },
});
