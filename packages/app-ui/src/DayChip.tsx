import { color, radius, space } from '@arku/ui';
import { Pressable, StyleSheet } from 'react-native';
import { AppText } from './AppText';
import { dayChip, serviceDay } from './format';

interface Props {
  date: string;
  today: string;
  selected: boolean;
  /** Sin horarios ese día: se ve apagado y no se puede elegir. */
  disabled?: boolean;
  /** Texto extra para lectores de pantalla, p. ej. ", sin horarios". */
  note?: string;
  onPress: () => void;
}

/** Componente DayChip de Figma: un día para elegir (Hoy, Mañana, Mié 2 dic…). */
export function DayChip({ date, today, selected, disabled = false, note = '', onPress }: Props) {
  const chip = dayChip(date, today);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled }}
      accessibilityLabel={`${serviceDay(date, today)}${note}`}
      style={[
        styles.day,
        selected
          ? { backgroundColor: color['action/primary'], borderColor: color['action/primary'] }
          : { backgroundColor: color['bg/surface'], borderColor: color['border/default'] },
        disabled && styles.closed,
      ]}
    >
      <AppText variant="Label/14" tone={selected ? 'on-brand' : disabled ? 'secondary' : 'primary'}>
        {chip.top}
      </AppText>
      <AppText variant="Caption/12" tone={selected ? 'on-brand' : 'secondary'}>
        {chip.bottom}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  day: { width: 64, paddingVertical: space.md, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', gap: 2 },
  closed: { opacity: 0.5 },
});
