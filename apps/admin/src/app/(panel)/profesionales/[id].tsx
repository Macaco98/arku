import { VERIFICATION_CHECKS, VERIFICATION_ORDER, WINDOW_INFO, type ServiceWindow, type VerificationCheck } from '@arku/domain';
import { space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, ChoiceChip, ConfirmDialog, LoadingSkeleton, PrimaryButton, SecondaryButton, StatusBanner, TextField, Toast } from '@arku/app-ui';
import { ActivityCard } from '../../../components/ActivityList';
import { PayoutAccountCard } from '../../../components/PayoutAccountCard';
import { Card, money, Page } from '../../../components/ui';
import { useAdmin } from '../../../services';

const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

interface Form {
  firstName: string;
  lastName: string;
  phone: string;
  bio: string;
  years: string;
  zones: string[];
  days: number[];
  windows: ServiceWindow[];
  verified: boolean;
  active: boolean;
  checks: VerificationCheck[];
  idLast4: string;
  vehicle: string;
}

const EMPTY: Form = { firstName: '', lastName: '', phone: '', bio: '', years: '', zones: [], days: [1, 2, 3, 4, 5], windows: ['manana', 'tarde'], verified: false, active: false, checks: [], idLast4: '', vehicle: '' };

/** A06 · Alta o edición de un profesional. */
export default function Profesional() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'nuevo';
  const router = useRouter();
  const { admin, allowed } = useAdmin();
  const [form, setForm] = useState<Form | undefined>(isNew ? EMPTY : undefined);
  const [stats, setStats] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [toast, setToast] = useState<string>();

  useEffect(() => {
    if (isNew) return;
    admin.getProvider(id).then(
      ({ provider: p, rating, monthJobs, monthPayCents, upcomingJobs }) => {
        setForm({ firstName: p.firstName, lastName: p.lastName, phone: p.phone ?? '', bio: p.bio, years: String(p.yearsExperience), zones: p.coverageZoneIds, days: p.workDays, windows: p.windows, verified: !!p.verifiedAt, active: p.active, checks: p.verification ?? [], idLast4: p.idLast4 ?? '', vehicle: p.vehicle ?? '' });
        setStats(`${rating.count ? `${rating.average.toFixed(1).replace('.', ',')} ★ en ${rating.count} reseñas` : 'Sin reseñas todavía'} · ${upcomingJobs} por hacer · este mes ${monthJobs} ${monthJobs === 1 ? 'jardín' : 'jardines'}, recibe ${money(monthPayCents)}`);
      },
      () => setError('No encontramos a este profesional.'),
    );
  }, [admin, id, isNew]);

  if (!form) {
    return <Page title="Profesional">{error ? <StatusBanner tipo="Error" title="No se pudo cargar" message={error} /> : <LoadingSkeleton count={3} />}</Page>;
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm({ ...form, [k]: v });
    setError(undefined);
  };
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const saved = await admin.saveProvider({
        id: isNew ? undefined : id,
        firstName: form.firstName,
        lastName: form.lastName,
        phone: form.phone,
        bio: form.bio,
        yearsExperience: Number(form.years || '0'),
        coverageZoneIds: form.zones,
        workDays: form.days,
        windows: form.windows,
        verified: form.verified,
        active: form.active && form.verified,
        verification: form.checks,
        idLast4: form.idLast4,
        vehicle: form.vehicle,
      });
      if (isNew) router.replace(`/profesionales/${saved.id}`);
      setToast(isNew ? `Agregamos a ${saved.firstName}.` : 'Cambios guardados.');
      setTimeout(() => setToast(undefined), 4000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page
      title={isNew ? 'Agregar profesional' : `${form.firstName} ${form.lastName}`}
      subtitle={isNew ? 'Con su celular entra a Arku Pro, cuando esté activo y verificado.' : stats}
      action={<SecondaryButton tipo="Texto" label="Volver a profesionales" onPress={() => router.navigate('/profesionales')} />}
    >
      <Card title="Datos">
        <View style={styles.grid}>
          <View style={styles.cell}>
            <TextField label="Nombre" value={form.firstName} onChangeText={(v) => set('firstName', v)} autoComplete="off" />
          </View>
          <View style={styles.cell}>
            <TextField label="Apellido" value={form.lastName} onChangeText={(v) => set('lastName', v)} autoComplete="off" />
          </View>
          <View style={styles.cell}>
            <TextField label="Celular" placeholder="09XXXXXXXX" keyboardType="phone-pad" value={form.phone} onChangeText={(v) => set('phone', v.replace(/[^\d ]/g, '').slice(0, 12))} helper="Con este número entra a Arku Pro. El cliente nunca lo ve." />
          </View>
          <View style={styles.cell}>
            <TextField label="Años de experiencia" keyboardType="number-pad" value={form.years} onChangeText={(v) => set('years', v.replace(/\D/g, '').slice(0, 2))} />
          </View>
          <View style={styles.cell}>
            <TextField label="Cédula: últimos 4 dígitos" keyboardType="number-pad" value={form.idLast4} onChangeText={(v) => set('idLast4', v.replace(/\D/g, '').slice(0, 4))} helper="Los ve quien abre la puerta, para reconocerlo." />
          </View>
          <View style={styles.cell}>
            <TextField label="Vehículo" placeholder="Ej.: Camioneta blanca · PBX-1234" value={form.vehicle} onChangeText={(v) => set('vehicle', v.slice(0, 60))} helper="Opcional. Ayuda al guardia a reconocerlo." />
          </View>
        </View>
        <TextField label="Presentación (la ve el cliente)" placeholder="Ej.: Jardinero en Cumbayá desde 2016, especialista en poda." value={form.bio} onChangeText={(v) => set('bio', v)} multiline maxLength={300} />
      </Card>

      <Card title="Dónde y cuándo trabaja">
        <AppText variant="Label/14" tone="body">
          Zonas
        </AppText>
        <View style={styles.chips}>
          {admin.listZones().map((z) => (
            <ChoiceChip key={z.id} label={z.name} selected={form.zones.includes(z.id)} onPress={() => set('zones', toggle(form.zones, z.id))} />
          ))}
        </View>
        <AppText variant="Label/14" tone="body">
          Días
        </AppText>
        <View style={styles.chips}>
          {ORDER.map((d) => (
            <ChoiceChip key={d} label={DAYS[d]!} selected={form.days.includes(d)} onPress={() => set('days', toggle(form.days, d))} />
          ))}
        </View>
        <AppText variant="Label/14" tone="body">
          Franjas
        </AppText>
        <View style={styles.chips}>
          {(['manana', 'tarde'] as const).map((w) => (
            <ChoiceChip key={w} label={`${WINDOW_INFO[w].label} · ${WINDOW_INFO[w].hours}`} selected={form.windows.includes(w)} onPress={() => set('windows', toggle(form.windows, w))} />
          ))}
        </View>
        <AppText variant="Caption/12" tone="secondary">
          El profesional también puede cambiar sus días y bloquear fechas desde Arku Pro.
        </AppText>
      </Card>

      <Card title="Verificación presencial">
        <View style={styles.chips}>
          {VERIFICATION_ORDER.map((c) => (
            <ChoiceChip
              key={c}
              label={VERIFICATION_CHECKS[c]}
              selected={form.checks.includes(c)}
              onPress={() => {
                const checks = toggle(form.checks, c);
                // Si falta una comprobación, deja de estar verificado y activo.
                const complete = VERIFICATION_ORDER.every((x) => checks.includes(x));
                setForm({ ...form, checks, verified: complete && form.verified, active: complete && form.active });
              }}
            />
          ))}
        </View>
        <AppText variant="Caption/12" tone="secondary">
          Marca lo que ya revisaste en persona. El cliente ve esta lista en el perfil. Con las cinco, puedes marcarlo como verificado.
        </AppText>
      </Card>

      <Card title="Acceso a Arku Pro">
        {!allowed('verifyProvider') ? (
          <AppText variant="Body/14" tone="primary">
            {form.verified ? 'Verificado por Arku' : 'Sin verificar'} · {form.active && form.verified ? 'Activo' : 'Sin activar'}. Para verificarlo o activarlo, entra al panel con tu cuenta.
          </AppText>
        ) : (
          <View style={styles.chips}>
            <ChoiceChip
              label="Verificado por Arku"
              selected={form.verified}
              onPress={() =>
                !form.verified && !VERIFICATION_ORDER.every((c) => form.checks.includes(c))
                  ? setError('Completa las cinco comprobaciones de la verificación presencial antes de marcarlo como verificado.')
                  : setForm({ ...form, verified: !form.verified, active: form.verified ? false : form.active })
              }
            />
            <ChoiceChip label="Activo" selected={form.active && form.verified} onPress={() => (!form.verified ? setError('Primero márcalo como verificado: hiciste la visita y revisaste sus documentos.') : form.active && !isNew ? setConfirmOff(true) : set('active', !form.active))} />
          </View>
        )}
        <AppText variant="Caption/12" tone="secondary">
          Verificado: cumplió la revisión presencial de Arku. Activo: puede entrar a Arku Pro y recibir ofertas. Para desactivarlo no debe tener trabajos pendientes.
        </AppText>
      </Card>

      {/* Junto al botón: el formulario es largo y un aviso arriba quedaría fuera de la vista. */}
      {error ? <StatusBanner tipo="Error" title="Revisa los datos" message={error} /> : null}
      <View style={styles.save}>
        <PrimaryButton label={isNew ? 'Agregar profesional' : 'Guardar cambios'} loading={saving} disabled={saving} onPress={save} />
      </View>

      {/* Se guarda aparte; al cambiarla se confirma y el profesional recibe un aviso. */}
      {!isNew ? (
        <PayoutAccountCard
          providerId={id}
          firstName={form.firstName}
          idLast4={form.idLast4 || undefined}
          onSaved={(m) => {
            setToast(m);
            setTimeout(() => setToast(undefined), 4000);
          }}
        />
      ) : null}
      {!isNew ? <ActivityCard kind="provider" id={id} /> : null}

      <ConfirmDialog
        visible={confirmOff}
        title={`¿Desactivar a ${form.firstName}?`}
        message="No podrá entrar a Arku Pro ni recibir ofertas hasta que lo vuelvas a activar. Se aplica al guardar."
        confirmLabel="Mantener activo"
        onConfirm={() => setConfirmOff(false)}
        destructiveLabel="Desactivar"
        onDestructive={() => {
          setConfirmOff(false);
          set('active', false);
        }}
      />
      {toast ? <Toast icon="check" message={toast} bottom={32} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cell: { flexBasis: 240, flexGrow: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  save: { maxWidth: 320 },
});
