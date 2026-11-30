import { ecuadorClock, formatUSD, WINDOW_INFO, type ProviderProfile, type Quote } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { sizeLabel } from '../../components/GardenCard';
import { Icon, type IconName } from '../../components/Icon';
import { InfoList } from '../../components/InfoList';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import { Chip } from '../../components/Chip';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ProviderAvatar } from '../../components/ProviderAvatar';
import { providerName } from '../../components/ProviderCard';
import { RatingStars } from '../../components/RatingStars';
import { StatusBanner } from '../../components/StatusBanner';
import { StepLayout } from '../../components/StepLayout';
import { useCustomer, useServices } from '../../services';
import { INCLUYE } from '../../services/alcance';
import { serviceDay } from '../../services/format';
import { RESERVA_STEPS, useReserva } from '../../services/reserva';

/** C13 · Revisa tu reserva. Confirmar envía la oferta al profesional; no cobra nada. */
export default function Resumen() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings, gardens } = useServices();
  const { draft } = useReserva();
  const [quote, setQuote] = useState<Quote>();
  const [pro, setPro] = useState<ProviderProfile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const today = ecuadorClock(new Date()).date;

  useEffect(() => {
    gardens.getQuote(customer.id, draft.quoteId).then(setQuote, () => setError('No pudimos cargar la cotización.'));
  }, [gardens, customer.id, draft.quoteId]);

  useEffect(() => {
    if (draft.mode === 'chosen' && draft.providerId) bookings.getProvider(customer.id, draft.providerId).then(setPro, () => undefined);
    else setPro(undefined);
  }, [bookings, customer.id, draft.mode, draft.providerId]);

  const confirm = async () => {
    if (!draft.date || !draft.window) return;
    setBusy(true);
    setError(undefined);
    try {
      const booking = await bookings.createBooking(customer.id, {
        quoteId: draft.quoteId,
        date: draft.date,
        window: draft.window,
        mode: draft.mode,
        providerId: draft.mode === 'chosen' ? draft.providerId : undefined,
      });
      router.replace({ pathname: '/reserva/[id]', params: { id: booking.id } });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo reservar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  const window = draft.window ? WINDOW_INFO[draft.window] : undefined;
  const s = quote?.snapshot;

  return (
    <StepLayout
      step={3}
      total={RESERVA_STEPS}
      stepLabel="Resumen"
      title="Revisa tu reserva"
      footer={
        <>
          <PrimaryButton label="Confirmar reserva" onPress={confirm} loading={busy} disabled={!quote || !draft.date} />
          <AppText variant="Caption/12" tone="secondary" style={styles.center}>
            No se hará ningún cobro en esta versión de prueba.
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

          {quote.price ? (
            <View style={styles.price}>
              <View style={styles.flex}>
                <AppText variant="Label/14" tone="on-brand">
                  Precio garantizado
                </AppText>
                <AppText variant="Caption/12" tone="on-brand" style={styles.soft}>
                  Por visita. Es el mismo con cualquier profesional.
                </AppText>
              </View>
              <View style={styles.amount}>
                <AppText variant="Heading/24" tone="on-brand">
                  {formatUSD(quote.price.baseCents)}
                </AppText>
                {quote.price.isDemo ? <Chip label="DEMO" tone="demo" /> : null}
              </View>
            </View>
          ) : null}

          <InfoList sections={[{ title: 'Qué incluye', kind: 'check', items: INCLUYE }]} />

          <View style={styles.policies}>
            <Policy icon="check" text="Cancelar es gratis." />
            <Policy icon="clock" text="El profesional tiene 10 minutos para aceptar. Si no puede, te ayudamos a elegir a otro, al mismo precio." />
            <Policy icon="shield" text="Hablarás con el profesional solo dentro de Arku. Nadie ve tu número." />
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
});
