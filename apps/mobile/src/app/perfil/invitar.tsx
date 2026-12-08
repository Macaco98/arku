import { formatUSDShort, isReferralCodeFormat, referralShareMessage, REFERRAL_DISCOUNT_CENTS, REFERRAL_VISITS, type ReferralAccount, type ReferralFriend } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { AppText, Chip, InfoList, LoadingSkeleton, ReferralCard, SecondaryButton, shortDate, StatusBanner, TextField, Toast } from '@arku/app-ui';
import { useCustomer, useServices } from '../../services';
import { canCopy, clearInviteCode, copyText, pendingInviteCode } from '../../services/invitacion';

/** C46 · Invita a un vecino (Bernardo, 2026-12-08): código para compartir, tus descuentos y tus invitados. */
export default function Invitar() {
  const customer = useCustomer();
  const { bookings } = useServices();
  const [data, setData] = useState<{ account: ReferralAccount; friends: ReferralFriend[] }>();
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  /** Puede escribir el código de quien lo invitó mientras no haya reservado nunca. */
  const [canRedeem, setCanRedeem] = useState(false);
  const [code, setCode] = useState(() => pendingInviteCode() ?? '');
  const [codeError, setCodeError] = useState<string>();
  const [redeeming, setRedeeming] = useState(false);

  useFocusEffect(
    useCallback(() => {
      bookings.referrals(customer.id).then(setData, () => setError('No pudimos cargar tu código. Revisa tu conexión e inténtalo de nuevo.'));
      bookings.listBookings(customer.id).then((list) => setCanRedeem(list.length === 0), () => setCanRedeem(false));
    }, [bookings, customer.id]),
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const share = async () => {
    if (!data) return;
    const message = referralShareMessage(data.account.code, customer.firstName);
    try {
      await Share.share({ message });
    } catch {
      // Sin menú para compartir (algunos navegadores): se copia el mensaje.
      if (canCopy()) {
        await copyText(message).then(() => setToast('Copiamos la invitación. Pégala en WhatsApp.'), () => undefined);
      }
    }
  };

  const redeem = async () => {
    if (!isReferralCodeFormat(code)) return setCodeError('El código tiene letras y 4 números, por ejemplo ANA4821.');
    setRedeeming(true);
    setCodeError(undefined);
    try {
      await bookings.redeemReferral(customer.id, code);
      clearInviteCode();
      setData(await bookings.referrals(customer.id));
      setToast('Listo. Tu descuento se aplica al reservar.');
    } catch (e) {
      setCodeError(e instanceof Error ? e.message : 'No pudimos usar el código. Inténtalo de nuevo.');
    } finally {
      setRedeeming(false);
    }
  };

  const copy = canCopy() ? () => data && copyText(data.account.code).then(() => setToast('Código copiado'), () => undefined) : undefined;
  const credits = data?.account.credits ?? [];
  const free = credits.filter((c) => !c.bookingId);
  const amount = formatUSDShort(REFERRAL_DISCOUNT_CENTS);

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            Regala {amount} y recibe {amount}
          </AppText>
          <AppText variant="Body/14" tone="secondary">
            Tu vecino tiene {amount} de descuento en cada una de sus {REFERRAL_VISITS} primeras visitas. Tú recibes lo mismo cuando termine la primera.
          </AppText>
        </View>

        {error ? (
          <StatusBanner tipo="Error" title="No se pudo cargar" message={error} />
        ) : !data ? (
          <LoadingSkeleton count={2} />
        ) : (
          <>
            <ReferralCard variant="code" code={data.account.code} message="Compártelo por WhatsApp o dáselo en persona. Lo escribe al crear su cuenta." onShare={share} onCopy={copy} />

            {canRedeem && !data.account.invitedBy ? (
              <View style={styles.section}>
                <AppText variant="Title/20" tone="primary" accessibilityRole="header">
                  ¿Te invitó un vecino?
                </AppText>
                <TextField
                  label="Código de invitación"
                  placeholder="ANA4821"
                  autoCapitalize="characters"
                  maxLength={12}
                  value={code}
                  onChangeText={(v) => {
                    setCode(v.toUpperCase());
                    setCodeError(undefined);
                  }}
                  error={codeError}
                  helper="Escríbelo antes de tu primera reserva."
                />
                <SecondaryButton label={redeeming ? 'Aplicando…' : 'Usar código'} disabled={redeeming || !code.trim()} onPress={redeem} />
              </View>
            ) : null}

            <View style={styles.section}>
              <AppText variant="Title/20" tone="primary" accessibilityRole="header">
                Tus descuentos
              </AppText>
              {credits.length === 0 ? (
                <AppText variant="Body/14" tone="secondary">
                  Todavía no tienes descuentos. Aparecen aquí cuando un vecino que invitaste termina su primera visita.
                </AppText>
              ) : (
                <View style={styles.card}>
                  {credits.map((c, i) => (
                    <View key={c.id} style={[styles.row, i > 0 && styles.divider]}>
                      <View style={styles.flex}>
                        <AppText variant="Body/16 Strong" tone="primary">
                          {amount} de descuento
                        </AppText>
                        <AppText variant="Caption/12" tone="secondary">
                          {c.reason === 'welcome' ? `Bienvenida de ${c.fromName}` : `Por invitar a ${c.fromName}`} · {shortDate(c.createdAt)}
                        </AppText>
                      </View>
                      <Chip label={c.bookingId ? 'Usado' : 'Disponible'} tone={c.bookingId ? 'neutro' : 'exito'} />
                    </View>
                  ))}
                </View>
              )}
              {free.length ? (
                <AppText variant="Caption/12" tone="secondary">
                  Se descuenta solo en tu próxima reserva. Si la cancelas, el descuento vuelve.
                </AppText>
              ) : null}
            </View>

            <View style={styles.section}>
              <AppText variant="Title/20" tone="primary" accessibilityRole="header">
                Tus invitados
              </AppText>
              {data.friends.length === 0 ? (
                <AppText variant="Body/14" tone="secondary">
                  Cuando alguien cree su cuenta con tu código, lo verás aquí.
                </AppText>
              ) : (
                <View style={styles.card}>
                  {data.friends.map((f, i) => (
                    <View key={`${f.name}-${f.joinedAt}`} style={[styles.row, i > 0 && styles.divider]}>
                      <View style={styles.flex}>
                        <AppText variant="Body/16 Strong" tone="primary">
                          {f.name}
                        </AppText>
                        <AppText variant="Caption/12" tone="secondary">
                          Creó su cuenta el {shortDate(f.joinedAt)}
                        </AppText>
                      </View>
                      <Chip label={f.status === 'rewarded' ? 'Primera visita hecha' : 'Falta su primera visita'} tone={f.status === 'rewarded' ? 'exito' : 'neutro'} />
                    </View>
                  ))}
                </View>
              )}
            </View>

            <InfoList
              sections={[
                {
                  title: 'Cómo funciona',
                  kind: 'number',
                  items: [
                    'Comparte tu código con un vecino que aún no use Arku',
                    `Lo escribe al crear su cuenta y recibe ${amount} de descuento en sus ${REFERRAL_VISITS} primeras visitas`,
                    `Cuando termina su primera visita, tú recibes ${amount} de descuento en tus ${REFERRAL_VISITS} próximas`,
                  ],
                },
              ]}
              note="Los descuentos los paga Arku. El profesional recibe lo mismo de siempre."
            />
          </>
        )}
      </ScrollView>
      {toast ? <Toast icon="check" message={toast} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xl },
  head: { gap: space.xs },
  section: { gap: space.sm },
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  divider: { borderTopWidth: 1, borderTopColor: color['border/default'] },
});
