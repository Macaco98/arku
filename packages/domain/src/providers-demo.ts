import { VERIFICATION_ORDER, type Provider, type Rating, type Review } from './booking';
import type { BookingRepositories } from './booking-service';

/**
 * PROFESIONALES DE DEMOSTRACIÓN para el prototipo. No son personas reales ni
 * verificaciones reales: Arku crea los perfiles después de la verificación presencial.
 */
const ALL_WEEK = [1, 2, 3, 4, 5, 6];
const ALL_CHECKS = [...VERIFICATION_ORDER];

export const DEMO_PROVIDERS: Provider[] = [
  {
    id: 'demo-pro-carlos',
    idLast4: '4521',
    vehicle: 'Camioneta blanca · PBX-1234',
    verification: ALL_CHECKS,
    firstName: 'Carlos',
    phone: '0990000001',
    lastName: 'Mendoza',
    bio: 'Jardinero desde hace 8 años en Cumbayá. Me gusta dejar los bordes bien definidos y todo limpio al terminar.',
    yearsExperience: 8,
    jobsCompleted: 46,
    skills: ['Corte de césped', 'Bordes', 'Poda ligera'],
    coverageZoneIds: ['zone-cumbaya', 'zone-miravalle', 'zone-tumbaco'],
    workDays: ALL_WEEK,
    windows: ['manana', 'tarde'],
    verifiedAt: '2026-10-20T15:00:00.000Z',
    active: true,
    isDemo: true,
  },
  {
    id: 'demo-pro-rosa',
    idLast4: '7730',
    vehicle: 'Moto roja · IB-482C',
    verification: ALL_CHECKS,
    firstName: 'Rosa',
    phone: '0990000002',
    lastName: 'Quishpe',
    bio: 'Trabajo con jardines familiares y plantas ornamentales. Cuido mucho las plantas delicadas.',
    yearsExperience: 6,
    jobsCompleted: 31,
    skills: ['Corte de césped', 'Plantas ornamentales', 'Limpieza'],
    coverageZoneIds: ['zone-cumbaya', 'zone-tumbaco'],
    workDays: [2, 3, 4, 5, 6],
    windows: ['manana', 'tarde'],
    verifiedAt: '2026-10-22T15:00:00.000Z',
    active: true,
    isDemo: true,
  },
  {
    id: 'demo-pro-luis',
    idLast4: '1964',
    vehicle: 'Camión pequeño azul · PCC-5521',
    verification: ALL_CHECKS,
    firstName: 'Luis',
    phone: '0990000003',
    lastName: 'Guamán',
    bio: 'Doce años cuidando jardines grandes y quintas. Llego con mis propias herramientas.',
    yearsExperience: 12,
    jobsCompleted: 58,
    skills: ['Jardines grandes', 'Corte de césped', 'Bordes'],
    coverageZoneIds: ['zone-cumbaya', 'zone-miravalle'],
    workDays: [1, 2, 3, 4, 5],
    windows: ['manana'],
    verifiedAt: '2026-10-18T15:00:00.000Z',
    active: true,
    isDemo: true,
  },
  {
    id: 'demo-pro-jorge',
    idLast4: '3307',
    vehicle: 'Camioneta gris · PDA-0912',
    verification: ALL_CHECKS,
    firstName: 'Jorge',
    phone: '0990000004',
    lastName: 'Andrade',
    bio: 'Vivo en Tumbaco y atiendo sobre todo por las tardes. Puntual y ordenado.',
    yearsExperience: 3,
    jobsCompleted: 19,
    skills: ['Corte de césped', 'Limpieza'],
    coverageZoneIds: ['zone-tumbaco', 'zone-puembo', 'zone-cumbaya'],
    workDays: ALL_WEEK,
    windows: ['tarde'],
    verifiedAt: '2026-11-02T15:00:00.000Z',
    active: true,
    isDemo: true,
  },
  {
    id: 'demo-pro-diego',
    idLast4: '8845',
    vehicle: 'Auto plateado · PBT-7740',
    verification: ALL_CHECKS,
    firstName: 'Diego',
    phone: '0990000005',
    lastName: 'Sánchez',
    bio: 'Me uní a Arku este mes. Tengo experiencia en mantenimiento de áreas verdes de conjuntos.',
    yearsExperience: 4,
    jobsCompleted: 2,
    skills: ['Corte de césped', 'Bordes'],
    coverageZoneIds: ['zone-cumbaya', 'zone-tumbaco', 'zone-puembo'],
    workDays: ALL_WEEK,
    windows: ['manana', 'tarde'],
    verifiedAt: '2026-11-20T15:00:00.000Z',
    active: true,
    isDemo: true,
  },
];

