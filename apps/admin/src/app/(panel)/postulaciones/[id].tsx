import {
  REAPPLY_DAYS,
  APPLICATION_DOCUMENTS,
  APPLICATION_STATUS,
  approvalBlockers,
  DOCUMENT_ORDER,
  ecuadorClock,
  INTERVIEW_PLACES,
  isOpenApplication,
  REFERENCE_RELATIONS,
  TOOLS_ANSWERS,
  TRANSPORT_ANSWERS,
  type InterviewPlace,
  type ProviderApplication,
} from '@arku/domain';
import { color, radius, space } from '@arku/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, ChoiceChip, ConfirmDialog, DayChip, DemoDocumentPhoto, Icon, LoadingSkeleton, PrimaryButton, SecondaryButton, serviceDay, shortDate, StatusBanner, TextField, Toast } from '@arku/app-ui';
import { ActivityCard } from '../../../components/ActivityList';
import { Card, Field, Page } from '../../../components/ui';
import { useAdmin } from '../../../services';

const TIMES = ['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00'];

function nextDays(today: string, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

/** A10 · Una postulación: datos, documentos, referencias, entrevista, nota interna y decisión. */
export default function Postulacion() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { admin, allowed } = useAdmin();
  const today = ecuadorClock(new Date()).date;
  const [app, setApp] = useState<ProviderApplication>();
  const [loadError, setLoadError] = useState(false);
  const [date, setDate] = useState<string>();
  const [time, setTime] = useState<string>();
  const [place, setPlace] = useState<InterviewPlace>('office');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'interview' | 'note' | 'approve' | 'decline' | 'documents' | `reference-${number}`>();
  const [refNotes, setRefNotes] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<string>();
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    admin.getApplication(id).then(
      (a) => {
        setApp(a);
        setNote(a.note ?? '');
        setRefNotes((a.references ?? []).map((r) => r.note ?? ''));
        if (a.interview) {
          setDate(a.interview.date);
          setTime(a.interview.time);
          setPlace(a.interview.place);
        }
      },
      () => setLoadError(true),
    );
  }, [admin, id]);

  if (!app) {
    return <Page title="Postulación">{loadError ? <StatusBanner tipo="Error" title="No se pudo cargar" message="No encontramos esta postulación." /> : <LoadingSkeleton count={3} />}</Page>;
  }

  const open = isOpenApplication(app);
  const blockers = approvalBlockers(app);
  const decide = allowed('decideApplication');
  const references = app.references ?? [];
  const run = async (kind: NonNullable<typeof busy>, action: () => Promise<ProviderApplication | void>, done: string) => {
    setBusy(kind);
    setError(undefined);
    try {
      const saved = await action();
      if (saved) setApp(saved);
      setToast(done);
      setTimeout(() => setToast(undefined), 4000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(undefined);
    }
  };

  const approve = async () => {
    setBusy('approve');
    setError(undefined);
    try {
      const pro = await admin.approveApplication(app.id);
      router.push(`/profesionales/${pro.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo aprobar.');
      setBusy(undefined);
    }
  };

  return (
    <Page
      title={`${app.firstName} ${app.lastName}`}
      subtitle={`Postuló el ${shortDate(app.createdAt)} desde Arku Pro.`}
      action={<SecondaryButton tipo="Texto" label="Volver a postulaciones" onPress={() => router.navigate('/postulaciones')} />}
    >
      <View style={styles.chipRow}>
        <Chip label={APPLICATION_STATUS[app.status]} tone={app.status === 'received' ? 'acento' : app.status === 'declined' ? 'neutro' : 'marca'} />
      </View>

      <Card title="Datos">
        <View style={styles.grid}>
          <View style={styles.cell}>
            <Field label="Celular" value={app.phone.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')} />
          </View>
          <View style={styles.cell}>
            <Field label="Cédula" value={app.cedula} />
          </View>
          <View style={styles.cell}>
            <Field label="Sectores" value={app.coverageZoneIds.map((z) => admin.zoneName(z)).join(' y ')} />
          </View>
          <View style={styles.cell}>
            <Field label="Experiencia" value={`${app.yearsExperience} ${app.yearsExperience === 1 ? 'año' : 'años'}`} />
          </View>
          <View style={styles.cell}>
            <Field label="Herramientas propias" value={TOOLS_ANSWERS[app.tools]} />
          </View>
          <View style={styles.cell}>
            <Field label="Cómo llega" value={TRANSPORT_ANSWERS[app.transport]} />
          </View>
        </View>
        <Field label="Sabe hacer" value={app.skills.join(', ')} />
        {app.about ? <Field label="Sobre él o ella" value={app.about} /> : null}
      </Card>

      <Card title="Documentos">
        <AppText variant="Body/14" tone="secondary">
          Mira que la cara de la foto y la de la cédula sean la misma persona, que el nombre y el número coincidan, y que el certificado no tenga antecedentes.
        </AppText>
        <View style={styles.docs}>
          {DOCUMENT_ORDER.map((d) => {
            const key = app.documents?.[d];
            return (
              <View key={d} style={styles.doc}>
                <View style={styles.docPhoto}>
                  {key?.startsWith('demo/doc-') ? (
                    <DemoDocumentPhoto document={d} />
                  ) : (
                    <AppText variant="Caption/12" tone="secondary" style={styles.center}>
                      {key ? 'Foto privada' : 'Falta la foto'}
                    </AppText>
                  )}
                </View>
                <AppText variant="Label/14" tone="primary">
                  {APPLICATION_DOCUMENTS[d].teamLabel ?? APPLICATION_DOCUMENTS[d].label}
                </AppText>
              </View>
            );
          })}
        </View>
        {open ? (
          <View style={styles.chipRow}>
            <ChoiceChip
              multiple
              label={app.documentsReviewedBy ? `Revisadas por ${app.documentsReviewedBy}` : 'Revisé las fotos y coinciden'}
              selected={!!app.documentsReviewedBy}
              onPress={() => run('documents', () => admin.setDocumentsReviewed(app.id, !app.documentsReviewedBy), app.documentsReviewedBy ? 'Revisión quitada.' : 'Fotos revisadas.')}
            />
          </View>
        ) : app.documentsReviewedBy ? (
          <AppText variant="Caption/12" tone="secondary">
            Revisadas por {app.documentsReviewedBy}.
          </AppText>
        ) : null}
      </Card>

      <Card title="Referencias">
        {references.length ? (
          references.map((r, i) => (
            <View key={i} style={[styles.reference, i > 0 && styles.referenceLine]}>
              <View style={styles.referenceHead}>
                <View style={styles.flex}>
                  <AppText variant="Body/16 Strong" tone="primary">
                    {r.name}
                  </AppText>
                  <AppText variant="Caption/12" tone="secondary">
                    {r.phone.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')} · {REFERENCE_RELATIONS[r.relation]}
                  </AppText>
                </View>
                {r.called ? (
                  <View style={styles.called}>
                    <Icon name="check" size={16} color={color['text/success']} />
                    <AppText variant="Caption/12" tone="success">
                      Llamada{r.calledBy ? ` por ${r.calledBy}` : ''}
                      {r.calledAt ? `, ${shortDate(r.calledAt)}` : ''}
                    </AppText>
                  </View>
                ) : (
                  <Chip label="Por llamar" tone="acento" />
                )}
              </View>
              {open ? (
                <>
                  <TextField
                    label="Qué dijo"
                    value={refNotes[i] ?? ''}
                    onChangeText={(v) => setRefNotes((n) => Object.assign([...n], { [i]: v }))}
                    multiline
                    maxLength={300}
                    placeholder="Por ejemplo: trabajó en su casa dos años, puntual y cuidadoso."
                  />
                  <View style={styles.actions}>
                    <View style={styles.button}>
                      <SecondaryButton
                        label={busy === `reference-${i}` ? 'Guardando…' : r.called ? 'Guardar lo que dijo' : 'Ya la llamé'}
                        disabled={!!busy}
                        onPress={() => run(`reference-${i}`, () => admin.saveReference(app.id, i, { called: true, note: refNotes[i] }), 'Referencia guardada.')}
                      />
                    </View>
                    {r.called ? (
                      <SecondaryButton tipo="Texto" label="Aún no la llamé" disabled={!!busy} onPress={() => run(`reference-${i}`, () => admin.saveReference(app.id, i, { called: false, note: refNotes[i] }), 'Referencia marcada por llamar.')} />
                    ) : null}
                  </View>
                </>
              ) : r.note ? (
                <AppText variant="Body/14" tone="body">
                  {r.note}
                </AppText>
              ) : null}
            </View>
          ))
        ) : (
          <AppText variant="Body/14" tone="secondary">
            Postuló antes de que pidiéramos referencias. Pídele dos en la entrevista.
          </AppText>
        )}
      </Card>

      {open ? (
        <Card title={app.status === 'interview' ? 'Entrevista agendada' : 'Agendar entrevista'}>
          {app.interview ? (
            <AppText tone="primary">
              {serviceDay(app.interview.date, today)}, {app.interview.time} · {INTERVIEW_PLACES[app.interview.place]}
            </AppText>
          ) : (
            <AppText variant="Body/14" tone="secondary">
              Llámalo, acuerden día y hora, y guárdalo aquí. Al intentar ingresar a Arku Pro con su celular, verá la cita.
            </AppText>
          )}
          <AppText variant="Label/14" tone="body">
            Día
          </AppText>
          <View style={styles.chips}>
            {nextDays(today, 10).map((d) => (
              <DayChip key={d} date={d} today={today} selected={date === d} onPress={() => setDate(d)} />
            ))}
          </View>
          <AppText variant="Label/14" tone="body">
            Hora
          </AppText>
          <View style={styles.chips}>
            {TIMES.map((t) => (
              <ChoiceChip key={t} label={t} selected={time === t} onPress={() => setTime(t)} />
            ))}
          </View>
          <AppText variant="Label/14" tone="body">
            Dónde
          </AppText>
          <View style={styles.chips}>
            {(Object.keys(INTERVIEW_PLACES) as InterviewPlace[]).map((p) => (
              <ChoiceChip key={p} label={INTERVIEW_PLACES[p]} selected={place === p} onPress={() => setPlace(p)} />
            ))}
          </View>
          <View style={styles.button}>
            <PrimaryButton
              label={app.interview ? 'Guardar cambio de entrevista' : 'Agendar entrevista'}
              loading={busy === 'interview'}
              disabled={!!busy || !date || !time}
              onPress={() => run('interview', () => admin.scheduleInterview(app.id, { date: date!, time: time!, place }), 'Entrevista guardada.')}
            />
          </View>
        </Card>
      ) : null}

      <Card title="Nota interna">
        <TextField label="Cómo fue la llamada o la entrevista" value={note} onChangeText={setNote} multiline maxLength={300} helper="Solo la ve el equipo de Arku." />
        <View style={styles.button}>
          <SecondaryButton label={busy === 'note' ? 'Guardando…' : 'Guardar nota'} disabled={!!busy} onPress={() => run('note', () => admin.saveApplicationNote(app.id, note), 'Nota guardada.')} />
        </View>
      </Card>

      {open ? (
        <Card title="Decisión">
          <AppText variant="Body/14" tone="secondary">
            Al aprobar, creamos su cuenta de Arku Pro sin activar. En su ficha completas las seis comprobaciones de la verificación presencial y lo activas.
          </AppText>
          {blockers.length ? (
            <View style={styles.blockers}>
              <AppText variant="Label/14" tone="primary">
                Antes de aprobar
              </AppText>
              {blockers.map((b) => (
                <View key={b} style={styles.blocker}>
                  <Icon name="clock" size={16} color={color['text/secondary']} />
                  <AppText variant="Body/14" tone="body" style={styles.flex}>
                    {b}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}
          {decide ? (
            <View style={styles.actions}>
              <View style={styles.button}>
                <PrimaryButton label="Aprobar y crear su cuenta" loading={busy === 'approve'} disabled={!!busy || blockers.length > 0} onPress={approve} />
              </View>
              <View style={styles.button}>
                <SecondaryButton tipo="Texto" label="No seguir con esta postulación" disabled={!!busy} onPress={() => setAsking(true)} />
              </View>
            </View>
          ) : (
            <AppText variant="Caption/12" tone="secondary">
              Para aprobar o cerrar la postulación, entra al panel con tu cuenta.
            </AppText>
          )}
        </Card>
      ) : app.providerId ? (
        <Card title="Aprobado">
          <AppText variant="Body/14" tone="secondary">
            Ya tiene cuenta de Arku Pro. Completa su verificación y actívalo desde su ficha.
          </AppText>
          {app.decidedBy ? (
            <AppText variant="Caption/12" tone="secondary">
              Aprobó {app.decidedBy}.
            </AppText>
          ) : null}
          <View style={styles.button}>
            <SecondaryButton label="Ver ficha del profesional" onPress={() => router.push(`/profesionales/${app.providerId}`)} />
          </View>
        </Card>
      ) : null}

      {error ? <StatusBanner tipo="Error" title="No se pudo guardar" message={error} /> : null}

      <ActivityCard kind="application" id={app.id} />

      <ConfirmDialog
        visible={asking}
        title="¿No seguir con esta postulación?"
        message={`${app.firstName} podrá volver a postular en ${REAPPLY_DAYS} días. Avísale por teléfono.`}
        confirmLabel="Volver"
        onConfirm={() => setAsking(false)}
        destructiveLabel="Sí, no seguir"
        onDestructive={() => {
          setAsking(false);
          run('decline', () => admin.declineApplication(app.id), 'Postulación cerrada.');
        }}
      />
      {toast ? <Toast icon="check" message={toast} bottom={32} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  cell: { flexGrow: 1, flexBasis: 240 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  button: { minWidth: 240, alignSelf: 'flex-start' },
  flex: { flex: 1 },
  center: { textAlign: 'center', padding: space.sm },
  docs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  doc: { flexGrow: 1, flexBasis: 160, maxWidth: 240, gap: space.xs },
  docPhoto: { height: 120, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color['bg/subtle'] },
  reference: { gap: space.md },
  referenceLine: { paddingTop: space.lg, borderTopWidth: 1, borderTopColor: color['border/default'] },
  referenceHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  called: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  blockers: { gap: space.sm },
  blocker: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
