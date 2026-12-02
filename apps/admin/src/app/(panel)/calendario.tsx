import { addDays, calendarDays, ecuadorClock, SERVICE_WINDOWS, shortDayLabel, WINDOW_INFO, type Booking, type ProviderSlot, type ServiceWindow, type ZoneSlot } from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, EmptyState, LoadingSkeleton, SecondaryButton } from '@arku/app-ui';
import { Card, Page, Tabs } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

type Vista = 'profesional' | 'zona';

const NAME_W = 156;
const DAY_W = 108;

/** A18 · Calendario: la semana de cada profesional y de cada zona. Las reservas abren su detalle. */
export default function Calendario() {
  const router = useRouter();
  const { admin } = useAdmin();
  const today = ecuadorClock(new Date()).date;
  const [start, setStart] = useState(today);
  const [vista, setVista] = useState<Vista>('profesional');
  const { data, error, refresh } = useLive(
    useCallback(async () => {
      const [cal, rows] = await Promise.all([admin.calendar(start), admin.listBookings()]);
      return { cal, names: new Map(rows.map((r) => [r.booking.id, r.customerName])) };
    }, [admin, start]),
  );
  const days = calendarDays(start);
  const open = (b: Booking) => router.push(`/reservas/${b.id}`);
  const nameOf = (b: Booking) => data?.names.get(b.id)?.split(' ')[0] ?? 'Cliente';

  return (
    <Page title="Calendario" subtitle="La semana de cada profesional y de cada zona. Toca una reserva para abrirla.">
      <View style={styles.controls}>
        <Tabs<Vista>
          value={vista}
          onChange={setVista}
          options={[
            { value: 'profesional', label: 'Por profesional' },
            { value: 'zona', label: 'Por zona' },
          ]}
        />
        <View style={styles.week}>
          <SecondaryButton tipo="Texto" label="Semana anterior" onPress={() => setStart(addDays(start, -7))} />
          {start !== today ? <SecondaryButton tipo="Texto" label="Hoy" onPress={() => setStart(today)} /> : null}
          <SecondaryButton tipo="Texto" label="Semana siguiente" onPress={() => setStart(addDays(start, 7))} />
        </View>
      </View>

      {error && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el calendario" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={4} />
      ) : (
        <Card>
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View accessibilityRole="grid">
              <View style={[styles.row, styles.headRow]}>
                <View style={styles.nameCell}>
                  <AppText variant="Caption/12" tone="secondary">
                    {vista === 'profesional' ? 'Profesional' : 'Zona'}
                  </AppText>
                </View>
                <View style={styles.winCol} />
                {days.map((d) => (
                  <View key={d} style={styles.dayHead}>
                    <AppText variant="Label/14" tone={d === today ? 'brand' : 'primary'}>
                      {d === today ? `Hoy · ${shortDayLabel(d)}` : shortDayLabel(d)}
                    </AppText>
                  </View>
                ))}
              </View>
              {vista === 'profesional'
                ? data.cal.providers.map((r, i) => (
                    <View key={r.provider.id} style={[styles.row, i < data.cal.providers.length - 1 && styles.line]}>
                      <Pressable style={styles.nameCell} onPress={() => router.push(`/profesionales/${r.provider.id}`)} accessibilityRole="link">
                        <AppText variant="Label/14" tone="primary">
                          {r.provider.firstName} {r.provider.lastName}
                        </AppText>
                        <AppText variant="Caption/12" tone="secondary">
                          {r.jobs} {r.jobs === 1 ? 'trabajo' : 'trabajos'} · {r.free} {r.free === 1 ? 'franja libre' : 'franjas libres'}
                        </AppText>
                      </Pressable>
                      <Windows days={days} render={(d, w) => <ProviderCell slot={r.slots.find((s) => s.date === d && s.window === w)!} name={nameOf} onOpen={open} />} />
                    </View>
                  ))
                : data.cal.zones.map((z, i) => (
                    <View key={z.zone.id} style={[styles.row, i < data.cal.zones.length - 1 && styles.line]}>
                      <View style={styles.nameCell}>
                        <AppText variant="Label/14" tone="primary">
                          {z.zone.name}
                        </AppText>
                        <AppText variant="Caption/12" tone="secondary">
                          {z.bookings} {z.bookings === 1 ? 'reserva' : 'reservas'} en la semana
                        </AppText>
                      </View>
                      <Windows days={days} render={(d, w) => <ZoneCell slot={z.slots.find((s) => s.date === d && s.window === w)!} name={nameOf} onOpen={open} />} />
                    </View>
                  ))}
            </View>
          </ScrollView>
          <View style={styles.legend}>
            {vista === 'profesional' ? (
              <>
                <Legend style={styles.reserva} label="Reserva" />
                <Legend style={styles.libre} label="Libre" />
                <Legend style={styles.bloqueado} label="Bloqueado en Arku Pro" />
                <Legend style={styles.noTrabaja} label="No trabaja" />
              </>
            ) : (
              <AppText variant="Caption/12" tone="secondary">
                Cada franja muestra sus reservas y cuántos profesionales de la zona quedan libres. En rojo, las reservas sin profesional.
              </AppText>
            )}
          </View>
        </Card>
      )}
    </Page>
  );
}

const SLOT_LABEL = { libre: 'Libre', bloqueado: 'Bloqueado', no_trabaja: 'No trabaja' } as const;

