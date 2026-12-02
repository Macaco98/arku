import {
  REAPPLY_DAYS,
  APPLICATION_SKILLS,
  applicationErrors,
  BANK_ACCOUNT_TYPES,
  ECUADOR_BANKS,
  FIXTURE_COVERAGE_ZONES,
  HOLDER_ID_TYPES,
  INTERVIEW_DOCUMENTS,
  MAX_APPLICATION_ABOUT,
  TOOLS_ANSWERS,
  TRANSPORT_ANSWERS,
  type ApplicationBankAccount,
  type ApplicationInput,
  type BankAccountType,
  type CoverageZone,
  type HolderIdType,
  type ToolsAnswer,
  type TransportAnswer,
} from '@arku/domain';
import { color, radius, space, touchMin } from '@arku/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, FooterLayout, Icon, InfoList, PrimaryButton, StatusBanner, TextField } from '@arku/app-ui';
import { usePro } from '../services';

/** "0991234567" → "099 123 4567" mientras se escribe. */
function formatPhone(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
}


/**
 * P00 · «Quiero trabajar con Arku» (Bernardo, 2026-12-01). Sin cuenta: deja sus datos y el equipo
 * de Arku lo llama para una entrevista. Solo entra a Arku Pro después de la verificación en persona.
 * Desde el 2026-12-02 no pide cédula, fotos ni referencias (la cédula y los antecedentes se revisan en
 * la entrevista); sí pide la cuenta a la que Arku le pagará.
 */
export default function Postular() {
  const router = useRouter();
  const { bookings } = usePro();
  const [form, setForm] = useState<ApplicationInput>({
    firstName: '',
    lastName: '',
    phone: '',
    coverageZoneIds: [],
    yearsExperience: Number.NaN,
    skills: [],
    tools: 'all',
    transport: 'car',
    about: '',
    bankAccount: { bank: '', holderIdType: 'cedula', type: 'ahorros', number: '' },
    consent: false,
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
  const set = <K extends keyof ApplicationInput>(key: K, value: ApplicationInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError(undefined);
  };
  const setBank = (patch: Partial<ApplicationBankAccount>) => set('bankAccount', { ...form.bankAccount, ...patch });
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
            placeholder="Dónde has trabajado y qué jardines te gustan."
            multiline
            maxLength={MAX_APPLICATION_ABOUT}
          />
        </Section>

        <Section title="Dónde te pagamos" intro="Si te aprobamos, Arku te transfiere a esta cuenta cada trabajo que termines. Debe estar a tu nombre.">
          <Question label="Banco" error={errors.bank}>
            {ECUADOR_BANKS.map((b) => (
              <ChoiceChip key={b} label={b} selected={form.bankAccount.bank === b} onPress={() => setBank({ bank: b })} />
            ))}
          </Question>
          <Question label="¿La cuenta está a tu cédula o a tu RUC?" error={errors.holderIdType}>
            {(Object.keys(HOLDER_ID_TYPES) as HolderIdType[]).map((k) => (
              <ChoiceChip key={k} label={HOLDER_ID_TYPES[k]} selected={form.bankAccount.holderIdType === k} onPress={() => setBank({ holderIdType: k })} />
            ))}
          </Question>
          <Question label="Tipo de cuenta" error={errors.accountType}>
            {(Object.keys(BANK_ACCOUNT_TYPES) as BankAccountType[]).map((k) => (
              <ChoiceChip key={k} label={BANK_ACCOUNT_TYPES[k]} selected={form.bankAccount.type === k} onPress={() => setBank({ type: k })} />
            ))}
          </Question>
          <TextField
            label="Número de cuenta"
            value={form.bankAccount.number}
            onChangeText={(v) => setBank({ number: v.replace(/\D/g, '').slice(0, 20) })}
            keyboardType="number-pad"
            maxLength={20}
            autoComplete="off"
            error={errors.accountNumber}
            helper="Solo números, sin guiones. Solo lo ve el equipo de Arku."
          />
        </Section>

        <InfoList sections={[{ title: 'Para la entrevista, lleva', kind: 'check', items: [...INTERVIEW_DOCUMENTS] }]} note="Los revisamos contigo en persona. No necesitas subir fotos." />

        <View style={styles.consentWrap}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: form.consent }} onPress={() => set('consent', !form.consent)} style={styles.consent}>
            <View style={[styles.box, form.consent && styles.boxOn, !!errors.consent && styles.boxError]}>{form.consent ? <Icon name="check" size={16} color={color['text/on-brand']} /> : null}</View>
            <AppText variant="Body/14" tone="primary" style={styles.flex}>
              Acepto que Arku revise mi cédula y mis antecedentes en la entrevista y, si me aprueban, me pague en esta cuenta.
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
