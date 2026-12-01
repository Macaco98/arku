import { MAX_PROVIDER_NOTE_LENGTH, type ProviderJob } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, DEMO_EVIDENCE_KEYS, DemoGardenPhoto, FooterLayout, Icon, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { usePro, useProvider } from '../../services';

type Side = 'before' | 'after';

/** P20 · Terminar el trabajo con fotos de antes y después (al menos una de después). El cliente no confirma. */
export default function Terminar() {
  const router = useRouter();
  const provider = useProvider();
  const { bookings } = usePro();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [job, setJob] = useState<ProviderJob>();
  const [photos, setPhotos] = useState<Record<Side, string[]>>({ before: [], after: [] });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    bookings.getJob(provider.id, id).then(setJob, () => undefined);
  }, [bookings, provider.id, id]);

  // DEMO: en la vista previa se agregan fotos de ejemplo; en el teléfono se toman con la cámara y se guardan privadas.
  const add = (side: Side) => setPhotos((p) => ({ ...p, [side]: DEMO_EVIDENCE_KEYS[side].slice(0, p[side].length + 1) }));
  const remove = (side: Side, key: string) => setPhotos((p) => ({ ...p, [side]: p[side].filter((k) => k !== key) }));

  const finish = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await bookings.finish(provider.id, id, photos, note);
      router.back();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo terminar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  return (
    <FooterLayout footer={<PrimaryButton label="Terminar trabajo" loading={busy} disabled={!photos.after.length} onPress={finish} />}>
      <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
        Sube las fotos del jardín
      </AppText>
      <AppText variant="Body/14" tone="secondary">
        {job ? `${job.customerName} las verá al terminar.` : 'El cliente las verá al terminar.'} Necesitas al menos una foto de cómo quedó.
      </AppText>
      <StatusBanner tipo="Info" title="Vista previa: fotos de ejemplo" message="En el teléfono tomarás las fotos con la cámara. Son privadas: solo las ven el cliente y Arku." />
      {error ? <StatusBanner tipo="Error" title="No se pudo terminar" message={error} /> : null}
      <PhotoRow title="Antes (opcional)" keys={photos.before} max={DEMO_EVIDENCE_KEYS.before.length} onAdd={() => add('before')} onRemove={(k) => remove('before', k)} />
      <PhotoRow title="Después" keys={photos.after} max={DEMO_EVIDENCE_KEYS.after.length} onAdd={() => add('after')} onRemove={(k) => remove('after', k)} />
      <TextField
        label="Nota para el cliente (opcional)"
        value={note}
        onChangeText={setNote}
        placeholder="Por ejemplo: el limonero necesita abono el próximo mes."
        multiline
        maxLength={MAX_PROVIDER_NOTE_LENGTH}
        helper="Queda en el historial del jardín. No escribas números de teléfono."
      />
    </FooterLayout>
  );
}

function PhotoRow({ title, keys, max, onAdd, onRemove }: { title: string; keys: string[]; max: number; onAdd: () => void; onRemove: (key: string) => void }) {
  return (
    <View style={styles.section}>
      <AppText variant="Body/16 Strong" tone="primary">
        {title}
      </AppText>
      <View style={styles.row}>
        {keys.map((k, i) => (
          <View key={k} style={styles.photo}>
            <DemoGardenPhoto storageKey={k} />
            <Pressable onPress={() => onRemove(k)} accessibilityRole="button" accessibilityLabel={`Quitar foto ${i + 1}`} style={styles.remove} hitSlop={8}>
              <Icon name="close" size={16} color={color['text/on-brand']} />
            </Pressable>
          </View>
        ))}
        {keys.length < max ? (
          <Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel={`Agregar foto: ${title}`} style={({ pressed }) => [styles.photo, styles.add, pressed && { opacity: 0.8 }]}>
            <Icon name="camera" size={24} color={color['text/brand']} />
            <AppText variant="Caption/12" tone="brand">
              Agregar
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  photo: { width: 96, height: 96, borderRadius: radius.md, overflow: 'hidden', backgroundColor: color['bg/subtle'] },
  add: { alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderStyle: 'dashed', borderColor: color['action/primary'], backgroundColor: color['bg/brand-soft'] },
  remove: { position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color['text/primary'] },
});
