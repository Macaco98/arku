import { formatUSD, FIXTURE_COVERAGE_ZONES, type ProviderJob } from '@arku/domain';

/** "Cumbayá". MOCK: zonas de ejemplo, como en la app de clientes. */
export function zoneName(zoneId: string) {
  return FIXTURE_COVERAGE_ZONES.find((z) => z.id === zoneId)?.name ?? 'Cumbayá o Tumbaco';
}

/** Lo que se muestra como lugar: el sector antes de aceptar y la dirección después. */
export function jobPlace(job: ProviderJob) {
  return job.booking.status === 'confirmed' || job.booking.status === 'completed' ? job.address.line : `Sector ${zoneName(job.booking.coverageZoneId)}`;
}

/** "$60,00": lo que gana el profesional por el trabajo (su precio del jardín, más extras y propina). */
export function jobPay(job: ProviderJob) {
  return formatUSD(job.payCents);
}
