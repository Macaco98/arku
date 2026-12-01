import { CARD_BRAND_NAMES, CardDeclinedError, cardBrand, cardFieldErrors, cvvLength, formatCardNumber, formatExpiry, type CardField, type CardInput, type PaymentCard } from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Icon, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { useCustomer, useServices } from '../services';

const EMPTY: CardInput = { number: '', expiry: '', cvv: '', holderName: '' };

/**
 * C50 · Agregar tarjeta de crédito o débito. Valida en el teléfono, la envía al procesador de pagos
 * y Arku guarda solo la marca, los últimos 4 dígitos y el vencimiento. No se hace ningún cobro.
 */
export function AddCardForm({ submitLabel, onAdded, askDefault }: { submitLabel: string; onAdded: (card: PaymentCard) => void; askDefault: boolean }) {
  const customer = useCustomer();
  const { payments, backend } = useServices();
  const [input, setInput] = useState(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<CardField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [makeDefault, setMakeDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; message: string }>();

  const errors = cardFieldErrors(input, new Date());
  const show = (f: CardField) => (submitted || touched[f] ? errors[f] : undefined);
  const brand = cardBrand(input.number);
  const set = (f: CardField, v: string) => {
    setInput((i) => ({ ...i, [f]: v }));
    setError(undefined);
  };

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setError(undefined);
    try {
      onAdded(await payments.addCard(customer.id, input, { makeDefault }));
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message : 'No pudimos guardar la tarjeta. Inténtalo de nuevo.';
      setError({ title: e instanceof CardDeclinedError && e.reason === 'processor_unavailable' ? 'Sin conexión con el procesador' : e instanceof CardDeclinedError ? 'Tarjeta rechazada' : 'No se pudo guardar', message });
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      {error ? <StatusBanner tipo="Error" title={error.title} message={error.message} /> : null}
      <TextField
        label="Número de tarjeta"
        placeholder="0000 0000 0000 0000"
        keyboardType="number-pad"
        autoComplete="cc-number"
        textContentType="creditCardNumber"
        value={input.number}
        onChangeText={(v) => set('number', formatCardNumber(v))}
        onBlur={() => setTouched((t) => ({ ...t, number: true }))}
        maxLength={23}
        error={show('number')}
        helper={brand && !errors.number ? CARD_BRAND_NAMES[brand] : 'Crédito o débito: Visa, Mastercard, American Express o Diners Club.'}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            label="Vence"
            placeholder="MM/AA"
            keyboardType="number-pad"
            autoComplete="cc-exp"
            value={input.expiry}
            onChangeText={(v) => set('expiry', formatExpiry(v))}
            onBlur={() => setTouched((t) => ({ ...t, expiry: true }))}
            maxLength={5}
            error={show('expiry')}
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label="Código de seguridad"
            placeholder={brand === 'amex' ? '4 dígitos' : '3 dígitos'}
            keyboardType="number-pad"
            autoComplete="cc-csc"
            secureTextEntry
            value={input.cvv}
            onChangeText={(v) => set('cvv', v.replace(/\D/g, '').slice(0, cvvLength(brand)))}
            onBlur={() => setTouched((t) => ({ ...t, cvv: true }))}
            error={show('cvv')}
          />
        </View>
      </View>
      <TextField
        label="Nombre en la tarjeta"
        placeholder="Como aparece en la tarjeta"
        autoComplete="cc-name"
        autoCapitalize="characters"
        value={input.holderName}
        onChangeText={(v) => set('holderName', v)}
        onBlur={() => setTouched((t) => ({ ...t, holderName: true }))}
        onSubmitEditing={submit}
        maxLength={40}
        error={show('holderName')}
      />
      {askDefault ? (
        <Pressable onPress={() => setMakeDefault((d) => !d)} accessibilityRole="checkbox" accessibilityState={{ checked: makeDefault }} style={styles.check}>
          <View style={[styles.box, makeDefault && styles.boxOn]}>{makeDefault ? <Icon name="check" size={16} color={color['text/on-brand']} /> : null}</View>
          <AppText variant="Body/14" tone="body" style={styles.flex}>
            Usar como tarjeta principal
          </AppText>
        </Pressable>
      ) : null}

      <View style={styles.secure}>
        <Icon name="shield" size={16} color={color['text/brand']} />
        <AppText variant="Caption/12" tone="secondary" style={styles.flex}>
          Tus datos van cifrados al procesador de pagos. Arku solo guarda la marca y los últimos 4 dígitos, nunca el número completo ni el código de seguridad. En esta versión de prueba no se hace ningún cobro.
        </AppText>
      </View>
      {backend === 'demo' ? (
        <AppText variant="Caption/12" tone="secondary">
          Prueba: 4242 4242 4242 4242 se acepta. 4000 0000 0000 0002 la rechaza el banco, 4000 0000 0000 9995 no tiene fondos y 4000 0000 0000 0119 simula que no hay conexión.
        </AppText>
      ) : null}

      <PrimaryButton label={busy ? 'Verificando tarjeta…' : submitLabel} loading={busy} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touchMin },
  box: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 2, borderColor: color['border/strong'], alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: color['action/primary'], borderColor: color['action/primary'] },
  secure: { flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: color['bg/brand-soft'] },
});
