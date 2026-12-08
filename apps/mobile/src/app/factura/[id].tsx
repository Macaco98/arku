import { ARKU_ISSUER, BUYER_ID_KINDS, type Invoice } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, FooterLayout, Icon, InvoiceSummary, LoadingSkeleton, PrimaryButton, SecondaryButton, serviceDay, shortDate, StatusBanner, Toast } from '@arku/app-ui';
import { useCustomer, useServices } from '../../services';
import { canPrint, downloadXml, printInvoice } from '../../services/factura';

/** C49 · Factura: número, comprador, detalle con IVA, clave de acceso y descarga (XML y PDF). */
export default function Factura() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const customer = useCustomer();
  const { bookings } = useServices();
  const [inv, setInv] = useState<Invoice>();
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const [sending, setSending] = useState(false);

  useEffect(() => {
    bookings.invoice(customer.id, id).then(setInv, (e) => setError(e instanceof Error ? e.message : 'No pudimos cargar la factura.'));
  }, [bookings, customer.id, id]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  if (error) return <View style={styles.pad}><StatusBanner tipo="Error" title="No se pudo cargar" message={error} /></View>;
  if (!inv) return <View style={styles.pad}><LoadingSkeleton count={3} /></View>;

  const resend = async () => {
    setSending(true);
    try {
      const updated = await bookings.resendInvoice(customer.id, inv.id);
      setInv(updated);
      setToast(`Te la enviamos a ${updated.emailedTo}`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'No pudimos enviarla. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.flex}>
      <FooterLayout
        footer={
          <>
            {canPrint() ? <PrimaryButton label="Descargar PDF" onPress={printInvoice} /> : null}
            <SecondaryButton label="Descargar XML" onPress={() => downloadXml(inv)} />
            <SecondaryButton tipo="Texto" label={sending ? 'Enviando…' : 'Reenviar a mi correo'} disabled={sending} onPress={resend} />
          </>
        }
      >
        <View style={styles.head}>
          <View style={styles.icon}>
            <Icon name="receipt" size={24} color={color['text/brand']} />
          </View>
          <View style={styles.headTexts}>
            <AppText variant="Caption/12" tone="secondary">
              Factura electrónica
            </AppText>
            <AppText variant="Body/16 Strong" tone="primary" accessibilityRole="header">
              N.º {inv.number}
            </AppText>
            <AppText variant="Caption/12" tone="secondary">
              Emitida el {shortDate(inv.issuedAt)}
            </AppText>
            <Chip label={inv.emailedTo ? 'Enviada a tu correo' : 'Sin enviar'} tone={inv.emailedTo ? 'exito' : 'neutro'} />
          </View>
        </View>

        {inv.isDemo ? <StatusBanner tipo="Info" title="Factura de prueba" message="Se ve como la real, pero no se envía al SRI ni tiene validez tributaria." /> : null}

        <View style={styles.block}>
          <Field label="Visita" value={`${inv.gardenName} · ${serviceDay(inv.visitDate)}`} />
          <Field label="A nombre de" value={inv.buyer.name} note={`${BUYER_ID_KINDS[inv.buyer.idKind]} ${inv.buyer.idNumber} · ${inv.buyer.address}`} />
          <Field label="Enviada a" value={inv.emailedTo ?? 'Sin correo. Agrégalo en Datos de facturación.'} />
          <Field label="Pago" value={inv.paymentLabel} />
        </View>

        <InvoiceSummary invoice={inv} />
        <AppText variant="Caption/12" tone="secondary">
          La propina va completa al profesional y no forma parte de esta factura.
        </AppText>

        <View style={styles.block}>
          <Field label="Emisor" value={ARKU_ISSUER.legalName} note={`RUC ${ARKU_ISSUER.isDemo ? 'pendiente' : ARKU_ISSUER.ruc}`} />
          <View style={styles.key}>
            <AppText variant="Caption/12" tone="secondary">
              Clave de acceso
            </AppText>
            <AppText variant="Caption/12" tone="primary" selectable>
              {inv.accessKey}
            </AppText>
          </View>
        </View>
      </FooterLayout>
      {toast ? <Toast icon="mail" message={toast} bottom={180} /> : null}
    </View>
  );
}

function Field({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View style={styles.field}>
      <AppText variant="Caption/12" tone="secondary">
        {label}
      </AppText>
      <AppText variant="Body/16" tone="primary">
        {value}
      </AppText>
      {note ? (
        <AppText variant="Body/14" tone="secondary">
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headTexts: { flex: 1, gap: 2, alignItems: 'flex-start' },
  icon: { width: 48, height: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color['bg/brand-soft'] },
  block: { gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'] },
  field: { gap: 2 },
  key: { gap: 2 },
});
