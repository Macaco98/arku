import { BUYER_ID_KINDS, discountFor, ecuadorClock, formatUSD, isCardExpired, isValidEmail, WINDOW_INFO, type BillingProfile, type PaymentCard, type ProviderProfile, type Quote, type ReferralCredit } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, ExtraWishPicker, Icon, type IconName, InfoList, LoadingSkeleton, PaymentMethodCard, PrimaryButton, ProviderAvatar, providerName, RatingStars, serviceDay, StatusBanner, StepLayout, TextField } from '@arku/app-ui';
import { sizeLabel } from '../../components/GardenCard';
import { useCustomer, useServices } from '../../services';
import { INCLUYE } from '../../services/alcance';
import { PROTECCION } from '../../services/promesas';
import { RESERVA_STEPS, useReserva } from '../../services/reserva';

/** C13 · Revisa tu reserva. Confirmar envía la oferta al profesional; no cobra nada. */
export default function Resumen() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings, gardens, payments } = useServices();
  const { draft, update } = useReserva();
  const [quote, setQuote] = useState<Quote>();
  const [pro, setPro] = useState<ProviderProfile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const today = ecuadorClock(new Date()).date;
  const [cards, setCards] = useState<PaymentCard[]>();
  const [credit, setCredit] = useState<ReferralCredit>();
  /** Datos de facturación; la primera vez se pide el correo aquí (Bernardo, 2026-12-08). */
  const [billing, setBilling] = useState<BillingProfile & { saved: boolean }>();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();

  // Al volver de agregar o elegir tarjeta, se vuelve a leer.
  useFocusEffect(
    useCallback(() => {
      payments.listCards(customer.id).then(setCards, () => setCards([]));
      bookings.nextReferralCredit(customer.id).then(setCredit, () => setCredit(undefined));
      bookings.billingProfile(customer.id).then(setBilling, () => setBilling(undefined));
    }, [payments, bookings, customer.id]),
  );
  const card = cards?.find((c) => c.id === draft.cardId) ?? cards?.find((c) => c.isDefault) ?? cards?.[0];
  const cardExpired = card ? isCardExpired(card, new Date()) : false;

  useEffect(() => {
    gardens.getQuote(customer.id, draft.quoteId).then(setQuote, () => setError('No pudimos cargar la cotización.'));
  }, [gardens, customer.id, draft.quoteId]);

  useEffect(() => {
    if (draft.mode === 'chosen' && draft.providerId) bookings.getProvider(customer.id, draft.providerId).then(setPro, () => undefined);
    else setPro(undefined);
  }, [bookings, customer.id, draft.mode, draft.providerId]);

  const confirm = async () => {
    if (!draft.date || !draft.window) return;
    const askEmail = billing && !billing.saved;
    if (askEmail && !isValidEmail(email)) {
      setEmailError('Escribe tu correo para enviarte la factura, por ejemplo maria@gmail.com.');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      if (askEmail) setBilling({ ...(await bookings.saveBillingProfile(customer.id, { ...billing, email })), saved: true });
      const booking = await bookings.createBooking(customer.id, {
        quoteId: draft.quoteId,
        date: draft.date,
        window: draft.window,
        mode: draft.mode,
        providerId: draft.mode === 'chosen' ? draft.providerId : undefined,
        cardId: card?.id,
        extraWish: draft.extraWish,
      });
      router.replace({ pathname: '/reserva/[id]', params: { id: booking.id } });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo reservar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  const window = draft.window ? WINDOW_INFO[draft.window] : undefined;
  const s = quote?.snapshot;
  const xl = s?.sizeBand === 'XL';
  const discount = credit && quote?.price ? discountFor(credit, quote.price.baseCents) : 0;

  return (
    <StepLayout
      step={3}
      total={RESERVA_STEPS}
      stepLabel="Resumen"
      title="Revisa tu reserva"
      footer={
        <>
          {cards && !card ? (
            <PrimaryButton label="Agregar tarjeta para reservar" onPress={() => router.push('/reservar/tarjeta')} />
          ) : cardExpired ? (
            <PrimaryButton label="Elegir otra tarjeta" onPress={() => router.push('/reservar/pago')} />
          ) : (
            <PrimaryButton label="Confirmar reserva" onPress={confirm} loading={busy} disabled={!quote || !draft.date || !card} />
          )}
          <AppText variant="Caption/12" tone="secondary" style={styles.center}>
            Se cobra cuando el profesional termine el trabajo. En esta versión de prueba no se hace ningún cobro.
          </AppText>
        </>
      }
    >
      {!quote || !s ? (
        <LoadingSkeleton count={2} />
      ) : (
        <>
          <View style={styles.card}>
            <Row icon="leaf" title={s.gardenName} detail={`${s.addressLine} · ${sizeLabel(s)}`} onEdit={undefined} />
            <Row
              icon="calendar"
              title={draft.date ? serviceDay(draft.date, today) : ''}
              detail={window ? `${window.label}, de ${window.hours}` : ''}
              onEdit={() => router.navigate('/reservar')}
            />
            {draft.mode === 'arku' ? (
              <Row icon="sparkle" title="Arku elige por mí" detail="Te avisamos apenas un profesional acepte." onEdit={() => router.navigate('/reservar/profesional')} last />
            ) : pro ? (
              <View style={[styles.row, styles.last]}>
                <ProviderAvatar provider={pro.provider} size={40} />
                <View style={styles.flex}>
                  <AppText variant="Body/16 Strong" tone="primary">
                    {providerName(pro.provider)}
                  </AppText>
                  <RatingStars rating={pro.rating} />
                </View>
                <Edit onPress={() => router.navigate('/reservar/profesional')} />
              </View>
            ) : null}
          </View>

          <View style={styles.pay}>
            <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
              Método de pago
            </AppText>
            {!cards ? (
              <LoadingSkeleton count={1} />
            ) : card ? (
              <PaymentMethodCard card={card} action={<Edit onPress={() => router.push('/reservar/pago')} />} />
            ) : (
              <View style={styles.noCard}>
                <AppText variant="Body/16 Strong" tone="primary">
                  Agrega una tarjeta para reservar
                </AppText>
                <AppText variant="Body/14" tone="secondary">
                  Crédito o débito. Se guarda para tus próximas reservas y no se cobra nada ahora.
                </AppText>
              </View>
            )}
            {cardExpired ? <StatusBanner tipo="Error" title="Tu tarjeta venció" message="Elige otra tarjeta o agrega una nueva para confirmar." /> : null}
          </View>

          {billing ? (
            <View style={styles.pay}>
              <View style={styles.between}>
                <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
                  Factura
                </AppText>
                <Edit onPress={() => router.push('/perfil/facturacion')} />
              </View>
              {billing.saved ? (
                <View style={styles.card}>
                  <Row icon="receipt" title={billing.name} detail={`${BUYER_ID_KINDS[billing.idKind]} ${billing.idNumber} · Llega a ${billing.email}`} last />
                </View>
              ) : (
                <TextField
                  label="Correo para tu factura"
                  placeholder="maria@gmail.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v);
                    setEmailError(undefined);
                  }}
                  error={emailError}
                  helper={`Sale a nombre de ${billing.name}, cédula ${billing.idNumber}. Para factura con RUC, toca «Cambiar».`}
                />
              )}
            </View>
          ) : null}

          {quote.price ? (
            <View style={styles.price}>
              <View style={styles.flex}>
                <AppText variant="Label/14" tone="on-brand">
                  {xl ? 'Precio de referencia' : discount ? 'Pagas' : 'Precio garantizado'}
                </AppText>
                <AppText variant="Caption/12" tone="on-brand" style={styles.soft}>
                  {xl
                    ? 'El profesional te propone el precio final al ver tu jardín. Empieza solo si lo aceptas.'
                    : discount
                      ? `Precio garantizado ${formatUSD(quote.price.baseCents)} menos ${formatUSD(discount)} de descuento por invitación. Lo paga Arku.`
                      : 'Por visita, con IVA incluido. Es el mismo con cualquier profesional.'}
                </AppText>
                {xl && discount ? (
                  <AppText variant="Caption/12" tone="on-brand" style={styles.soft}>
                    {`Al precio final se le restan ${formatUSD(discount)} de descuento por invitación.`}
                  </AppText>
                ) : null}
              </View>
              <View style={styles.amount}>
                <AppText variant="Heading/24" tone="on-brand">
                  {xl ? `Desde ${formatUSD(quote.price.baseCents)}` : formatUSD(quote.price.baseCents - discount)}
                </AppText>
                {quote.price.isDemo ? <Chip label="DEMO" tone="demo" /> : null}
              </View>
            </View>
          ) : null}

          <InfoList sections={[{ title: 'Qué incluye', kind: 'check', items: INCLUYE }]} />

          <ExtraWishPicker value={draft.extraWish ?? { items: [] }} onChange={(extraWish) => update({ extraWish })} />

          <View style={styles.policies}>
            <Policy icon="check" text="Cancelar es gratis." />
            <Policy icon="clock" text="El profesional tiene 1 hora para aceptar. Si no responde o no puede, te avisamos para que elijas a otro, al mismo precio." />
            <Policy icon="shield" text={PROTECCION.text} />
            <Policy icon="chat" text="Hablarás con el profesional solo dentro de Arku. Nadie ve tu número." />
          </View>

          {error ? <StatusBanner tipo="Error" title="No se pudo reservar" message={error} /> : null}
        </>
      )}
    </StepLayout>
  );
}

