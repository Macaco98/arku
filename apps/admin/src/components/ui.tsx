import { formatUSD, WINDOW_INFO, type Booking } from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Chip, Icon, TextField, bookingStatus, serviceDay, type IconName, type StatusChip } from '@arku/app-ui';
import { ecuadorClock, type AdminBookingRow } from '@arku/domain';

/** Estado de la reserva con las palabras del equipo de Arku. */
export function adminStatus(b: Booking): StatusChip {
  if (b.status === 'reassignment_pending') return { label: 'Sin profesional', tone: 'peligro', icon: 'close' };
  if (b.status === 'awaiting_acceptance') return { label: 'Esperando al profesional', tone: 'acento', icon: 'clock' };
  if (b.status === 'cancelled') return { label: b.cancelledBy === 'arku' ? 'Cancelada por Arku' : 'Cancelada', tone: 'neutro', icon: 'close' };
  return bookingStatus(b);
}

/** «Mañana por la mañana», «Jueves 3 de diciembre por la tarde». `inline`: en minúscula, para la mitad de una frase. */
export function when(b: Pick<Booking, 'date' | 'window'>, inline = false) {
  const text = `${serviceDay(b.date, ecuadorClock(new Date()).date)} por la ${WINDOW_INFO[b.window].label.toLowerCase()}`;
  return inline ? text.replace(/^./, (c) => c.toLowerCase()) : text;
}

/** Página del panel: título, descripción, acción y contenido con ancho cómodo de leer. */
export function Page({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            {title}
          </AppText>
          {subtitle ? <AppText tone="secondary">{subtitle}</AppText> : null}
        </View>
        {action}
      </View>
      {children}
    </ScrollView>
  );
}

/** `half`: comparte la fila con otra tarjeta en pantallas anchas y baja a una columna en las angostas. */
export function Card({ title, children, action, half }: { title?: string; children: ReactNode; action?: ReactNode; half?: boolean }) {
  return (
    <View style={[styles.card, half && styles.cardHalf]}>
      {title || action ? (
        <View style={styles.cardHead}>
          {title ? (
            <AppText variant="Body/16 Strong" tone="primary" style={styles.flex} accessibilityRole="header">
              {title}
            </AppText>
          ) : null}
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Stat({ icon, label, value, tone = 'marca', onPress, hint }: { icon: IconName; label: string; value: string; tone?: 'marca' | 'peligro' | 'acento'; onPress?: () => void; hint?: string }) {
  const fg = tone === 'peligro' ? color['text/danger'] : tone === 'acento' ? color['text/accent'] : color['text/brand'];
  const bg = tone === 'peligro' ? color['bg/danger-soft'] : tone === 'acento' ? color['bg/accent-soft'] : color['bg/brand-soft'];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.stat, (pressed || hovered) && onPress ? styles.statHover : null]}
    >
      <View style={[styles.statIcon, { backgroundColor: bg }]}>
        <Icon name={icon} size={20} color={fg} />
      </View>
      <AppText variant="Display/32" tone="primary">
        {value}
      </AppText>
      <AppText variant="Label/14" tone="body">
        {label}
      </AppText>
      {hint ? (
        <AppText variant="Caption/12" tone="secondary">
          {hint}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** Fila de reserva: se toca para ver el detalle. */
export function BookingRow({ row, onPress, last }: { row: AdminBookingRow; onPress: () => void; last?: boolean }) {
  const b = row.booking;
  const s = adminStatus(b);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${s.label}. ${row.customerName}, ${b.snapshot.gardenName}, ${when(b)}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.row, !last && styles.rowLine, (pressed || hovered) && styles.rowHover]}
    >
      <View style={styles.rowMain}>
        <AppText variant="Body/16 Strong" tone="primary" numberOfLines={1}>
          {row.customerName} · {b.snapshot.gardenName}
        </AppText>
        <AppText variant="Caption/12" tone="secondary" numberOfLines={1}>
          {when(b)} · {row.zoneName} · Tamaño {b.snapshot.sizeBand} · {row.providerName ?? 'Sin profesional asignado'}
        </AppText>
      </View>
      <AppText variant="Label/14" tone="body" style={styles.amount}>
        {formatUSD(b.finalPriceCents ?? b.priceCents)}
      </AppText>
      <Chip label={s.label} tone={s.tone} icon={s.icon} />
      <Icon name="chevron-right" size={20} color={color['text/secondary']} />
    </Pressable>
  );
}

/** Fila genérica de lista con título, detalle y algo a la derecha. */
export function ListRow({ title, detail, right, onPress, last }: { title: string; detail?: string; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const content = (
    <>
      <View style={styles.rowMain}>
        <AppText variant="Body/16 Strong" tone="primary" numberOfLines={1}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="Caption/12" tone="secondary" numberOfLines={2}>
            {detail}
          </AppText>
        ) : null}
      </View>
      {/* Centrado: un Chip se alinea arriba por su cuenta. */}
      {right ? <View style={styles.rowRight}>{right}</View> : null}
      {onPress ? <Icon name="chevron-right" size={20} color={color['text/secondary']} /> : null}
    </>
  );
  // Sin acción es una fila simple: un Pressable desactivado marcaría como desactivados los botones que lleva dentro.
  if (!onPress) return <View style={[styles.row, !last && styles.rowLine]}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.row, !last && styles.rowLine, pressed || hovered ? styles.rowHover : null]}
    >
      {content}
    </Pressable>
  );
}

/** Contraseña con «Mostrar» / «Ocultar», como en otros paneles. */
export function PasswordField(props: Omit<ComponentProps<typeof TextField>, 'secureTextEntry' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      trailing={
        <Pressable onPress={() => setVisible((v) => !v)} accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} style={styles.reveal}>
          <AppText variant="Label/14" tone="brand">
            {visible ? 'Ocultar' : 'Mostrar'}
          </AppText>
        </Pressable>
      }
    />
  );
}

/** Dato con su etiqueta, para fichas de detalle. */
export function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <AppText variant="Caption/12" tone="secondary">
        {label}
      </AppText>
      <AppText variant="Body/16" tone="primary">
        {value}
      </AppText>
    </View>
  );
}

/** Filtros como pestañas: el equipo ve de un vistazo qué está mirando. */
export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, on && styles.tabOn]}>
            <AppText variant="Label/14" style={{ color: on ? color['text/on-brand'] : color['text/body'] }}>
              {o.label}
              {o.count !== undefined ? ` · ${o.count}` : ''}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export const money = formatUSD;

const styles = StyleSheet.create({
  rowRight: { justifyContent: 'center' },
  page: { padding: space.xl, gap: space.lg, width: '100%', maxWidth: 1120, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 220, gap: space.xs },
  cardHalf: { flexGrow: 1, flexBasis: 320 },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stat: { flexGrow: 1, flexBasis: 300, gap: space.xs, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'] },
  statHover: { borderColor: color['border/strong'] },
  statIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchMin + 16, paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.sm },
  rowLine: { borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  rowHover: { backgroundColor: color['bg/subtle'] },
  rowMain: { flex: 1, gap: 2, minWidth: 0 },
  amount: { minWidth: 64, textAlign: 'right' },
  field: { gap: 2 },
  reveal: { minHeight: touchMin, minWidth: touchMin, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tab: { minHeight: touchMin, paddingHorizontal: space.md, borderRadius: radius.full, justifyContent: 'center', borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  tabOn: { backgroundColor: color['action/primary'], borderColor: color['action/primary'] },
});
