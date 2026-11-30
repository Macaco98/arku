import { ecuadorClock, WINDOW_INFO, type DayAvailability, type ServiceWindow } from '@arku/domain';
import { space } from '@arku/ui';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { ChoiceChip } from './ChoiceChip';
import { DayChip } from './DayChip';
import { serviceDay } from './format';

interface Props {
  days: DayAvailability[];
  date?: string;
  window?: ServiceWindow;
  onChange: (date: string, window: ServiceWindow | undefined) => void;
}

/** Componente SlotPicker: día y franja libres, para proponer otro horario. */
export function SlotPicker({ days, date, window, onChange }: Props) {
  const today = ecuadorClock(new Date()).date;
  const day = days.find((d) => d.date === date);
  const free = (d: DayAvailability) => d.windows.filter((w) => w.available).map((w) => w.window);
  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} accessibilityRole="radiogroup">
        {days.map((d) => {
          const open = free(d);
          return (
            <DayChip
              key={d.date}
              date={d.date}
              today={today}
              selected={d.date === date}
              disabled={!open.length}
              note={open.length ? '' : ', sin horarios'}
              onPress={() => onChange(d.date, window && open.includes(window) ? window : open[0])}
            />
          );
        })}
      </ScrollView>
      {day ? (
        <View style={styles.windows}>
          <AppText variant="Label/14" tone="primary">
            {serviceDay(day.date, today)}
          </AppText>
          <View style={styles.row} accessibilityRole="radiogroup">
            {free(day).map((w) => (
              <ChoiceChip key={w} label={`${WINDOW_INFO[w].label}, ${WINDOW_INFO[w].hours}`} selected={window === w} onPress={() => onChange(day.date, w)} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  days: { gap: space.sm },
  windows: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
