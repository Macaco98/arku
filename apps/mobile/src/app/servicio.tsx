import { formatUSDShort, GUARANTEE_DAYS, zoneNames } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, FooterLayout, InfoList, PrimaryButton } from '@arku/app-ui';
import { INCLUYE, NO_INCLUYE } from '../services/alcance';
import { useStartingPrice } from '../services/pricing';

/** A00b · Qué incluye, antes de crear cuenta: precio «desde», cómo funciona y alcance. */
export default function Servicio() {
  const router = useRouter();
  const from = useStartingPrice();

  return (
    <FooterLayout
      footer={
        <>
          <PrimaryButton label="Crear cuenta y ver mi precio" onPress={() => router.push('/ingresar')} />
          <AppText variant="Caption/12" tone="secondary" style={styles.center}>
            Crear la cuenta no te compromete a nada. No se hace ningún cobro.
          </AppText>
        </>
      }
    >
      <View style={styles.price}>
        <Chip label="Precio garantizado" tone="marca" />
        <AppText variant="Heading/24" tone="on-brand" accessibilityRole="header">
          Desde {formatUSDShort(from)} por visita
        </AppText>
        <AppText variant="Body/14" tone="on-brand" style={styles.soft}>
          Tu precio depende del tamaño de tu jardín y es el mismo con cualquier profesional. Lo ves al registrar tu jardín, antes de reservar.
        </AppText>
      </View>

      <InfoList
        sections={[
          {
            title: 'Cómo funciona',
            kind: 'number',
            items: [
              'Registra tu jardín y ve tu precio al instante',
              'Elige el día y quién va, o deja que Arku elija',
              'El profesional llega, trabaja y sube fotos del resultado',
              'Pagas con tarjeta cuando termina',
            ],
          },
        ]}
      />

      <InfoList
        sections={[
          { title: 'Qué incluye', kind: 'check', items: INCLUYE },
          { title: 'No incluye', kind: 'close', items: NO_INCLUYE },
        ]}
        note="Propuesta de alcance por validar con jardineros."
      />

      <View style={styles.card}>
        <AppText variant="Body/16 Strong" tone="primary">
          Bien hecho o lo volvemos a hacer
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          Si algo no quedó bien, avísanos hasta {GUARANTEE_DAYS} días después de la visita y lo arreglamos sin costo.
        </AppText>
      </View>

      <View style={styles.card}>
        <AppText variant="Body/16 Strong" tone="primary">
          Dónde atendemos
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          Por ahora en {zoneNames()}.
        </AppText>
      </View>
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  soft: { opacity: 0.9 },
  price: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/brand-deep'], alignItems: 'flex-start' },
  card: { gap: space.xs, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
});
