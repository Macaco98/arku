import { describe, expect, it } from 'vitest';
import {
  AdminService,
  applicationErrors,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  DEMO_TEAM,
  FixtureCoverageService,
  GardenService,
  isStorageKey,
  MemoryStorage,
  NotActivatedError,
  PermissionError,
  referencesError,
  seedDemoProviders,
  seedDemoTeam,
  VERIFICATION_ORDER,
  type ApplicationInput,
} from '../src';

// Postulaciones a Arku Pro (Bernardo, 2026-12-01). Lunes 30 de noviembre de 2026, 9:00 en Ecuador.
const START = '2026-11-30T14:00:00.000Z';
const DAY = 86_400_000;

const INPUT: ApplicationInput = {
  firstName: 'Mateo',
  lastName: 'Guerrero',
  cedula: '1712345675',
  phone: '099 888 7766',
  coverageZoneIds: ['zone-cumbaya'],
  yearsExperience: 4,
  skills: ['Corte de césped', 'Poda'],
  tools: 'all',
  transport: 'motorcycle',
  about: 'Trabajé 4 años en jardines de Cumbayá.',
  consent: true,
  documents: { cedulaFront: 'postulaciones/cedula-frente.jpg', cedulaBack: 'postulaciones/cedula-reverso.jpg', selfie: 'postulaciones/cara.jpg', background: 'postulaciones/antecedentes.jpg' },
  references: [
    { name: 'Rosa Herrera', phone: '0991112233', relation: 'client' },
    { name: 'Jorge Salazar', phone: '0994445566', relation: 'employer' },
  ],
};
const [ADMIN, OPERATOR] = DEMO_TEAM as [(typeof DEMO_TEAM)[number], (typeof DEMO_TEAM)[number]];

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardenRepos = createDevRepositories(storage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  await seedDemoTeam(repos);
  const bookings = new BookingService({ repos, gardens, ...deps });
  const panel = new AdminService({ gardens: gardenRepos, bookingRepos: repos, bookings, ...deps });
  return { admin: panel.withActor(ADMIN), operator: panel.withActor(OPERATOR), panel, bookings, advance: (ms: number) => (clock += ms) };
}

async function signInError(bookings: BookingService, phone: string) {
  const error = await bookings.signInProvider(phone).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(NotActivatedError);
  return error as NotActivatedError;
}

