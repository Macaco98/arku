import type { GardenApi } from '@arku/api';
import { snapshotGarden, type Address, type BookingRepositories, type Garden } from '@arku/domain';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * DATOS DE DEMOSTRACIÓN. Crea los mismos jardines que el prototipo de Figma
 * para probar las listas sin pasar por el registro. Las fotos son claves
 * ficticias, no imágenes reales.
 */
export async function seedDemoGardens(service: GardenApi, customerId: string, bookingRepos?: BookingRepositories) {
  const casa = await service.addAddress(customerId, {
    label: 'Casa',
    line: 'Av. Interoceánica km 12',
    reference: 'Portón negro, junto a la panadería',
    coordinates: { lat: -0.2, lng: -78.43 },
  });
  const tumbaco = await service.addAddress(customerId, {
    label: 'Familia',
    line: 'Calle Eugenio Espejo',
    coordinates: { lat: -0.21, lng: -78.4 },
  });
  const morita = await service.addAddress(customerId, {
    label: 'Otra',
    line: 'Vía a La Morita',
    coordinates: { lat: -0.22, lng: -78.38 },
  });

  // Se crean del más antiguo al más reciente: la lista muestra primero el más reciente.
  const plan = [
    { name: 'Quinta La Morita', addressId: morita.id, sizeBand: 'XL', photos: 2 },
    { name: 'Jardín Tumbaco', addressId: tumbaco.id, sizeBand: 'L', photos: 0 },
    { name: 'Casa Cumbayá · Posterior', addressId: casa.id, sizeBand: 'S', photos: 1 },
    { name: 'Casa Cumbayá', addressId: casa.id, sizeBand: 'M', photos: 3, accessNotes: 'Tocar el timbre del portón negro.' },
  ] as const;

  const created: Record<string, { garden: Garden; address: Address }> = {};
  for (const item of plan) {
    const garden = await service.createGarden(customerId, {
      name: item.name,
      addressId: item.addressId,
      sizeBand: item.sizeBand,
      accessNotes: 'accessNotes' in item ? item.accessNotes : '',
    });
    for (let i = 0; i < item.photos; i++) {
      await service.addPhoto(customerId, garden.id, `demo/${garden.id}/${i + 1}.jpg`);
    }
    created[item.name] = await service.getGarden(customerId, garden.id);
    await wait(5);
  }

  // Visitas pasadas, para probar «Ya vino a tu casa» y «Volver a pedir».
  if (!bookingRepos) return;
  const visits = [
    { garden: 'Casa Cumbayá', providerId: 'demo-pro-carlos', date: '2026-11-14', priceCents: 6500, providerPriceCents: 6000 },
    { garden: 'Jardín Tumbaco', providerId: 'demo-pro-rosa', date: '2026-10-31', priceCents: 9000, providerPriceCents: 8000 },
  ];
  for (const v of visits) {
    const { garden, address } = created[v.garden]!;
    await bookingRepos.bookings.save({
      id: `demo-visita-${garden.id}`,
      customerId,
      quoteId: `demo-cotizacion-${garden.id}`,
      gardenId: garden.id,
      addressId: address.id,
      coverageZoneId: address.coverageZoneId,
      snapshot: snapshotGarden(garden, address),
      priceCents: v.priceCents,
      providerPriceCents: v.providerPriceCents,
      isDemoPrice: true,
      date: v.date,
      window: 'manana',
      mode: 'chosen',
      providerId: v.providerId,
      declinedProviderIds: [],
      status: 'completed',
      createdAt: `${v.date}T13:00:00.000Z`,
      completedAt: `${v.date}T16:00:00.000Z`,
    });
  }
}
