import { addDays, ecuadorClock, SERVICE_WINDOWS, WINDOW_INFO, type ServiceWindow, type TimeBlock } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, DayChip, Icon, LoadingSkeleton, PrimaryButton, SecondaryButton, serviceDay, StatusBanner } from '@arku/app-ui';
import { usePro, useProvider } from '../services';

/** Lunes primero, como se lee una semana de trabajo. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
/** Días que se ofrecen para bloquear desde la app. */
const BLOCK_DAYS = 14;
type BlockChoice = 'dia' | ServiceWindow;

function blockLabel(b: TimeBlock, today: string) {
  const day = serviceDay(b.date, today);
  const name = day.charAt(0).toUpperCase() + day.slice(1);
  return b.window ? `${name} · ${WINDOW_INFO[b.window].label.toLowerCase()}` : `${name} · todo el día`;
}

/** P10 · Días y horarios: semana de trabajo y bloqueos puntuales («ese día no puedo»). */
export default function Disponibilidad() {
  const provider = useProvider();
  const { bookings } = usePro();
  const today = ecuadorClock(new Date()).date;
  const [workDays, setWorkDays] = useState<number[]>(provider.workDays);
  const [windows, setWindows] = useState<ServiceWindow[]>(provider.windows);
  const [blocks, setBlocks] = useState<TimeBlock[]>();
  const [day, setDay] = useState<string>();
  const [choice, setChoice] = useState<BlockChoice>('dia');
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<string>();

  const load = useCallback(async () => {
    const me = await bookings.getMe(provider.id);
    setWorkDays(me.provider.workDays);
    setWindows(me.provider.windows);
    setBlocks(await bookings.listBlocks(provider.id));
  }, [bookings, provider.id]);
  useEffect(() => {
    load().catch(() => setError('No pudimos cargar tu horario.'));
  }, [load]);

  const run = async (kind: string, action: () => Promise<unknown>, done: string) => {
    setBusy(kind);
    setError(undefined);
    setSaved(undefined);
    try {
      await action();
      await load();
      setSaved(done);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
    } finally {
      setBusy(undefined);
    }
  };

  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  if (!blocks) {
    return (
      <View style={styles.content}>
        <LoadingSkeleton count={3} />
      </View>
    );
  }

  const days = Array.from({ length: BLOCK_DAYS }, (_, i) => addDays(today, i));

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {error ? <StatusBanner tipo="Error" title="No se pudo guardar" message={error} /> : null}
      {saved ? <StatusBanner tipo="Info" title="Listo" message={saved} /> : null}

      <View style={styles.section}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          Tu semana
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          Arku solo te ofrece trabajos en estos días y franjas.
        </AppText>
        <View style={styles.chips}>
          {WEEK.map((d) => (
            <ChoiceChip key={d} label={DAY_NAMES[d]!} selected={workDays.includes(d)} onPress={() => setWorkDays(toggle(workDays, d))} />
          ))}
        </View>
        <View style={styles.chips}>
          {SERVICE_WINDOWS.map((w) => (
            <ChoiceChip key={w} label={`${WINDOW_INFO[w].label}, ${WINDOW_INFO[w].hours}`} selected={windows.includes(w)} onPress={() => setWindows(toggle(windows, w))} />
          ))}
        </View>
        <PrimaryButton
          label={busy === 'semana' ? 'Guardando…' : 'Guardar mi semana'}
          loading={busy === 'semana'}
          disabled={!!busy}
          onPress={() => run('semana', () => bookings.updateSchedule(provider.id, { workDays, windows }), 'Guardamos tu semana de trabajo.')}
        />
      </View>

      <View style={styles.section}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          ¿Un día no puedes?
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          Bloquea un día o una franja y no te llegarán ofertas ahí. Si ya tienes un trabajo, cancélalo primero.
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} accessibilityRole="radiogroup">
          {days.map((d) => (
            <DayChip key={d} date={d} today={today} selected={d === day} onPress={() => setDay(d)} />
          ))}
        </ScrollView>
        {day ? (
          <>
            <View style={styles.chips}>
              <ChoiceChip label="Todo el día" selected={choice === 'dia'} onPress={() => setChoice('dia')} />
              {SERVICE_WINDOWS.map((w) => (
                <ChoiceChip key={w} label={`Solo ${WINDOW_INFO[w].label.toLowerCase()}`} selected={choice === w} onPress={() => setChoice(w)} />
              ))}
            </View>
            <SecondaryButton
              label={busy === 'bloquear' ? 'Bloqueando…' : `Bloquear ${serviceDay(day, today).toLowerCase()}`}
              disabled={!!busy}
              onPress={() => run('bloquear', () => bookings.blockTime(provider.id, choice === 'dia' ? { date: day } : { date: day, window: choice }), 'Bloqueamos ese horario.')}
            />
          </>
        ) : null}
      </View>

      <View style={styles.section}>
        <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
          Bloqueados
        </AppText>
        {blocks.length === 0 ? (
          <AppText variant="Body/14" tone="secondary">
            No tienes días bloqueados.
          </AppText>
        ) : (
          blocks.map((b) => (
            <View key={`${b.date}${b.window ?? ''}`} style={styles.block}>
              <Icon name="calendar" size={20} color={color['text/secondary']} />
              <AppText variant="Body/16" tone="primary" style={styles.flex}>
                {blockLabel(b, today)}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quitar bloqueo: ${blockLabel(b, today)}`}
                hitSlop={8}
                disabled={!!busy}
                onPress={() => run('quitar', () => bookings.unblockTime(provider.id, b), 'Quitamos el bloqueo.')}
              >
                <AppText variant="Label/14" tone="brand">
                  Quitar
                </AppText>
              </Pressable>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xl },
  section: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  days: { gap: space.sm, paddingVertical: space.xs },
  block: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  flex: { flex: 1 },
});
