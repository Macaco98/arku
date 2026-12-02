import { EXTRA_WISH_OPTIONS, MAX_EXTRA_WISH_NOTE, type ExtraWish } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { ChoiceChip } from './ChoiceChip';
import { TextField } from './TextField';

interface Props {
  value: ExtraWish;
  onChange: (value: ExtraWish) => void;
}

/**
 * Componente ExtraWishPicker de Figma: «¿Algo más para esta visita?» al reservar.
 * No tiene precio: el profesional lo propone como extra al verlo y solo se hace si el cliente lo aprueba.
 */
export function ExtraWishPicker({ value, onChange }: Props) {
  const toggle = (item: string) =>
    onChange({ ...value, items: value.items.includes(item) ? value.items.filter((i) => i !== item) : [...value.items, item] });
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <AppText variant="Body/16 Strong" tone="primary" accessibilityRole="header">
          ¿Algo más para esta visita?
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          Opcional. Así el profesional llega preparado.
        </AppText>
      </View>
      <View style={styles.chips}>
        {EXTRA_WISH_OPTIONS.map((o) => (
          <ChoiceChip key={o} label={o} multiple selected={value.items.includes(o)} onPress={() => toggle(o)} />
        ))}
      </View>
      <TextField
        label="Cuéntale algo más (opcional)"
        placeholder="Ej.: el seto de la entrada está muy crecido"
        value={value.note ?? ''}
        onChangeText={(note) => onChange({ ...value, note })}
        multiline
        maxLength={MAX_EXTRA_WISH_NOTE}
      />
      <AppText variant="Caption/12" tone="secondary">
        No cambia tu precio garantizado. Si es un extra, el profesional te dice cuánto cuesta y solo se hace si lo apruebas.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  head: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
