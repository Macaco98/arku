import { formatUSD, type ExtraRequest } from '@arku/domain';
import { color, elevation, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

/** C18 · Extra propuesto: el cliente lo aprueba o lo rechaza. Sin aprobación no se hace ni se cobra. */
export function ExtraCard({ extra, name, busy, onApprove, onReject }: { extra: ExtraRequest; name: string; busy?: boolean; onApprove: () => void; onReject: () => void }) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <Icon name="sparkle" size={20} color={color['text/accent']} />
        <AppText variant="Label/14" tone="primary" style={styles.flex}>
          {name} propone un extra
        </AppText>
        {extra.isDemoPrice ? <Chip label="DEMO" tone="demo" /> : null}
      </View>
      <View style={styles.line}>
        <AppText variant="Body/16 Strong" tone="primary" style={styles.flex}>
          {extra.description}
        </AppText>
        <AppText variant="Title/20" tone="primary">
          +{formatUSD(extra.priceCents)}
        </AppText>
      </View>
      <AppText variant="Caption/12" tone="secondary">
        Solo se hace y se cobra si lo apruebas. Si no, el precio garantizado no cambia.
      </AppText>
      <PrimaryButton label={`Aprobar +${formatUSD(extra.priceCents)}`} onPress={onApprove} disabled={busy} />
      <SecondaryButton tipo="Texto" label="No, gracias" onPress={onReject} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 2, borderColor: color['border/accent'], backgroundColor: color['bg/surface'], boxShadow: elevation[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