describe('postulaciones a Arku Pro', () => {
  it('valida cada campo del formulario', () => {
    const errors = applicationErrors({ ...INPUT, firstName: '', cedula: '1712345670', phone: '12', coverageZoneIds: [], skills: [], consent: false }, ['zone-cumbaya']);
    expect(Object.keys(errors).sort()).toEqual(['cedula', 'consent', 'coverageZoneIds', 'firstName', 'phone', 'skills']);
    expect(applicationErrors(INPUT, ['zone-cumbaya'])).toEqual({});
    const docs = applicationErrors({ ...INPUT, documents: { ...INPUT.documents, selfie: undefined, background: 'https://ejemplo.com/a.jpg' } }, ['zone-cumbaya']);
    expect(docs.documents).toBe('Falta: foto de tu cara, certificado de antecedentes penales.');
  });

  it('las fotos se guardan como claves privadas, nunca como URLs', () => {
    expect(isStorageKey('postulaciones/cara.jpg')).toBe(true);
    expect(isStorageKey('https://ejemplo.com/cara.jpg')).toBe(false);
    expect(isStorageKey('cara.jpg')).toBe(false);
    expect(isStorageKey(undefined)).toBe(false);
  });

  it('pide dos referencias distintas, con celular válido y que no sean quien postula', () => {
    const [r1, r2] = INPUT.references as [ApplicationInput['references'][number], ApplicationInput['references'][number]];
    expect(referencesError(INPUT.references, INPUT.phone)).toBeUndefined();
    expect(referencesError([r1], INPUT.phone)).toContain('Agrega 2');
    expect(referencesError([r1, { ...r2, name: 'Jo' }], INPUT.phone)).toContain('nombre');
    expect(referencesError([r1, { ...r2, phone: '12345' }], INPUT.phone)).toContain('10 dígitos');
    expect(referencesError([r1, { ...r2, phone: r1.phone }], INPUT.phone)).toContain('distintos');
    expect(referencesError([r1, { ...r2, phone: '0998887766' }], INPUT.phone)).toContain('tu mismo celular');
  });

  it('recibe la postulación, no acepta duplicados y avisa el estado al intentar ingresar', async () => {
    const { bookings } = await setup();
    expect((await signInError(bookings, '0998887766')).reason).toBe('unknown');
    const a = await bookings.applyToWork(INPUT);
    expect(a).toMatchObject({ status: 'received', phone: '0998887766', cedula: '1712345675' });
    await expect(bookings.applyToWork({ ...INPUT, phone: '0998887700' })).rejects.toThrow('Ya recibimos');
    await expect(bookings.applyToWork({ ...INPUT, phone: '0990000001', cedula: '1710034065' })).rejects.toThrow('ya está registrado');
    const error = await signInError(bookings, '0998887766');
    expect(error.reason).toBe('applied');
    expect(error.message).toContain('te llamará');
  });

  it('entrevista, aprobación y acceso solo después de la verificación', async () => {
    const { admin, bookings } = await setup();
    const a = await bookings.applyToWork(INPUT);
    expect((await admin.overview()).newApplications).toBe(1);
    await expect(admin.approveApplication(a.id)).rejects.toThrow('entrevista');
    await expect(admin.scheduleInterview(a.id, { date: '2026-11-29', time: '10:00', place: 'office' })).rejects.toThrow('de hoy en adelante');
    await expect(admin.scheduleInterview(a.id, { date: '2026-12-03', time: '21:00', place: 'office' })).rejects.toThrow('07:00');
    await admin.scheduleInterview(a.id, { date: '2026-12-03', time: '10:00', place: 'office' });
    expect((await admin.overview()).newApplications).toBe(0);
    expect((await signInError(bookings, INPUT.phone)).message).toContain('el 3/12 a las 10:00, en la oficina de arku');

    await expect(admin.approveApplication(a.id)).rejects.toThrow('Revisar las fotos');
    await admin.setDocumentsReviewed(a.id, true);
    await admin.saveReference(a.id, 0, { called: true, note: 'Trabajó en su casa dos años.' });
    await expect(admin.approveApplication(a.id)).rejects.toThrow('Llamar a 1 referencia');
    await admin.saveReference(a.id, 1, { called: true });
    expect((await admin.getApplication(a.id)).references[0]).toMatchObject({ called: true, calledBy: 'Daniela R.', note: 'Trabajó en su casa dos años.' });

    const pro = await admin.approveApplication(a.id);
    expect(pro).toMatchObject({ firstName: 'Mateo', active: false, verifiedAt: undefined, idLast4: '5675', skills: ['Corte de césped', 'Poda'] });
    expect(await admin.getApplication(a.id)).toMatchObject({ status: 'approved', providerId: pro.id, decidedBy: 'Daniela R.', documentsReviewedBy: 'Daniela R.' });
    expect((await signInError(bookings, INPUT.phone)).reason).toBe('pending');
    await expect(admin.declineApplication(a.id)).rejects.toThrow('se cerró');

    await admin.saveProvider({ ...pro, id: pro.id, phone: pro.phone!, verified: true, active: false, verification: [...VERIFICATION_ORDER] });
    await admin.setProviderActive(pro.id, true);
    expect((await bookings.signInProvider(INPUT.phone)).id).toBe(pro.id);
  });

  it('quien no siguió puede volver a postular después de 90 días', async () => {
    const { admin, bookings, advance } = await setup();
    const a = await bookings.applyToWork(INPUT);
    await admin.saveApplicationNote(a.id, 'No tiene experiencia en poda.');
    await admin.declineApplication(a.id);
    expect((await signInError(bookings, INPUT.phone)).reason).toBe('unknown');
    await expect(bookings.applyToWork(INPUT)).rejects.toThrow('90 días');
    advance(91 * DAY);
    expect((await bookings.applyToWork(INPUT)).status).toBe('received');
  });

  it('operación revisa documentos y referencias, pero solo un administrador aprueba y activa', async () => {
    const { admin, operator, panel, bookings } = await setup();
    const a = await bookings.applyToWork(INPUT);
    await operator.scheduleInterview(a.id, { date: '2026-12-03', time: '10:00', place: 'video' });
    await operator.setDocumentsReviewed(a.id, true);
    await operator.saveReference(a.id, 0, { called: true });
    await operator.saveReference(a.id, 1, { called: true });
    await expect(operator.approveApplication(a.id)).rejects.toBeInstanceOf(PermissionError);
    await expect(operator.declineApplication(a.id)).rejects.toThrow('administrador');
    await expect(panel.approveApplication(a.id)).rejects.toBeInstanceOf(PermissionError);
    const pro = await admin.approveApplication(a.id);
    await expect(operator.setProviderActive(pro.id, true)).rejects.toBeInstanceOf(PermissionError);
  });
});

describe('equipo de Arku en el panel', () => {
  it('cada persona entra con su celular; solo las activas', async () => {
    const { admin } = await setup();
    expect((await admin.findTeamMember('099 000 0101')).id).toBe(OPERATOR.id);
    await expect(admin.findTeamMember('0990000999')).rejects.toThrow('no tiene acceso');
    await admin.setTeamMemberActive(OPERATOR.id, false);
    await expect(admin.findTeamMember('0990000101')).rejects.toThrow('no tiene acceso');
  });

  it('un administrador agrega y cambia personas; siempre queda un administrador activo', async () => {
    const { admin, operator } = await setup();
    await expect(operator.saveTeamMember({ firstName: 'Pablo', lastName: 'Mora', phone: '0990000102', role: 'operator' })).rejects.toBeInstanceOf(PermissionError);
    const pablo = await admin.saveTeamMember({ firstName: ' Pablo ', lastName: 'Mora', phone: '099 000 0102', role: 'operator' });
    expect(pablo).toMatchObject({ firstName: 'Pablo', phone: '0990000102', active: true });
    await expect(admin.saveTeamMember({ firstName: 'Otro', lastName: 'Más', phone: '0990000102', role: 'operator' })).rejects.toThrow('ese celular');
    await expect(admin.setTeamMemberActive(ADMIN.id, false)).rejects.toThrow('a ti mismo');
    await expect(admin.saveTeamMember({ ...ADMIN, role: 'operator' })).rejects.toThrow('al menos un administrador');
    await admin.saveTeamMember({ ...pablo, role: 'admin' });
    expect((await admin.saveTeamMember({ ...ADMIN, role: 'operator' })).role).toBe('operator');
  });
});
