import { color, radius, space, text } from '@arku/ui';
import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from './AppText';

interface Props {
  value: string;
  onChange: (digits: string) => void;
  length: number;
  error?: boolean;
  /** Mientras se verifica, no se marca la casilla activa. */
  busy?: boolean;
  autoFocus?: boolean;
}

/** Casillas de un código numérico (SMS). Un solo TextInput invisible recibe lo que se escribe. */
export function CodeInput({ value, onChange, length, error = false, busy = false, autoFocus = true }: Props) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <Pressable onPress={() => input.current?.focus()} style={styles.boxes} accessible={false}>
      {Array.from({ length }, (_, i) => {
        const active = i === Math.min(value.length, length - 1) && !busy;
        return (
          <View
            key={i}
            style={[styles.box, active && { borderColor: color['border/focus'], borderWidth: 2 }, error ? { borderColor: color['border/danger'] } : null]}
          >
            <AppText variant="Title/20" tone="primary">
              {value[i] ?? ''}
            </AppText>
          </View>
        );
      })}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={length}
        autoFocus={autoFocus}
        accessibilityLabel={`Código de ${length} dígitos`}
        style={styles.hiddenInput}
        caretHidden
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: space.sm, justifyContent: 'space-between' },
  box: {
    flex: 1,
    aspectRatio: 0.85,
    maxWidth: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: { ...StyleSheet.absoluteFill, opacity: 0, color: 'transparent', fontFamily: text['Body/16'].fontFamily },
});
