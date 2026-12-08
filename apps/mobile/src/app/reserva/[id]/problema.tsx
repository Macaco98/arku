import {
  DAMAGE_COVERAGE_PERCENT,
  guaranteeEndsAt,
  ISSUE_CATEGORIES,
  MAX_COMMENT_LENGTH,
  REDO_CATEGORIES,
  REDO_PREFERENCES,
  type Booking,
  type DayAvailability,
  type IssueCategory,
  type RedoPreference,
  type ServiceWindow,
} from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, dayMonth, FooterLayout, LoadingSkeleton, PrimaryButton, RadioMark, SlotPicker, StatusBanner, TextField } from '@arku/app-ui';
import { useCustomer, useServices } from '../../../services';

/**
 * C22 · Reportar un problema hasta 5 días después de la visita. Garantía «Bien hecho o lo volvemos
 * a hacer» (Bernardo, 2026-12-01): si no quedó bien o faltó algo, el cliente elige quién vuelve y cuándo.
 */
export default function Problema() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking>();
  const [days, setDays] = useState<DayAvailability[]>();
  const [category, setCategory] = useState<IssueCategory>();
  const [preference, setPreference] = useState<RedoPreference>();
  const [date, setDate] = useState<string>();
  const [window, setWindow] = useState<ServiceWindow>();
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    bookings.getBooking(customer.id, id).then(setBooking, () => undefined);
    bookings.redoAvailability(customer.id, id).then(setDays, () => setDays([]));
  }, [bookings, customer.id, id]);

  const redo = !!category && REDO_CATEGORIES.includes(category);
  const ready = !!category && detail.trim().length >= 10 && (!redo || (!!preference && !!date && !!window));
  const end = booking ? guaranteeEndsAt(booking) : undefined;

  const send = async () => {
    if (!category) return;
    setBusy(true);
    setError(undefined);
    try {
      await bookings.reportIssue(customer.id, id, { category, detail, redo: redo && preference && date && window ? { preference, date, window } : undefined });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  return (
    <FooterLayout footer={<PrimaryButton label={redo ? 'Pedir que lo arreglen' : 'Enviar a Arku'} onPress={send} loading={busy} disabled={!ready} />}>
      <View style={styles.head}>
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          ¿Qué pasó?
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          {end ? `Puedes reportar hasta el ${dayMonth(end.toISOString().slice(0, 10))}. ` : ''}El equipo de Arku revisa cada reporte y te responde por la app.
        </AppText>
      </View>
      <Options items={(Object.keys(ISSUE_CATEGORIES) as IssueCategory[]).map((k) => ({ key: k, label: ISSUE_CATEGORIES[k] }))} value={category} onChange={setCategory} />

      {category === 'damage' ? (
        <StatusBanner
          tipo="Info"
          title={`Arku cubre el ${DAMAGE_COVERAGE_PERCENT} %`}
          message="Si el profesional dañó o perdió algo durante la visita, Arku paga la reparación o reposición. Cuéntanos qué fue y te escribimos para coordinarlo."
        />
      ) : null}

      {redo ? (
        <>
          <StatusBanner tipo="Éxito" title="Bien hecho o lo volvemos a hacer" message="Lo arreglamos sin costo. Elige quién vuelve y qué día te sirve; Arku te avisa por la app cuando lo asigne." />
          <AppText variant="Title/20" tone="primary" accessibilityRole="header">
            ¿Quién vuelve?
          </AppText>
          <Options items={(Object.keys(REDO_PREFERENCES) as RedoPreference[]).map((k) => ({ key: k, label: REDO_PREFERENCES[k] }))} value={preference} onChange={setPreference} />
          <AppText variant="Title/20" tone="primary" accessibilityRole="header">
            ¿Qué día te sirve?
          </AppText>
          {!days ? (
            <LoadingSkeleton count={1} />
          ) : (
            <SlotPicker
              days={days}
              date={date}
              window={window}
              onChange={(d, w) => {
                setDate(d);
                setWindow(w);
              }}
            />
          )}
        </>
      ) : null}

      <TextField
        label="Cuéntanos qué pasó"
        value={detail}
        onChangeText={setDetail}
        placeholder={category === 'damage' ? 'Por ejemplo: se rompió la manguera del patio.' : 'Por ejemplo: quedaron hojas en el patio de atrás.'}
        multiline
        maxLength={MAX_COMMENT_LENGTH}
        helper="Al menos 10 caracteres."
      />
      {error ? <StatusBanner tipo="Error" title="No se pudo enviar" message={error} /> : null}
    </FooterLayout>
  );
}

function Options<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value?: K; onChange: (k: K) => void }) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {items.map(({ key, label }) => (
        <Pressable key={key} onPress={() => onChange(key)} accessibilityRole="radio" accessibilityState={{ checked: value === key }} style={[styles.option, value === key && styles.selected]}>
          <AppText variant="Body/16" tone="primary" style={styles.flex}>
            {label}
          </AppText>
          <RadioMark selected={value === key} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { gap: space.xs },
  list: { gap: space.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
  },
  selected: { borderColor: color['border/focus'], borderWidth: 2, backgroundColor: color['bg/success-soft'] },
});
