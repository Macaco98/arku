import { parseUSD, type ProviderJob } from '@arku/domain';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppText, FooterLayout, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';

/** P17 · Proponer un extra: el cliente lo aprueba o lo rechaza; sin aprobación no se hace ni se cobra. */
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

  const send = async () => {
    const cents = parseUSD(price);
    const next = {
      description: description.trim().length < 3 ? 'Describe el extra en al menos 3 caracteres.' : undefined,
      price: !cents ? 'Escribe el precio en dólares, por ejemplo 10.' : undefined,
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
      <TextField label="Precio en dólares" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="Ej.: 10" error={errors.price} helper="Lo que paga el cliente. Tú recibes el 80 %." />
    </FooterLayout>
  );
}
