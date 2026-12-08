import { formatUSDShort, REFERRAL_DISCOUNT_CENTS, REFERRAL_VISITS } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, FooterLayout, Icon, LoadingSkeleton, PrimaryButton, PromiseCard, SecondaryButton, StatusBanner } from '@arku/app-ui';
import { useServices } from '../../services';
import { rememberInviteCode } from '../../services/invitacion';
import { GARANTIA, PROTECCION } from '../../services/promesas';

/** A00c · Enlace de invitación (arku.ec/invita/CÓDIGO): quién te invita y tu descuento, antes de crear la cuenta. */
export default function Invitacion() {
  const router = useRouter();
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const { bookings, customer } = useServices();
  const [invite, setInvite] = useState<{ code: string; name: string } | null>();

  useEffect(() => {
    bookings.referralInvite(codigo ?? '').then(setInvite, () => setInvite(null));
  }, [bookings, codigo]);

  const amount = formatUSDShort(REFERRAL_DISCOUNT_CENTS);
  const start = () => {
    if (invite) rememberInviteCode(invite.code);
    router.push('/ingresar');
  };

  return (
    <FooterLayout
      footer={
        customer ? (
          <PrimaryButton label="Ir a Inicio" onPress={() => router.replace('/inicio')} />
        ) : (
          <>
            <PrimaryButton label="Crear cuenta con mi descuento" onPress={start} disabled={!invite} />
            <SecondaryButton tipo="Texto" label="Ver qué incluye" onPress={() => router.push('/servicio')} />
          </>
        )
      }
    >
      {invite === undefined ? (
        <LoadingSkeleton count={2} />
      ) : invite === null ? (
        <StatusBanner tipo="Error" title="Esta invitación no existe" message="Revisa el enlace o pídele a tu vecino su código. También puedes crear tu cuenta sin código." />
      ) : (
        <View style={styles.hero}>
          <View style={styles.icon}>
            <Icon name="gift" size={28} color={color['text/accent-strong']} />
          </View>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header" style={styles.center}>
            {invite.name} te invita a Arku
          </AppText>
          <AppText variant="Body/16" tone="body" style={styles.center}>
            Tienes {amount} de descuento en cada una de tus {REFERRAL_VISITS} primeras visitas de mantenimiento de jardín.
          </AppText>
          <View style={styles.code}>
            <AppText variant="Caption/12" tone="secondary">
              Código
            </AppText>
            <AppText variant="Title/20" tone="primary">
              {invite.code}
            </AppText>
          </View>
        </View>
      )}
      {customer ? <StatusBanner tipo="Info" title="Ya tienes una cuenta" message="Los códigos de invitación son para personas que aún no usan Arku." /> : null}
      <PromiseCard items={[GARANTIA, PROTECCION]} />
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  hero: { alignItems: 'center', gap: space.md, padding: space.xl, borderRadius: radius.xl, backgroundColor: color['bg/accent-soft'] },
  icon: { width: 56, height: 56, borderRadius: radius.full, backgroundColor: color['bg/surface'], alignItems: 'center', justifyContent: 'center' },
  code: { alignItems: 'center', gap: 2, paddingVertical: space.sm, paddingHorizontal: space.xl, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: color['border/accent'], backgroundColor: color['bg/surface'] },
});
