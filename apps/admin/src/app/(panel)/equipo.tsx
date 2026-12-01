import { TEAM_ROLES, type TeamMember, type TeamRole } from '@arku/domain';
import { space } from '@arku/ui';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, ChoiceChip, ConfirmDialog, EmptyState, LoadingSkeleton, PrimaryButton, SecondaryButton, StatusBanner, TextField, Toast } from '@arku/app-ui';
import { Card, ListRow, Page } from '../../components/ui';
import { useAdmin, useLive } from '../../services';

const formatPhone = (v: string) => [v.slice(0, 3), v.slice(3, 6), v.slice(6)].filter(Boolean).join(' ');

interface Form {
  id?: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: TeamRole;
}
const EMPTY: Form = { firstName: '', lastName: '', phone: '', role: 'operator' };

/** A11 · Equipo: quién entra al panel y qué puede hacer. Solo un administrador lo cambia. */
export default function Equipo() {
  const { admin, member, allowed } = useAdmin();
  const { data, error: loadError, refresh } = useLive(useCallback(() => admin.listTeam(), [admin]));
  const manage = allowed('manageTeam');
  const [form, setForm] = useState<Form>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const [removing, setRemoving] = useState<TeamMember>();

  const done = (message: string) => {
    refresh();
    setToast(message);
    setTimeout(() => setToast(undefined), 4000);
  };

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      setForm(undefined);
      done(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="Equipo"
      subtitle="Cada persona entra al panel con su celular. Lo que puede hacer depende de su rol."
      action={manage && !form ? <PrimaryButton label="Agregar persona" onPress={() => setForm(EMPTY)} /> : undefined}
    >
      <View style={styles.roles}>
        {(Object.keys(TEAM_ROLES) as TeamRole[]).map((r) => (
          <Card key={r} title={TEAM_ROLES[r].label} half>
            <AppText variant="Body/14" tone="secondary">
              {TEAM_ROLES[r].summary}
            </AppText>
          </Card>
        ))}
      </View>

      {form ? (
        <Card title={form.id ? `Editar a ${form.firstName}` : 'Agregar persona'}>
          <View style={styles.grid}>
            <View style={styles.cell}>
              <TextField label="Nombre" value={form.firstName} onChangeText={(v) => setForm({ ...form, firstName: v })} />
            </View>
            <View style={styles.cell}>
              <TextField label="Apellido" value={form.lastName} onChangeText={(v) => setForm({ ...form, lastName: v })} />
            </View>
            <View style={styles.cell}>
              <TextField
                label="Celular"
                placeholder="099 123 4567"
                keyboardType="phone-pad"
                value={formatPhone(form.phone)}
                onChangeText={(v) => setForm({ ...form, phone: v.replace(/\D/g, '').slice(0, 10) })}
                helper="Con este número entra al panel."
              />
            </View>
          </View>
          <AppText variant="Label/14" tone="body">
            Rol
          </AppText>
          <View style={styles.chips}>
            {(Object.keys(TEAM_ROLES) as TeamRole[]).map((r) => (
              <ChoiceChip key={r} label={TEAM_ROLES[r].label} selected={form.role === r} onPress={() => setForm({ ...form, role: r })} />
            ))}
          </View>
          {error ? <StatusBanner tipo="Error" title="Revisa los datos" message={error} /> : null}
          <View style={styles.actions}>
            <View style={styles.button}>
              <PrimaryButton label={form.id ? 'Guardar cambios' : 'Agregar persona'} loading={busy} disabled={busy} onPress={() => run(() => admin.saveTeamMember(form), form.id ? 'Cambios guardados.' : 'Persona agregada. Ya puede entrar con su celular.')} />
            </View>
            <SecondaryButton
              tipo="Texto"
              label="Cancelar"
              disabled={busy}
              onPress={() => {
                setForm(undefined);
                setError(undefined);
              }}
            />
          </View>
        </Card>
      ) : null}

      {loadError && !data ? (
        <EmptyState tone="peligro" icon="alert" title="No pudimos cargar el equipo" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar" onAction={refresh} />
      ) : !data ? (
        <LoadingSkeleton count={2} />
      ) : (
        <Card title="Personas">
          {data.map((m, i) => (
            <ListRow
              key={m.id}
              title={`${m.firstName} ${m.lastName}${m.id === member?.id ? ' (tú)' : ''}`}
              detail={`${formatPhone(m.phone)} · ${TEAM_ROLES[m.role].label}`}
              last={i === data.length - 1}
              right={
                <View style={styles.rowRight}>
                  <View style={styles.center}>
                    <Chip label={m.active ? 'Con acceso' : 'Sin acceso'} tone={m.active ? 'marca' : 'neutro'} />
                  </View>
                  {manage ? (
                    <>
                      <SecondaryButton tipo="Texto" label="Editar" disabled={busy} onPress={() => setForm({ id: m.id, firstName: m.firstName, lastName: m.lastName, phone: m.phone, role: m.role })} />
                      {m.id !== member?.id ? (
                        <SecondaryButton
                          tipo="Texto"
                          label={m.active ? 'Quitar acceso' : 'Dar acceso'}
                          disabled={busy}
                          onPress={() => (m.active ? setRemoving(m) : run(() => admin.setTeamMemberActive(m.id, true), `${m.firstName} ya puede entrar.`))}
                        />
                      ) : null}
                    </>
                  ) : null}
                </View>
              }
            />
          ))}
        </Card>
      )}

      {!manage ? (
        <AppText variant="Caption/12" tone="secondary">
          Solo un administrador puede agregar personas o cambiar su rol.
        </AppText>
      ) : null}
      {error && !form ? <StatusBanner tipo="Error" title="No se pudo guardar" message={error} /> : null}

      <ConfirmDialog
        visible={!!removing}
        title={`¿Quitarle el acceso a ${removing?.firstName ?? ''}?`}
        message="Ya no podrá entrar al panel. Lo que hizo queda guardado con su nombre."
        confirmLabel="Volver"
        onConfirm={() => setRemoving(undefined)}
        destructiveLabel="Quitar acceso"
        onDestructive={() => {
          const m = removing!;
          setRemoving(undefined);
          run(() => admin.setTeamMemberActive(m.id, false), `${m.firstName} ya no tiene acceso.`);
        }}
      />
      {toast ? <Toast icon="check" message={toast} bottom={32} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  cell: { flexGrow: 1, flexBasis: 240 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  button: { minWidth: 240, alignSelf: 'flex-start' },
  center: { justifyContent: 'center' },
  rowRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: space.sm },
});