function Row({ icon, title, detail, onEdit, last }: { icon: IconName; title: string; detail: string; onEdit?: () => void; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.last]}>
      <View style={styles.icon}>
        <Icon name={icon} size={20} color={color['text/primary']} />
      </View>
      <View style={styles.flex}>
        <AppText variant="Body/16 Strong" tone="primary">
          {title}
        </AppText>
        <AppText variant="Caption/12" tone="secondary">
          {detail}
        </AppText>
      </View>
      {onEdit ? <Edit onPress={onEdit} /> : null}
    </View>
  );
}

function Edit({ onPress }: { onPress: () => void }) {
  return (
    <AppText variant="Label/14" tone="brand" onPress={onPress} accessibilityRole="button" style={styles.edit}>
      Cambiar
    </AppText>
  );
}

function Policy({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.policy}>
      <Icon name={icon} size={16} color={color['text/brand']} />
      <AppText variant="Body/14" tone="body" style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  card: { borderRadius: radius.lg, backgroundColor: color['bg/surface'], borderWidth: 1, borderColor: color['border/default'], boxShadow: elevation[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  last: { borderBottomWidth: 0 },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: color['bg/brand-soft'], alignItems: 'center', justifyContent: 'center' },
  edit: { paddingVertical: space.sm, paddingLeft: space.sm },
  policies: { gap: space.md },
  price: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: color['bg/brand'], boxShadow: elevation[2] },
  soft: { opacity: 0.85 },
  amount: { alignItems: 'flex-end', gap: space.xs },
  policy: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  pay: { gap: space.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  noCard: { gap: space.xs, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: color['border/strong'], backgroundColor: color['bg/surface'] },
});
