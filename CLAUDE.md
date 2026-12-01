# Arku — guía para Claude Code

Lee primero `docs/ARKU_CONTEXT_MASTER.md` (fuente de verdad) y `docs/DECISIONS.md` (decisiones ya tomadas; no las vuelvas a preguntar).

## Reglas

- No reinicies el proyecto, no dupliques componentes ni cambies el stack sin aprobación de Bernardo. Muestra diferencias y propuestas antes de cambios estructurales.
- No inventes reglas comerciales. Los precios son de demostración; la comisión de Arku no está decidida.
- Sprint 01 excluye pagos reales, asignación de profesionales, notificaciones y seguimiento.
- Sin secretos en el código. Las fotos de jardines son privadas: guarda claves de almacenamiento, nunca URLs públicas.
- Importes siempre en centavos USD enteros.
- Textos de la app en español de Ecuador.

## Dónde va cada cosa

- Reglas de negocio puras y probadas: `packages/domain`. La app no reimplementa reglas.
- Backend (Supabase): `packages/api` (repositorios, protocolo y función `arku`) y `supabase/` (migraciones SQL y la función compilada). Si cambias `packages/domain` o `packages/api`, vuelve a compilar la función con `pnpm --filter @arku/api build:function`.
- Tokens visuales: `packages/ui/tokens/figma-variables.json`, exportado de las variables de Figma. No escribas colores, tamaños ni radios a mano en la app; usa `@arku/ui`.
- Componentes compartidos: `packages/app-ui` (`@arku/app-ui`), con los mismos nombres que en Figma (PrimaryButton, TextField, BookingCard…). Los usan la app de clientes y Arku Pro. Solo quedan en `apps/mobile/src/components` los que dependen de servicios de esa app (fotos, ubicación).
- Pantallas: `apps/mobile/src/app` (Expo Router), la app de clientes «Arku». Ver también `apps/mobile/AGENTS.md` para reglas de Expo.
- Arku Pro, la app de los profesionales: `apps/pro/src/app`. Usa el mismo `BookingService` y, en modo demostración, las mismas claves del dispositivo que la app de clientes.
- Arku Admin, el panel web del equipo de Arku: `apps/admin/src/app`. Sus reglas viven en `AdminService` (`packages/domain/src/admin.ts`).

## Antes de terminar una tarea

```bash
pnpm test && pnpm typecheck
```

Reporta los resultados reales.
