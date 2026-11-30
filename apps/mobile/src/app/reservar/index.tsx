import { ecuadorClock, WINDOW_INFO, type DayAvailability, type ServiceWindow } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import { PrimaryButton } from '../../components/PrimaryButton';
import { providerName } from '../../components/ProviderCard';
import { RadioMark } from '../../components/RadioMark';
import { StatusBanner } from '../../components/StatusBanner';
import { StepLayout } from '../../components/StepLayout';
import { useCustomer, useServices } from '../../services';
import { dayChip, serviceDay } from '../../services/format';
import { RESERVA_STEPS, useReserva } from '../../services/reserva';

/** C09 · ¿Cuándo vamos? Día y franja. «Hoy» es durante el día, no una hora exacta. */
export default function Fecha() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const { draft, update } = useReserva();
  const [days, setDays] = useState<DayAvailability[]>();
  const [rebookName, setRebookName] = useState<string>();
  const [error, setError] = useState(false);
  const today = ecuadorClock(new Date()).date;

  const load = useCallback(async () => {
    setError(false);
    try {
      const list = await bookings.availability(customer.id, draft.quoteId, draft.rebookProviderId);
      setDays(list);
      if (draft.rebookProviderId) {
        const profile = await bookings.getProvider(customer.id, draft.rebookProviderId);
        setRebookName(providerName(profile.provider));
      }
      // Preselecciona el primer día con algún horario libre.
      if (!draft.date) {
        const first = list.find((d) => d.windows.some((w) => w.available));
        const win = first?.windows.find((w) => w.available)?.window;
        if (first && win) update({ date: first.date, window: win });
      }
    } catch {
      setError(true);
    }
  }, [bookings, customer.id, draft.quoteId, draft.rebookProviderId]);

  useEffect(() => {
    load();
  }, [load]);

  const day = days?.find((d) => d.date === draft.date);
  const selectedFree = !!day?.windows.find((w) => w.window === draft.window && w.available);
  const noneAtAll = days && !days.some((d) => d.windows.some((w) => w.available));

  const pickDay = (d: DayAvailability) => {
    const keep = d.windows.find((w) => w.window === draft.window && w.available);
    update({ date: d.date, window: keep?.window ?? d.windows.find((w) => w.available)?.window });
  };

  return (
    <StepLayout
      step={1}
      total={RESERVA_STEPS}
      stepLabel="Fecha"
      title="¿Cuándo vamos?"
      subtitle="Elige el día y la franja. El profesional llega dentro de ese horario."
      footer={<PrimaryButton label="Continuar" disabled={!selectedFree} onPress={() => router.push('/reservar/profesional')} />}
    >
      {rebookName ? (
        <StatusBanner tipo="Info" title={`Vas a pedir de nuevo a ${rebookName}`} message="Te mostramos solo los horarios en que está libre." />
      ) : null}

      {error ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar los horarios" message="Inténtalo de nuevo en un momento." actionLabel="Reintentar" onAction={load} />
      ) : !days ? (
        <LoadingSkeleton count={2} />
      ) : noneAtAll ? (
        <EmptyState
          icon="calendar"
          title="No hay horarios libres esta semana"
          message={rebookName ? `${rebookName} no tiene horarios libres. Puedes dejar que Arku elija a otro profesional.` : 'Vuelve a intentarlo mañana o escríbenos desde Ayuda.'}
          actionLabel={rebookName ? 'Que Arku elija' : undefined}
          onAction={
            rebookName
              ? () => {
                  update({ rebookProviderId: undefined, providerId: undefined, mode: 'arku', date: undefined, window: undefined });
                  setRebookName(undefined);
                }
              : undefined
          }
        />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} accessibilityRole="radiogroup">
            {days.map((d) => {
              const chip = dayChip(d.date, today);
              const selected = d.date === draft.date;
              const open = d.windows.some((w) => w.available);
              return (
                <Pressable
                  key={d.date}
                  onPress={() => pickDay(d)}
                  disabled={!open}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected, disabled: !open }}
                  accessibilityLabel={`${serviceDay(d.date, today)}${open ? '' : ', sin horarios'}`}
                  style={[
                    styles.day,
                    selected
                      ? { backgroundColor: color['action/primary'], borderColor: color['action/primary'] }
                      : { backgroundColor: color['bg/surface'], borderColor: color['border/default'] },
                    !open && styles.dayClosed,
                  ]}
                >
                  <AppText variant="Label/14" tone={selected ? 'on-brand' : open ? 'primary' : 'secondary'}>
                    {chip.top}
                  </AppText>
                  <AppText variant="Caption/12" tone={selected ? 'on-brand' : 'secondary'}>
                    {chip.bottom}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          {day ? (
            <View style={styles.windows} accessibilityRole="radiogroup">
              <AppText variant="Label/14" tone="primary">
                {serviceDay(day.date, today)}
              </AppText>
              {(['manana', 'tarde'] as ServiceWindow[]).map((w) => {
                const slot = day.windows.find((x) => x.window === w);
                return (
                  <WindowOption
                    key={w}
                    window={w}
                    selected={draft.window === w && !!slot?.available}
                    status={!slot ? 'tarde' : slot.available ? 'libre' : 'lleno'}
                    onPress={() => update({ window: w })}
                  />
                );
              })}
            </View>
          ) : null}

          <View style={styles.note}>
            <Icon name="info" size={16} color={color['text/secondary']} />
            <AppText variant="Caption/12" tone="secondary" style={styles.flex}>
              Cancelar es gratis. No se hace ningún cobro en esta versión de prueba.
            </AppText>
          </View>
        </>
      )}
    </StepLayout>
  );
}

function WindowOption({ window, selected, status, onPress }: { window: ServiceWindow; selected: boolean; status: 'libre' | 'lleno' | 'tarde'; onPress: () => void }) {
  const info = WINDOW_INFO[window];
  const disabled = status !== 'libre';
  const hint = status === 'lleno' ? 'Sin profesionales libres' : status === 'tarde' ? 'Ya no alcanzamos a llegar hoy' : undefined;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled }}
      accessibilityLabel={`${info.label}, de ${info.hours}${hint ? `. ${hint}` : ''}`}
      style={[
        styles.window,
        selected
          ? { backgroundColor: color['bg/brand-soft'], borderColor: color['action/primary'], borderWidth: 2 }
          : { backgroundColor: color['bg/surface'], borderColor: color['border/default'], borderWidth: 1 },
        disabled && styles.dayClosed,
      ]}
    >
      <Icon name="clock" size={20} color={disabled ? color['text/muted'] : color['text/primary']} />
      <View style={styles.flex}>
        <AppText variant="Body/16 Strong" tone={disabled ? 'secondary' : 'primary'}>
          {info.label}
        </AppText>
        <AppText variant="Caption/12" tone="secondary">
          {hint ?? info.hours}
        </AppText>
      </View>
      {!disabled ? <RadioMark selected={selected} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  days: { gap: space.sm, paddingVertical: 2 },
  day: { width: 64, paddingVertical: space.md, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', gap: 2 },
  dayClosed: { opacity: 0.5 },
  windows: { gap: space.sm },
  window: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg },
  note: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
});
