# Notas para agentes de código

## Desarrollo

- `pnpm dev` levanta Astro en <http://localhost:4321>.
- La API vive en `../backend` y corre aparte en <http://localhost:3000>.
  `/api/*` se reenvía por el proxy de Vite (`astro.config.mjs`), no hay CORS que configurar.
- `pnpm build` genera el sitio estático en `dist/` (lo que despliega Vercel).

## Convenciones del proyecto

- Páginas en `src/pages`, componentes reutilizables en `src/components` (`ui/`, `layout/`, `brand/`).
- El layout de aplicación es `components/layout/AppShell.astro`: además de la UI aplica el
  guard de sesión y filtra navegación/acciones por permiso (`data-permission`).
- Todo el acceso a datos pasa por `src/lib/api.ts` (cliente tipado). No usar `fetch` directo.
- Estilos: tokens en `src/styles/tokens.css`; estilos de componente en bloques `<style>`
  (Astro los aísla). No añadir frameworks CSS.
- Los permisos se nombran igual que en `backend/src/domain/rbac.ts`.
- El backend es la única fuente de verdad: el frontend solo oculta, nunca autoriza.

## Documentación

Documentación oficial de Astro 6: <https://docs.astro.build>

- [Rutas y middleware](https://docs.astro.build/en/guides/routing/)
- [Componentes](https://docs.astro.build/en/basics/astro-components/)
- [Estilos](https://docs.astro.build/en/guides/styling/)
