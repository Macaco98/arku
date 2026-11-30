import { ISSUE_CATEGORIES, MAX_COMMENT_LENGTH, type IssueCategory } from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/AppText';
import { FooterLayout } from '../../../components/FooterLayout';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { RadioMark } from '../../../components/RadioMark';
import { StatusBanner } from '../../../components/StatusBanner';
import { TextField } from '../../../components/TextField';
import { useCustomer, useServices } from '../../../services';

/** C22 · Reportar un problema con un servicio terminado. Lo revisa el equipo de Arku. */
export default function Problema() {
  const router = useRouter();
  const customer = useCustomer();
  const { bookings } = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [category, setCategory] = useState<IssueCategory>();
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    if (!category) return;
    setBusy(true);
    setError(undefined);
    try {
      await bookings.reportIssue(customer.id, id, { category, detail });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
      setBusy(false);
    }
  };

  return (
    <FooterLayout footer={<PrimaryButton label="Enviar a Arku" onPress={send} loading={busy} disabled={!category || detail.trim().length < 10} />}>
      <View style={styles.head}>
        <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
          ¿Qué pasó?
        </AppText>
        <AppText variant="Body/14" tone="secondary">
          El equipo de Arku revisa cada reporte y te responde por la app.
        </AppText>
      </View>
      <View style={styles.list} accessibilityRole="radiogroup">
        {(Object.keys(ISSUE_CATEGORIES) as IssueCategory[]).map((k) => (
          <Pressable
            key={k}
            onPress={() => setCategory(k)}
            accessibilityRole="radio"
            accessibilityState={{ checked: category === k }}
            style={[styles.option, category === k && styles.selected]}
          >
            <AppText variant="Body/16" tone="primary" style={styles.flex}>
              {ISSUE_CATEGORIES[k]}
            </AppText>
            <RadioMark selected={category === k} />
          </Pressable>
        ))}
      </View>
      <TextField
        label="Cuéntanos qué pasó"
        value={detail}
        onChangeText={setDetail}
        placeholder="Por ejemplo: quedaron hojas en el patio de atrás."
        multiline
        maxLength={MAX_COMMENT_LENGTH}
        helper="Al menos 10 caracteres."
      />
      {error ? <StatusBanner tipo="Error" title="No se pudo enviar" message={error} /> : null}
    </FooterLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { gap: space.xs },
  list: { gap: space.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color['border/default'],
    backgroundColor: color['bg/surface'],
  },
  selected: { borderColor: color['border/focus'], borderWidth: 2, backgroundColor: color['bg/success-soft'] },
});
