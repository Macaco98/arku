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
  MemoryStorage,
  NotActivatedError,
  PermissionError,
  seedDemoProviders,
  seedDemoTeam,
  VERIFICATION_ORDER,
  type ApplicationInput,
  payoutAccountErrors,
} from '../src';

// Postulaciones a Arku Pro (Bernardo, 2026-12-01). Lunes 30 de noviembre de 2026, 9:00 en Ecuador.
const START = '2026-11-30T14:00:00.000Z';
const DAY = 86_400_000;

const INPUT: ApplicationInput = {
  firstName: 'Mateo',
  lastName: 'Guerrero',
  phone: '099 888 7766',
  coverageZoneIds: ['zone-cumbaya'],
  yearsExperience: 4,
  skills: ['Corte de césped', 'Poda'],
  tools: 'all',
  transport: 'motorcycle',
  about: 'Trabajé 4 años en jardines de Cumbayá.',
  consent: true,
};
/** Lo que el equipo confirma al aprobar, después de ver los documentos en la entrevista. */
const APPROVAL = { cedula: '1712345675', documentsChecked: true };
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
  it('valida cada campo del formulario, sin cédula, documentos, referencias ni cuenta bancaria', () => {
    const errors = applicationErrors({ ...INPUT, firstName: '', phone: '12', coverageZoneIds: [], skills: [], consent: false }, ['zone-cumbaya']);
    expect(Object.keys(errors).sort()).toEqual(['consent', 'coverageZoneIds', 'firstName', 'phone', 'skills']);
    expect(applicationErrors(INPUT, ['zone-cumbaya'])).toEqual({});
  });

  it('la cuenta a RUC lleva la cédula seguida de 001', () => {
    const account = { bank: 'Produbanco', type: 'corriente' as const, number: '1234567', holderName: 'Mateo Guerrero', holderIdType: 'ruc' as const };
    expect(payoutAccountErrors({ ...account, holderId: '1712345675001' }, '5675')).toEqual({});
    expect(payoutAccountErrors({ ...account, holderId: '1712345675' }).holderId).toContain('13 dígitos');
    expect(payoutAccountErrors({ ...account, holderId: '1712345670001' }).holderId).toContain('13 dígitos');
    expect(payoutAccountErrors({ ...account, holderId: '1710034065001' }, '5675').holderId).toBe('La cuenta debe estar a nombre del profesional. Este RUC no coincide con la suya.');
  });

  it('recibe la postulación, no acepta duplicados y avisa el estado al intentar ingresar', async () => {
    const { bookings } = await setup();
    expect((await signInError(bookings, '0998887766')).reason).toBe('unknown');
    const a = await bookings.applyToWork(INPUT);
    expect(a).toMatchObject({ status: 'received', phone: '0998887766' });
    expect(a).not.toHaveProperty('cedula');
    expect(a).not.toHaveProperty('bankAccount');
    await expect(bookings.applyToWork(INPUT)).rejects.toThrow('Ya recibimos');
    await expect(bookings.applyToWork({ ...INPUT, phone: '0990000001' })).rejects.toThrow('ya está registrado');
    const error = await signInError(bookings, '0998887766');
    expect(error.reason).toBe('applied');
    expect(error.message).toContain('te llamará');
  });

  it('entrevista, aprobación y acceso solo después de la verificación', async () => {
    const { admin, bookings } = await setup();
    const a = await bookings.applyToWork(INPUT);
    expect((await admin.overview()).newApplications).toBe(1);
    await expect(admin.approveApplication(a.id, APPROVAL)).rejects.toThrow('entrevista');
    await expect(admin.scheduleInterview(a.id, { date: '2026-11-29', time: '10:00', place: 'office' })).rejects.toThrow('de hoy en adelante');
    await expect(admin.scheduleInterview(a.id, { date: '2026-12-03', time: '21:00', place: 'office' })).rejects.toThrow('07:00');
    await admin.scheduleInterview(a.id, { date: '2026-12-03', time: '10:00', place: 'office' });
    expect((await admin.overview()).newApplications).toBe(0);
    expect((await signInError(bookings, INPUT.phone)).message).toContain('el 3/12 a las 10:00, en la oficina de arku');

    await expect(admin.approveApplication(a.id, { ...APPROVAL, cedula: '1712345670' })).rejects.toThrow('Revisa la cédula');
    await expect(admin.approveApplication(a.id, { ...APPROVAL, documentsChecked: false })).rejects.toThrow('certificado de antecedentes');

    const pro = await admin.approveApplication(a.id, APPROVAL);
    expect(pro).toMatchObject({ firstName: 'Mateo', active: false, verifiedAt: undefined, idLast4: '5675', verification: ['identity', 'background'], skills: ['Corte de césped', 'Poda'] });
    expect(await admin.getApplication(a.id)).toMatchObject({ status: 'approved', providerId: pro.id, decidedBy: 'Daniela R.' });
    // La cuenta bancaria la agrega el equipo en su ficha, a su cédula o a su RUC (cédula + 001).
    expect(await admin.getPayoutAccount(pro.id)).toBeUndefined();
    await expect(admin.savePayoutAccount(pro.id, { bank: 'Mi cooperativa', type: 'ahorros', number: '2200456789', holderName: 'Mateo Guerrero', holderIdType: 'ruc', holderId: '1712345675001' })).rejects.toThrow('Elige el banco');
    expect(await admin.savePayoutAccount(pro.id, { bank: 'Produbanco', type: 'ahorros', number: '2200456789', holderName: 'Mateo Guerrero', holderIdType: 'ruc', holderId: '1712345675001' })).toMatchObject({ holderIdType: 'ruc', holderId: '1712345675001', holderName: 'MATEO GUERRERO' });
    expect((await signInError(bookings, INPUT.phone)).reason).toBe('pending');
    await expect(admin.declineApplication(a.id)).rejects.toThrow('se cerró');

    await admin.saveProvider({ ...pro, id: pro.id, phone: pro.phone!, verified: true, active: false, verification: [...VERIFICATION_ORDER] });
    await admin.setProviderActive(pro.id, true);
    expect((await bookings.signInProvider(INPUT.phone)).id).toBe(pro.id);
  });

  it('quien no siguió puede volver a postular después de 30 días', async () => {
    const { admin, bookings, advance } = await setup();
    const a = await bookings.applyToWork(INPUT);
    await admin.saveApplicationNote(a.id, 'No tiene experiencia en poda.');
    await admin.declineApplication(a.id);
    expect((await signInError(bookings, INPUT.phone)).reason).toBe('unknown');
    await expect(bookings.applyToWork(INPUT)).rejects.toThrow('30 días');
    advance(31 * DAY);
    expect((await bookings.applyToWork(INPUT)).status).toBe('received');
  });

  it('operación también aprueba y activa; sin cuenta no se puede', async () => {
    const { operator, panel, bookings } = await setup();
    const a = await bookings.applyToWork(INPUT);
    await operator.scheduleInterview(a.id, { date: '2026-12-03', time: '10:00', place: 'video' });
    await expect(panel.approveApplication(a.id, APPROVAL)).rejects.toBeInstanceOf(PermissionError);
    const pro = await operator.approveApplication(a.id, APPROVAL);
    expect((await operator.getApplication(a.id)).decidedBy).toBe('Lucía A.');
    await operator.saveProvider({ ...pro, id: pro.id, phone: pro.phone!, verified: true, active: false, verification: [...VERIFICATION_ORDER] });
    expect((await operator.setProviderActive(pro.id, true)).active).toBe(true);
  });
});