const r = (id: string, providerId: string, authorName: string, rating: Rating, comment: string, createdAt: string): Review => ({
  id,
  providerId,
  bookingId: `demo-booking-${id}`,
  customerId: `demo-customer-${id}`,
  authorName,
  rating,
  comment,
  createdAt: `${createdAt}T17:00:00.000Z`,
});

export const DEMO_REVIEWS: Review[] = [
  r('r1', 'demo-pro-carlos', 'María G.', 5, 'Muy puntual. Dejó el césped parejo y se llevó todo el monte.', '2026-11-24'),
  r('r2', 'demo-pro-carlos', 'Andrés P.', 5, 'Excelente trabajo con los bordes. Lo vuelvo a pedir.', '2026-11-15'),
  r('r3', 'demo-pro-carlos', 'Lucía V.', 5, 'Amable y ordenado.', '2026-11-08'),
  r('r4', 'demo-pro-carlos', 'Fernando T.', 4, 'Buen trabajo, llegó un poco tarde pero avisó.', '2026-10-30'),
  r('r5', 'demo-pro-carlos', 'Paola R.', 5, 'Cuidó mucho las plantas de mi mamá.', '2026-10-26'),
  r('r6', 'demo-pro-rosa', 'Gabriela M.', 5, 'Súper cuidadosa con las orquídeas. Recomendada.', '2026-11-22'),
  r('r7', 'demo-pro-rosa', 'José L.', 5, 'Dejó todo impecable.', '2026-11-12'),
  r('r8', 'demo-pro-rosa', 'Daniela C.', 4, 'Muy buen trabajo.', '2026-11-03'),
  r('r9', 'demo-pro-luis', 'Ricardo S.', 5, 'Se nota la experiencia. La quinta quedó como nueva.', '2026-11-20'),
  r('r10', 'demo-pro-luis', 'Carmen A.', 4, 'Buen trabajo, algo serio pero muy cumplido.', '2026-11-10'),
  r('r11', 'demo-pro-luis', 'Felipe N.', 5, 'Trajo todas sus herramientas, cero complicaciones.', '2026-10-28'),
  r('r12', 'demo-pro-luis', 'Sofía E.', 4, 'Cumplido y ordenado.', '2026-10-21'),
  r('r13', 'demo-pro-jorge', 'Mónica B.', 5, 'Llegó a la hora y fue muy amable.', '2026-11-25'),
  r('r14', 'demo-pro-jorge', 'Pablo H.', 4, 'Buen corte de césped.', '2026-11-14'),
  r('r15', 'demo-pro-jorge', 'Verónica Z.', 4, 'Todo bien, recogió todo al final.', '2026-11-05'),
  r('r16', 'demo-pro-diego', 'Esteban Q.', 5, 'Muy buena primera experiencia.', '2026-11-27'),
];

/** Carga los profesionales y reseñas de ejemplo si todavía no existen. */
export async function seedDemoProviders(repos: BookingRepositories) {
  const existing = new Set((await repos.providers.list()).map((p) => p.id));
  const saved = new Map((await repos.providers.list()).map((p) => [p.id, p]));
  for (const p of DEMO_PROVIDERS) {
    // Los datos guardados antes no tenían celular, verificación ni vehículo.
    const old = saved.get(p.id);
    if (!existing.has(p.id) || !old?.phone) await repos.providers.save({ ...old, ...p });
    else if (!old.verification) await repos.providers.save({ ...old, verification: p.verification, idLast4: p.idLast4, vehicle: p.vehicle });
  }
  const reviews = new Set((await repos.reviews.list()).map((x) => x.id));
  for (const x of DEMO_REVIEWS) if (!reviews.has(x.id)) await repos.reviews.save(x);
}
