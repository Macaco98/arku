import { color, elevation, radius, space, touchMin } from '@arku/ui';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props<T extends string> {
  label: string;
  value?: T;
  options: readonly T[] | { value: T; label: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  helper?: string;
}

/**
 * Componente Dropdown de Figma: Default · Abierto · Filled · Error. Lista desplegable para elegir una
 * opción de una lista larga (por ejemplo, el banco). La lista se abre debajo del campo y empuja el
 * contenido hacia abajo, así nunca queda tapada por otra tarjeta.
 */
export function Dropdown<T extends string>({ label, value, options, onChange, placeholder = 'Elige una opción', error, helper }: Props<T>) {
  const [open, setOpen] = useState(false);
  const items = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const selected = items.find((o) => o.value === value);
  const message = error ?? helper;
  const pick = (v: T) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <AppText variant="Label/14" tone="primary">
        {label}
      </AppText>
      <View>
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
          accessibilityHint={message}
          accessibilityState={{ expanded: open }}
          style={[styles.field, { borderColor: error ? color['border/danger'] : open ? color['border/focus'] : color['border/default'], borderWidth: open || error ? 2 : 1 }]}
        >
          <AppText variant="Body/16" tone="body" numberOfLines={1} style={[styles.flex, !selected && styles.placeholder]}>
            {selected?.label ?? placeholder}
          </AppText>
          <View style={open && styles.flip}>
            <Icon name="chevron-down" size={20} color={color['text/secondary']} />
          </View>
        </Pressable>
        {open ? (
          <View style={styles.panel} accessibilityRole="menu">
            <ScrollView style={styles.scroll} nestedScrollEnabled>
              {items.map((o) => {
                const on = o.value === value;
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => pick(o.value)}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected: on }}
                    style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.option, (on || hovered) && styles.optionOn]}
                  >
                    <AppText variant="Body/16" tone="body" style={styles.flex}>
                      {o.label}
                    </AppText>
                    {on ? <Icon name="check" size={18} color={color['text/brand']} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </View>
      {message ? (
        <AppText variant="Caption/12" tone={error ? 'danger' : 'secondary'} accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs + 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: Math.max(touchMin, 52),
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    backgroundColor: color['bg/surface'],
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', cursor: 'pointer' } as object) : null),
  },
  flex: { flex: 1 },
  placeholder: { color: color['text/muted'] },
  flip: { transform: [{ rotate: '180deg' }] },
  panel: {
    marginTop: space.xs,
    padding: space.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
    boxShadow: elevation[3],
  },
  scroll: { maxHeight: 320 },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touchMin, paddingHorizontal: space.md, borderRadius: radius.sm },
  optionOn: { backgroundColor: color['bg/subtle'] },
});
