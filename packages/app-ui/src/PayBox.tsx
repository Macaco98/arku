import { extraPayBreakdown, formatUSD, providerPayBreakdown, type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { PAYOUT_NOTE, payoutNote } from './format';

/**
 * Componente PayBox de Arku Pro: lo que gana el profesional por el trabajo, con su desglose.
 * Del jardín ve solo lo que recibe. De cada extra aprobado ve el precio, el 10 % de Arku y su 90 % (Bernardo, 2026-12-01).
 */
export function PayBox({ job }: { job: ProviderJob }) {
  const pay = providerPayBreakdown(job.booking);
  const extras = (job.booking.extras ?? []).filter((e) => e.status === 'approved');
  const detailed = extras.length > 0 || pay.tipCents > 0;
  return (
    <View style={styles.box}>
      <View style={styles.head} accessibilityLabel={`Ganas ${formatUSD(job.payCents)} por este trabajo`}>
        <AppText variant="Label/14" tone="on-brand" style={styles.flex}>
          Tu pago
        </AppText>
        <AppText variant="Heading/24" tone="on-brand">
          {formatUSD(job.payCents)}
        </AppText>
      </View>
      {detailed ? (
        <View style={styles.rows}>
          <Row label="Jardín" value={formatUSD(pay.workCents)} />
          {extras.map((e) => {
            const x = extraPayBreakdown(e);
            return (
              <Row
                key={e.id}
                label={`Extra · ${e.description}`}
                detail={`Precio ${formatUSD(x.priceCents)} · Arku 10 % −${formatUSD(x.arkuCents)}`}
                value={formatUSD(x.providerCents)}
              />
            );
          })}
          {pay.tipCents ? <Row label="Propina (100 % tuya)" value={formatUSD(pay.tipCents)} /> : null}
        </View>
      ) : null}
      <AppText variant="Caption/12" tone="on-brand" style={styles.soft}>
        {job.booking.status === 'completed' ? payoutNote(job.payout) : `Se le cobra al cliente cuando terminas. ${PAYOUT_NOTE}`}
      </AppText>
    </View>
  );
}

function Row({ label, detail, value }: { label: string; detail?: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}${detail ? `. ${detail}` : ''}. Recibes ${value}`}>
      <View style={styles.flex}>
        <AppText variant="Body/14" tone="on-brand">
          {label}
        </AppText>
        {detail ? (
          <AppText variant="Caption/12" tone="on-brand" style={styles.soft}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <AppText variant="Label/14" tone="on-brand">
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, backgroundColor: color['bg/brand'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: 2 },
  soft: { opacity: 0.85 },
  rows: { gap: space.sm, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color['text/on-brand'] },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});
