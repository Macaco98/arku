import { color, elevation, radius, space } from '@arku/ui';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@arku/app-ui';
import { EvidencePhoto } from './EvidencePhoto';

/** Fotos de antes y después que sube el profesional al terminar. */
export function BeforeAfter({ before, after }: { before: string[]; after: string[] }) {
  return (
    <View style={styles.card}>
      <AppText variant="Title/20" tone="primary" accessibilityRole="header">
        Así quedó tu jardín
      </AppText>
      <View style={styles.row}>
        {before[0] ? <Column label="Antes" keys={before} /> : null}
        <Column label="Después" keys={after} />
      </View>
    </View>
  );
}

function Column({ label, keys }: { label: string; keys: string[] }) {
  return (
    <View style={styles.col} accessibilityLabel={`${label}: ${keys.length} ${keys.length === 1 ? 'foto' : 'fotos'}`}>
      <AppText variant="Label/14" tone="secondary">
        {label}
      </AppText>
      <EvidencePhoto storageKey={keys[0]!} />
      {keys.length > 1 ? (
        <View style={styles.thumbs}>
          {keys.slice(1).map((k) => (
            <EvidencePhoto key={k} storageKey={k} height={56} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: color['border/default'], backgroundColor: color['bg/surface'], boxShadow: elevation[1] },
  row: { flexDirection: 'row', gap: space.sm },
  col: { flex: 1, gap: space.xs },
  thumbs: { flexDirection: 'row', gap: space.xs },
});
