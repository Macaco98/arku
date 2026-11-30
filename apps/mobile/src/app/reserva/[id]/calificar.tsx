import { formatUSD, MAX_COMMENT_LENGTH, TIP_OPTIONS_CENTS, type Booking, type ProviderProfile } from '@arku/domain';
import { space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/AppText';
import { ChoiceChip } from '../../../components/ChoiceChip';
import { FooterLayout } from '../../../components/FooterLayout';
import { LoadingSkeleton } from '../../../components/LoadingSkeleton';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ProviderAvatar } from '../../../components/ProviderAvatar';
import { providerName } from '../../../components/ProviderCard';
import { SecondaryButton } from '../../../components/SecondaryButton';
import { StarInput } from '../../../components/StarInput';
import { StatusBanner } from '../../../components/StatusBanner';
import { TextField } from '../../../components/TextField';
import { useCustomer, useServices } from '../../../services';

/** C23 · Calificar al profesional, con comentario y propina opcionales. */
export default function Calificar() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking>();
  const [pro, setPro] = useState<ProviderProfile>();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [tip, setTip] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    bookings
      .getBooking(customer.id, id)
      .then(async (b) => {
        setBooking(b);
        if (b.providerId) setPro(await bookings.getProvider(customer.id, b.providerId));
      })
      .catch(() => setError('No pudimos cargar la reserva.'));
  }, [bookings, customer.id, id]);

  const name = pro?.provider.firstName ?? 'el profesional';

  const send = async () => {
    if (!booking || !rating) return;
    setBusy(true);
    setError(undefined);
    try {
      await bookings.rate(customer.id, booking.id, { rating, comment, tipCents: tip });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  const later = async () => {
    if (booking) await bookings.dismissRating(customer.id, booking.id).catch(() => undefined);
    router.back();
  };

  if (!booking || !pro) {
    return <FooterLayout>{error ? <StatusBanner tipo="Error" title="Algo salió mal" message={error} /> : <LoadingSkeleton count={2} />}</FooterLayout>;
  }

  return (
    <FooterLayout
      footer={
        <>
          <PrimaryButton label={tip ? `Enviar y dejar ${formatUSD(tip)}` : 'Enviar calificación'} onPress={send} loading={busy} disabled={!rating} />
          <SecondaryButton tipo="Texto" label="Ahora no" onPress={later} disabled={busy} />
        </>
      }
    >
      <View style={styles.head}>
        <ProviderAvatar provider={pro.provider} size={72} />
        <AppText variant="Heading/24" tone="primary" style={styles.center} accessibilityRole="header">
          ¿Cómo te fue con {name}?
        </AppText>
        <AppText variant="Body/14" tone="secondary" style={styles.center}>
          Tu opinión ayuda a otros clientes a elegir. Se publica como «{customer.firstName} {customer.lastName.charAt(0)}.».
        </AppText>
      </View>

      <StarInput value={rating} onChange={setRating} />

      <TextField
        label="Cuéntanos más (opcional)"
        value={comment}
        onChangeText={setComment}
        placeholder={`¿Qué hizo bien ${name}? ¿Qué podría mejorar?`}
        multiline
        maxLength={MAX_COMMENT_LENGTH}
        helper={`${comment.length}/${MAX_COMMENT_LENGTH}`}
      />

      <View style={styles.tip}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          ¿Quieres dejar propina?
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          Es opcional y el 100 % es para {name}.
        </AppText>
        <View style={styles.chips} accessibilityRole="radiogroup">
          <ChoiceChip label="Sin propina" selected={tip === 0} onPress={() => setTip(0)} />
          {TIP_OPTIONS_CENTS.map((c) => (
            <ChoiceChip key={c} label={formatUSD(c)} selected={tip === c} onPress={() => setTip(c)} />
          ))}
        </View>
        {tip ? (
          <AppText variant="Caption/12" tone="secondary">
            No se hará ningún cobro en esta versión de prueba.
          </AppText>
        ) : null}
      </View>

      {rating && rating <= 2 ? (
        <StatusBanner
          tipo="Advertencia"
          title="Sentimos que no haya ido bien"
          message="Si algo salió mal, también puedes reportar un problema y el equipo de Arku lo revisa."
        />
      ) : null}

      {error ? <StatusBanner tipo="Error" title="No se pudo enviar" message={error} /> : null}
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space.sm },
  center: { textAlign: 'center' },
  tip: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
