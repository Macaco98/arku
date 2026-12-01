import { describe, expect, it } from 'vitest';
import {
  AdminService,
  applicationErrors,
  BookingService,
  createDevBookingRepositories,
  createDevRepositories,
  DEMO_PRICING,
  FixtureCoverageService,
  GardenService,
  MemoryStorage,
  NotActivatedError,
  seedDemoProviders,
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
};

async function setup() {
  let counter = 0;
  let clock = new Date(START).getTime();
  const storage = new MemoryStorage();
  const deps = { newId: () => `id-${++counter}`, now: () => new Date(clock) };
  const gardenRepos = createDevRepositories(storage);
  const gardens = new GardenService({ repos: gardenRepos, coverage: new FixtureCoverageService(), pricing: DEMO_PRICING, ...deps });
  const repos = createDevBookingRepositories(storage);
  await seedDemoProviders(repos);
  const bookings = new BookingService({ repos, gardens, ...deps });
  const admin = new AdminService({ gardens: gardenRepos, bookingRepos: repos, bookings, ...deps });
  return { admin, bookings, advance: (ms: number) => (clock += ms) };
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

    const pro = await admin.approveApplication(a.id);
    expect(pro).toMatchObject({ firstName: 'Mateo', active: false, verifiedAt: undefined, idLast4: '5675', skills: ['Corte de césped', 'Poda'] });
    expect(await admin.getApplication(a.id)).toMatchObject({ status: 'approved', providerId: pro.id });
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
});
