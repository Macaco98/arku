import type { IconName } from '@arku/app-ui';
import type { AdminOverview } from '@arku/domain';

export type PanelRoute = '/resumen' | '/reportes' | '/reservas' | '/calendario' | '/problemas' | '/profesionales' | '/postulaciones' | '/pagos' | '/clientes' | '/facturas' | '/precios' | '/equipo' | '/actividad';

export type NavTab = { href: PanelRoute; label: string; count?: (o: AdminOverview) => number };
export type NavSection = { label: string; icon: IconName; tabs: [NavTab, ...NavTab[]] };

/** Menú del panel: 5 secciones; las que agrupan varias pantallas las muestran como pestañas. */
export const NAV: NavSection[] = [
  { label: 'Resumen', icon: 'home', tabs: [{ href: '/resumen', label: 'Hoy' }, { href: '/reportes', label: 'Reportes', count: (o) => o.qualityAlerts }] },
  {
    label: 'Reservas',
    icon: 'calendar',
    tabs: [
      { href: '/reservas', label: 'Reservas', count: (o) => o.unassigned.length },
      { href: '/calendario', label: 'Calendario' },
      { href: '/problemas', label: 'Problemas', count: (o) => o.openIssues },
    ],
  },
  {
    label: 'Profesionales',
    icon: 'user',
    tabs: [
      { href: '/profesionales', label: 'Profesionales' },
      { href: '/postulaciones', label: 'Postulaciones', count: (o) => o.newApplications },
      { href: '/pagos', label: 'Pagos', count: (o) => o.payoutsDue },
    ],
  },
  {
    label: 'Clientes',
    icon: 'leaf',
    tabs: [
      { href: '/clientes', label: 'Clientes' },
      { href: '/facturas', label: 'Facturas' },
    ],
  },
  {
    label: 'Ajustes',
    icon: 'shield',
    tabs: [
      { href: '/precios', label: 'Precios y zonas' },
      { href: '/equipo', label: 'Equipo' },
      { href: '/actividad', label: 'Actividad' },
    ],
  },
];

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** La sección a la que pertenece la ruta, también en sus fichas (/reservas/123). */
export const sectionOf = (path: string) => NAV.find((s) => s.tabs.some((t) => under(path, t.href)));

/** Suma de pendientes de la sección, para el contador del menú. */
export const sectionCount = (s: NavSection, o?: AdminOverview) => (o ? s.tabs.reduce((n, t) => n + (t.count?.(o) ?? 0), 0) : 0);
