import { color, radius, space, touchMin } from '@arku/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { cardLabel, formatUSDShort, REFERRAL_DISCOUNT_CENTS, type PaymentCard } from '@arku/domain';
import { AppText, ConfirmDialog, Icon, type IconName, StatusBanner, Toast } from '@arku/app-ui';
import { initialsOf, useCustomer, useServices } from '../../services';
import { seedDemoGardens } from '../../services/demo';
import { takeFlash } from '../../services/flash';
import { useGardenList } from '../../services/useGardenList';

const formatPhone = (p: string) => `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}`;
const maskId = (id: string) => `••••••${id.slice(-4)}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const amount = formatUSDShort(REFERRAL_DISCOUNT_CENTS);

function Row({ icon, title, subtitle, onPress, last }: { icon: IconName; title: string; subtitle?: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { backgroundColor: color['bg/subtle'] }]}
    >
      <Icon name={icon} size={20} color={color['text/primary']} />
      <View style={styles.flex}>
        <AppText variant="Label/14" tone="primary">
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="Caption/12" tone="secondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Icon name="chevron-right" size={20} color={color['text/secondary']} />
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="Label/14" tone="secondary" accessibilityRole="header">
        {title}
      </AppText>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

/** P01 · Perfil: cuenta, pagos, jardines, direcciones, ayuda y cerrar sesión. */
export default function Perfil() {
  const router = useRouter();
  const customer = useCustomer();
  const { gardens: service, bookingRepos, signOut, backend, payments, bookings } = useServices();
  const { gardens, addresses, retry } = useGardenList();
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string>();
  const [card, setCard] = useState<PaymentCard | null>();
  const [leaving, setLeaving] = useState(false);
  const [billingEmail, setBillingEmail] = useState<string>();

  useFocusEffect(
    useCallback(() => {
      const flash = takeFlash();
      if (flash) setToast(flash);
      payments.defaultCard(customer.id).then((c) => setCard(c ?? null), () => setCard(null));
      bookings.billingProfile(customer.id).then((p) => setBillingEmail(p.saved ? p.email : ''), () => setBillingEmail(''));
    }, [payments, bookings, customer.id]),
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  const soon = (pantalla: string) => router.push({ pathname: '/proximamente', params: { pantalla } });

  const seed = async () => {
    setSeeding(true);
    try {
      await seedDemoGardens(service, customer.id, bookingRepos);
      retry();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <AppText variant="Title/20" tone="primary">
              {initialsOf(customer)}
            </AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="Title/20" tone="primary">
              {customer.firstName} {customer.lastName}
            </AppText>
            <AppText variant="Caption/12" tone="secondary">
              {formatPhone(customer.phone)} · Cédula {maskId(customer.idNumber)}
            </AppText>
          </View>
        </View>

        <Section title="Tu cuenta">
          <Row icon="user" title="Datos personales" subtitle="Nombre, apellido, cédula y celular" onPress={() => router.push('/perfil/datos')} />
          <Row icon="card" title="Métodos de pago" subtitle={card ? cardLabel(card) : card === null ? 'Agrega una tarjeta de crédito o débito' : ' '} onPress={() => router.push('/perfil/pagos')} />
          <Row icon="mail" title="Datos de facturación" subtitle={billingEmail ? billingEmail : billingEmail === '' ? 'Agrega el correo para tus facturas' : ' '} onPress={() => router.push('/perfil/facturacion')} />
          <Row icon="receipt" title="Mis facturas" subtitle="Una por cada visita, con el IVA incluido" onPress={() => router.push('/perfil/facturas')} last />
        </Section>

        <Section title="Tus jardines">
          <Row icon="leaf" title="Mis jardines" subtitle={plural(gardens.length, 'jardín', 'jardines')} onPress={() => router.navigate('/jardines')} />
          <Row icon="pin" title="Mis direcciones" subtitle={plural(addresses.length, 'dirección guardada', 'direcciones guardadas')} onPress={() => router.push('/perfil/direcciones')} />
          <Row icon="calendar" title="Mis reservas" subtitle="Próximas visitas e historial" onPress={() => router.navigate('/reservas')} last />
        </Section>

        <Section title="Invita a un vecino">
          <Row icon="gift" title={`Regala ${amount} y recibe ${amount}`} subtitle="Comparte tu código y ve tus descuentos" onPress={() => router.push('/perfil/invitar')} last />
        </Section>

        <Section title="Ayuda">
          <Row icon="chat" title="Ayuda y soporte" subtitle="Preguntas frecuentes y contacto con Arku" onPress={() => router.push('/perfil/ayuda')} />
          <Row icon="shield" title="Términos y privacidad" onPress={() => soon('Términos y privacidad')} last />
        </Section>

        <Pressable onPress={() => setLeaving(true)} accessibilityRole="button" style={styles.signOut}>
          <AppText variant="Label/14" tone="danger">
            Cerrar sesión
          </AppText>
        </Pressable>

        {/* Solo en desarrollo: carga los jardines del prototipo para probar las listas. */}
        {backend === 'demo' && gardens.length === 0 ? (
          <View style={styles.demo}>
            <StatusBanner
              tipo="Info"
              title="Modo demostración"
              message="Carga jardines y visitas de ejemplo para probar Inicio, Mis jardines y Volver a pedir."
              actionLabel={seeding ? 'Cargando…' : 'Cargar jardines de ejemplo'}
              onAction={seeding ? undefined : seed}
            />
          </View>
        ) : null}
      </ScrollView>
      {toast ? <Toast icon="check" message={toast} /> : null}
      <ConfirmDialog
        visible={leaving}
        title="¿Cerrar sesión?"
        message="Tus jardines, direcciones y tarjetas quedan guardados. Para volver a entrar te enviaremos un código por SMS."
        confirmLabel="Seguir conectado"
        onConfirm={() => setLeaving(false)}
        destructiveLabel="Cerrar sesión"
        onDestructive={async () => {
          setLeaving(false);
          await signOut();
          router.replace('/');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.sm, gap: space.xl },
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  avatar: { width: 64, height: 64, borderRadius: radius.full, backgroundColor: color['bg/brand-soft'], alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'], overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchMin + 12, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: color['border/default'] },
  signOut: { minHeight: touchMin, justifyContent: 'center', paddingHorizontal: space.sm },
  demo: { marginTop: space.lg },
  section: { gap: space.sm },
});