function ProviderCell({ slot, name, onOpen }: { slot: ProviderSlot; name: (b: Booking) => string; onOpen: (b: Booking) => void }) {
  const w = WINDOW_INFO[slot.window].label;
  if (slot.state === 'reserva') {
    return (
      <>
        {slot.bookings.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => onOpen(b)}
            accessibilityRole="link"
            accessibilityLabel={`${w}: ${b.snapshot.gardenName} de ${name(b)}${b.status === 'awaiting_acceptance' ? ', esperando que acepte' : ''}`}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.slot, b.status === 'awaiting_acceptance' ? styles.esperando : styles.reserva, hovered && styles.slotHover]}
          >
            <AppText variant="Label/14" tone="primary" numberOfLines={1}>
              {name(b)}
            </AppText>
            {b.status === 'awaiting_acceptance' || b.status === 'completed' ? (
              <AppText variant="Caption/12" tone="secondary">
                {b.status === 'completed' ? 'Terminada' : 'Por aceptar'}
              </AppText>
            ) : null}
          </Pressable>
        ))}
      </>
    );
  }
  return (
    <View style={[styles.slot, styles[slot.state === 'no_trabaja' ? 'noTrabaja' : slot.state]]} accessibilityLabel={`${w}: ${SLOT_LABEL[slot.state]}`}>
      <AppText variant="Caption/12" tone={slot.state === 'libre' ? 'brand' : 'secondary'}>
        {slot.state === 'no_trabaja' ? '—' : SLOT_LABEL[slot.state]}
      </AppText>
    </View>
  );
}

function ZoneCell({ slot, name, onOpen }: { slot: ZoneSlot; name: (b: Booking) => string; onOpen: (b: Booking) => void }) {
  const w = WINDOW_INFO[slot.window].label;
  const n = slot.bookings.length;
  return (
    <View style={[styles.slot, slot.unassigned ? styles.peligro : n ? styles.reserva : slot.freeProviders ? styles.libre : styles.noTrabaja]} accessibilityLabel={`${w}: ${n} ${n === 1 ? 'reserva' : 'reservas'}, ${slot.freeProviders} ${slot.freeProviders === 1 ? 'profesional libre' : 'profesionales libres'}`}>
      {slot.bookings.map((b) => (
        <Pressable key={b.id} onPress={() => onOpen(b)} accessibilityRole="link" style={styles.zoneLink}>
          <AppText variant="Label/14" tone={b.status === 'reassignment_pending' ? 'danger' : 'primary'} numberOfLines={1}>
            {name(b)}
            {b.status === 'reassignment_pending' ? ' · sin profesional' : ''}
          </AppText>
        </Pressable>
      ))}
      <AppText variant="Caption/12" tone={slot.freeProviders ? 'brand' : 'secondary'}>
        {slot.freeProviders ? `${slot.freeProviders} ${slot.freeProviders === 1 ? 'libre' : 'libres'}` : 'Nadie libre'}
      </AppText>
    </View>
  );
}

/** Una fila por franja (Mañana, Tarde): las celdas de una misma franja quedan a la misma altura. */
function Windows({ days, render }: { days: string[]; render: (date: string, window: ServiceWindow) => ReactNode }) {
  return (
    <View style={styles.windows}>
      {SERVICE_WINDOWS.map((w) => (
        <View key={w} style={styles.subRow}>
          <View style={styles.winCol}>
            <AppText variant="Caption/12" tone="secondary">
              {WINDOW_INFO[w].label}
            </AppText>
          </View>
          {days.map((d) => (
            <View key={d} style={styles.dayCell}>
              {render(d, w)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Legend({ style, label }: { style: object; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, style]} />
      <AppText variant="Caption/12" tone="secondary">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  week: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  row: { flexDirection: 'row', gap: space.sm, paddingVertical: space.sm },
  headRow: { borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  line: { borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  nameCell: { width: NAME_W, gap: 2, justifyContent: 'center', minHeight: touchMin },
  windows: { gap: space.xs },
  subRow: { flexDirection: 'row', gap: space.sm },
  winCol: { width: 56, justifyContent: 'center' },
  dayHead: { width: DAY_W, justifyContent: 'center' },
  dayCell: { width: DAY_W, gap: space.xs, justifyContent: 'center' },
  slot: { flexGrow: 1, minHeight: touchMin, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.sm, borderWidth: 1, justifyContent: 'center', gap: 2 },
  slotHover: { borderColor: color['border/strong'] },
  reserva: { backgroundColor: color['bg/brand-soft'], borderColor: color['bg/brand-soft'] },
  esperando: { backgroundColor: color['bg/accent-soft'], borderColor: color['bg/accent-soft'] },
  peligro: { backgroundColor: color['bg/danger-soft'], borderColor: color['bg/danger-soft'] },
  libre: { backgroundColor: color['bg/surface'], borderColor: color['border/default'], borderStyle: 'dashed' },
  bloqueado: { backgroundColor: color['bg/subtle'], borderColor: color['bg/subtle'] },
  noTrabaja: { backgroundColor: color['bg/canvas'], borderColor: color['bg/canvas'] },
  zoneLink: { minHeight: 32, justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 16, height: 16, borderRadius: radius.sm, borderWidth: 1 },
});
