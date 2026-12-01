import { formatUSD, MAX_EXTRA_PRICE_CENTS, MIN_EXTRA_PRICE_CENTS, parseUSD, splitExtraPrice, type ProviderJob } from '@arku/domain';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppText, FooterLayout, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { StyleSheet, View } from 'react-native';
import { color, radius, space } from '@arku/ui';
import { usePro, useProvider } from '../../services';

/** P19 · Proponer un extra: el cliente lo aprueba o lo rechaza; sin aprobación no se hace ni se cobra. */
export default function ProponerExtra() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [job, setJob] = useState<ProviderJob>();
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [errors, setErrors] = useState<{ description?: string; price?: string }>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    bookings.getJob(provider.id, id).then(setJob, () => undefined);
  }, [bookings, provider.id, id]);

  const typed = parseUSD(price);
  const split = typed && typed >= MIN_EXTRA_PRICE_CENTS && typed <= MAX_EXTRA_PRICE_CENTS ? splitExtraPrice(typed) : undefined;

  const send = async () => {
    const cents = parseUSD(price);
    const next = {
      description: description.trim().length < 3 ? 'Describe el extra en al menos 3 caracteres.' : undefined,
      price: !cents
        ? 'Escribe el precio en dólares, por ejemplo 10.'
        : cents < MIN_EXTRA_PRICE_CENTS
          ? 'El precio mínimo es $1.'
          : cents > MAX_EXTRA_PRICE_CENTS
            ? 'Revisa el precio: no puede pasar de $1.000.'
            : undefined,
    };
    setErrors(next);
    if (next.description || next.price || !cents) return;
    setBusy(true);
    setError(undefined);
    try {
      await bookings.proposeExtra(provider.id, id, { description, priceCents: cents, isDemoPrice: false });
      router.back();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  return (
    <FooterLayout footer={<PrimaryButton label="Enviar al cliente" loading={busy} onPress={send} />}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        Proponer un extra
      </AppText>
      <AppText variant="Body/14" tone="secondary">
        {job ? `${job.customerName} lo verá en su app.` : 'El cliente lo verá en su app.'} Solo lo haces y se cobra si lo aprueba; si no, el precio no cambia.
      </AppText>
      {error ? <StatusBanner tipo="Error" title="No se pudo enviar" message={error} /> : null}
      <TextField label="¿Qué trabajo extra?" value={description} onChangeText={setDescription} placeholder="Ej.: Podar el seto del frente" maxLength={120} error={errors.description} />
      <TextField label="Precio para el cliente, en dólares" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="Ej.: 10" error={errors.price} helper="Es lo que el cliente ve y paga por este extra." />
      {split ? (
        <View style={styles.split} accessible accessibilityLabel={`Recibes ${formatUSD(split.providerCents)}, el 90 %. Arku se queda con ${formatUSD(split.arkuCents)}, el 10 %.`}>
          <Line label="Recibes (90 %)" value={formatUSD(split.providerCents)} strong />
          <Line label="Arku (10 %)" value={formatUSD(split.arkuCents)} />
        </View>
      ) : null}
    </FooterLayout>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.line}>
      <AppText variant="Body/14" tone="secondary" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant={strong ? 'Body/16 Strong' : 'Body/14'} tone={strong ? 'primary' : 'secondary'}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  split: { gap: space.xs, padding: space.md, borderRadius: radius.md, backgroundColor: color['bg/brand-soft'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
