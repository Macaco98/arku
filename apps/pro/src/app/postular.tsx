import {
  REAPPLY_DAYS,
  APPLICATION_SKILLS,
  applicationErrors,
  FIXTURE_COVERAGE_ZONES,
  type CoverageZone,
  DOCUMENT_ORDER,
  MAX_APPLICATION_ABOUT,
  REFERENCE_RELATIONS,
  TOOLS_ANSWERS,
  TRANSPORT_ANSWERS,
  validateCedula,
  type ApplicationInput,
  type ReferenceInput,
  type ReferenceRelation,
  type ToolsAnswer,
  type TransportAnswer,
} from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, DEMO_DOCUMENT_KEYS, DocumentUpload, FooterLayout, Icon, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { usePro } from '../services';

/** "0991234567" → "099 123 4567" mientras se escribe. */
function formatPhone(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
}


/**
 * P00 · «Quiero trabajar con Arku» (Bernardo, 2026-12-01). Sin cuenta: deja sus datos y el equipo
 * de Arku lo llama para una entrevista. Solo entra a Arku Pro después de la verificación en persona.
 */
export default function Postular() {
  const router = useRouter();
  const { bookings } = usePro();
  const [form, setForm] = useState<ApplicationInput>({
    firstName: '',
    lastName: '',
    cedula: '',
    phone: '',
    coverageZoneIds: [],
    yearsExperience: Number.NaN,
    skills: [],
    tools: 'all',
    transport: 'car',
    about: '',
    consent: false,
    documents: {},
    references: [
      { name: '', phone: '', relation: 'client' },
      { name: '', phone: '', relation: 'employer' },
    ],
  });
  const [years, setYears] = useState('');
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  // Solo los sectores que Arku tiene encendidos en el panel.
  const [zones, setZones] = useState<CoverageZone[]>(FIXTURE_COVERAGE_ZONES);
  useEffect(() => {
    bookings.activeZones().then(setZones, () => undefined);
  }, [bookings]);
  const ZONE_IDS = zones.map((z) => z.id);

  const input = { ...form, yearsExperience: years.trim() === '' ? Number.NaN : Number(years) };
  const errors = tried ? applicationErrors(input, ZONE_IDS) : {};
  const cedula = validateCedula(form.cedula);
  const set = <K extends keyof ApplicationInput>(key: K, value: ApplicationInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError(undefined);
  };
  const setReference = (index: number, patch: Partial<ReferenceInput>) => set('references', form.references.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  // MOCK: la vista previa no abre la cámara. Con el almacenamiento privado real se sube la foto y se guarda su clave.
  const addDocument = (d: (typeof DOCUMENT_ORDER)[number]) => set('documents', { ...form.documents, [d]: DEMO_DOCUMENT_KEYS[d] });
  const toggle = (key: 'coverageZoneIds' | 'skills', value: string) => set(key, form[key].includes(value) ? form[key].filter((v) => v !== value) : [...form[key], value]);

  const send = async () => {
    setTried(true);
    if (Object.keys(applicationErrors(input, ZONE_IDS)).length) {
      setError('Revisa los campos marcados en rojo.');
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await bookings.applyToWork(input);
      router.replace({ pathname: '/postulacion-enviada', params: { name: form.firstName.trim() } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Inténtalo de nuevo.');
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FooterLayout footer={<PrimaryButton label="Enviar postulación" onPress={send} loading={sending} />}>
        <View style={styles.intro}>
          <AppText variant="Heading/24" tone="primary" accessibilityRole="header">
            Trabaja con Arku
          </AppText>
          <AppText tone="secondary">Déjanos tus datos. Te llamaremos para una entrevista y, si todo sale bien, te verificamos en persona y activamos tu cuenta.</AppText>
        </View>

        <Section title="Tus datos">
          <TextField label="Nombre" value={form.firstName} onChangeText={(v) => set('firstName', v)} autoComplete="given-name" textContentType="givenName" error={errors.firstName} />
          <TextField label="Apellido" value={form.lastName} onChangeText={(v) => set('lastName', v)} autoComplete="family-name" textContentType="familyName" error={errors.lastName} />
          <TextField
            label="Cédula"
            value={form.cedula}
            onChangeText={(v) => set('cedula', v.replace(/\D/g, '').slice(0, 10))}
            keyboardType="number-pad"
            maxLength={10}
            error={errors.cedula ?? (cedula.status === 'invalid' ? cedula.message : undefined)}
            success={cedula.status === 'valid' ? cedula.message : undefined}
            helper="Cédula de ciudadanía ecuatoriana. Solo la ve el equipo de Arku."
          />
          <TextField
            label="Número de celular"
            placeholder="099 123 4567"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={formatPhone(form.phone)}
            onChangeText={(v) => set('phone', v.replace(/\D/g, '').slice(0, 10))}
            error={errors.phone}
            helper="Te llamaremos a este número. Con él ingresarás a Arku Pro."
          />
        </Section>

        <Section title="Tu trabajo">
          <Question label="¿En qué sectores puedes trabajar?" error={errors.coverageZoneIds}>
            {zones.map((z) => (
              <ChoiceChip key={z.id} multiple label={z.name} selected={form.coverageZoneIds.includes(z.id)} onPress={() => toggle('coverageZoneIds', z.id)} />
            ))}
          </Question>
          <TextField label="Años de experiencia en jardinería" value={years} onChangeText={(v) => setYears(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" maxLength={2} placeholder="Por ejemplo: 3" error={errors.yearsExperience} />
          <Question label="¿Qué sabes hacer?" error={errors.skills}>
            {APPLICATION_SKILLS.map((s) => (
              <ChoiceChip key={s} multiple label={s} selected={form.skills.includes(s)} onPress={() => toggle('skills', s)} />
            ))}
          </Question>
          <Question label="¿Tienes herramientas propias?">
            {(Object.keys(TOOLS_ANSWERS) as ToolsAnswer[]).map((k) => (
              <ChoiceChip key={k} label={TOOLS_ANSWERS[k]} selected={form.tools === k} onPress={() => set('tools', k)} />
            ))}
          </Question>
          <Question label="¿Cómo llegas a los trabajos?">
            {(Object.keys(TRANSPORT_ANSWERS) as TransportAnswer[]).map((k) => (
              <ChoiceChip key={k} label={TRANSPORT_ANSWERS[k]} selected={form.transport === k} onPress={() => set('transport', k)} />
            ))}
          </Question>
          <TextField
            label="Cuéntanos de ti (opcional)"
            value={form.about}
            onChangeText={(v) => set('about', v)}
            placeholder="Dónde has trabajado, qué jardines te gustan, quién te puede recomendar."
            multiline
            maxLength={MAX_APPLICATION_ABOUT}
          />
        </Section>

        <Section title="Tus documentos" intro="Los revisamos antes de la entrevista. Solo los ve el equipo de Arku y se guardan de forma privada.">
          {DOCUMENT_ORDER.map((d) => (
            <DocumentUpload key={d} document={d} storageKey={form.documents[d]} invalid={!!errors.documents} onPress={() => addDocument(d)} />
          ))}
          {errors.documents ? (
            <AppText variant="Caption/12" tone="danger">
              {errors.documents}
            </AppText>
          ) : null}
        </Section>

        <Section title="Referencias" intro="Dos personas que conozcan tu trabajo. Las llamaremos antes de activar tu cuenta.">
          {form.references.map((r, i) => (
            <View key={i} style={styles.reference}>
              <AppText variant="Body/16 Strong" tone="primary">
                Referencia {i + 1}
              </AppText>
              <TextField label="Nombre y apellido" value={r.name} onChangeText={(v) => setReference(i, { name: v })} autoComplete="off" />
              <TextField
                label="Celular"
                placeholder="099 123 4567"
                keyboardType="phone-pad"
                value={formatPhone(r.phone)}
                onChangeText={(v) => setReference(i, { phone: v.replace(/\D/g, '').slice(0, 10) })}
              />
              <Question label="¿De dónde te conoce?">
                {(Object.keys(REFERENCE_RELATIONS) as ReferenceRelation[]).map((k) => (
                  <ChoiceChip key={k} label={REFERENCE_RELATIONS[k]} selected={r.relation === k} onPress={() => setReference(i, { relation: k })} />
                ))}
              </Question>
            </View>
          ))}
          {errors.references ? (
            <AppText variant="Caption/12" tone="danger">
              {errors.references}
            </AppText>
          ) : null}
        </Section>

        <View style={styles.consentWrap}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: form.consent }} onPress={() => set('consent', !form.consent)} style={styles.consent}>
            <View style={[styles.box, form.consent && styles.boxOn, !!errors.consent && styles.boxError]}>{form.consent ? <Icon name="check" size={16} color={color['text/on-brand']} /> : null}</View>
            <AppText variant="Body/14" tone="primary" style={styles.flex}>
              Acepto que Arku revise mis antecedentes y llame a mis referencias antes de activar mi cuenta.
            </AppText>
          </Pressable>
          {errors.consent ? (
            <AppText variant="Caption/12" tone="danger">
              {errors.consent}
            </AppText>
          ) : null}
        </View>

        <AppText variant="Caption/12" tone="secondary">
          Si esta vez no sigues con Arku, podrás volver a postular {REAPPLY_DAYS} días después.
        </AppText>

        {error ? <StatusBanner tipo="Error" title="No se pudo enviar" message={error} /> : null}
      </FooterLayout>
    </KeyboardAvoidingView>
  );
}

function Section({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <AppText variant="Title/20" tone="primary" accessibilityRole="header">
          {title}
        </AppText>
        {intro ? (
          <AppText variant="Body/14" tone="secondary">
            {intro}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Question({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <View style={styles.question}>
      <AppText variant="Label/14" tone="primary">
        {label}
      </AppText>
      <View style={styles.chips}>{children}</View>
      {error ? (
        <AppText variant="Caption/12" tone="danger">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  intro: { gap: space.sm },
  section: { gap: space.lg },
  sectionHead: { gap: space.xs },
  reference: { gap: space.md, paddingTop: space.sm },
  question: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  consentWrap: { gap: space.xs },
  consent: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchMin },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: color['border/default'],
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color['bg/surface'],
  },
  boxOn: { backgroundColor: color['action/primary'], borderColor: color['action/primary'] },
  boxError: { borderColor: color['border/danger'] },
});
