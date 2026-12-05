# Plan de implementación — Plataforma de Fichas Técnicas

**Versión:** 1.0 · **Fecha:** 2026-11-23 · **Estado:** borrador para validación

---

## 1. Objetivo

Construir una plataforma web para **diseñar, mantener y exportar masivamente fichas técnicas de producto** (≈500 fichas), con:

- Editor de ficha en **grid de 2 columnas** (información a la izquierda, producto a la derecha) con **drag and drop** para reorganizar bloques.
- **Actualización masiva por CSV** de la información de las fichas.
- **Exportación masiva** a **imagen (PNG)** y **PDF**, con **subida automática a Google Drive**.
- Login propio con 3 roles: **admin, creador, visitante**.

### Restricciones del proyecto

| Tema | Decisión de partida |
|---|---|
| Frontend | Astro → Vercel (plan gratuito) |
| Backend | Node.js (TypeScript) → Render (plan gratuito) |
| Base de datos | SQLite en local/pruebas, MySQL (Hostinger) en producción |
| Despliegue | Git + CI/CD |
| Arquitectura | Modular y componentizada |
| Seguridad | Checklist de 19 puntos (sección 7) |

---

## 2. Alcance

### Incluido (v1)

1. Autenticación, sesiones y RBAC (3 roles).
2. CRUD de fichas, catálogo de íconos y biblioteca de assets (fondos, imágenes de producto).
3. Editor visual con drag and drop y vista previa fiel al resultado final.
4. Render a PNG y PDF (individual).
5. Importador CSV con vista previa, validación y reporte de errores.
6. Exportación masiva asíncrona con progreso, reintentos y subida a Drive.
7. Auditoría básica, CI/CD y runbook.

### Fuera de alcance (v1)

- Edición colaborativa en tiempo real.
- Múltiples idiomas en una misma ficha.
- Roles configurables desde UI (los 3 roles son fijos y vienen del seed).
- Integración con Toolset (se descarta explícitamente).

### Supuestos (validar, ver sección 15)

- 1 desarrollador dirigiendo un asistente de código; las estimaciones asumen eso.
- Una o pocas plantillas visuales con tamaño fijo (p. ej. 1080×1350 px).
- Pocos usuarios concurrentes (decenas, no cientos).

---

## 3. Decisiones de arquitectura y trade-offs

> Cada decisión documenta qué se gana y qué se paga. Las marcadas con 🔬 se confirman en el spike de la Fase 0.

| # | Decisión | Alternativas | Se gana | Se paga |
|---|---|---|---|---|
| D1 🔬 | **Motor de render en servidor: Satori + resvg (SVG → PNG) y SVG → PDF** | Playwright/Chromium headless; render en el navegador (html-to-image + jsPDF) | Bajo consumo de RAM (cabe en el plan gratuito de Render, 512 MB), rápido, determinista, sin binario de Chromium | Satori soporta un subconjunto de CSS (flexbox, no CSS grid); hay que cargar fuentes explícitamente; la vista previa HTML puede diferir levemente |
| D2 | **Layout como JSON de columnas ordenadas** (`left[]`, `right[]`), no posiciones libres en píxeles | Canvas libre con x/y/ancho/alto | Encaja con "grid 2 columnas + reordenar"; render simple con flexbox; consistente entre fichas | Menos libertad creativa; si luego se quiere modo libre, el modelo debe extenderse |
| D3 | **Cola de trabajos en base de datos** (tabla `ExportJob`/`ExportItem`) detrás de una interfaz `JobQueue` | BullMQ + Redis | Sin infraestructura extra (Render gratis no incluye Redis persistente); funciona en SQLite y MySQL | Menos throughput y sin features avanzadas; polling en vez de push. La interfaz permite migrar a BullMQ después |
| D4 | **Sesión opaca en base de datos + cookie HttpOnly** (mismo patrón del sistema de referencia) | JWT | Revocación inmediata (desactivar usuario corta acceso), sin manejar rotación de claves | Una lectura a BD por request |
| D5 | **Proxy same-origin**: Vercel reescribe `/api/*` hacia Render (o dominio propio con subdominios `app.` y `api.`) | Cookies cross-site con `SameSite=None` | `vercel.app` y `onrender.com` son sitios distintos; las cookies de terceros se bloquean cada vez más en navegadores. Con proxy la cookie es first-party y se puede usar `SameSite=Lax/Strict` | Un salto extra de red; las reescrituras de Vercel tienen límite de tiempo, por eso las exportaciones son jobs asíncronos |
| D6 🔬 | **Prisma con generación del schema por proveedor** (script que cambia `provider` entre `sqlite` y `mysql`) | Drizzle/Kysely; usar solo MySQL en Docker | Mantiene tu stack (Prisma) y pruebas locales rápidas con SQLite | Prisma exige un solo `provider` por schema y las migraciones quedan atadas al proveedor (ver 11.3). Hay que evitar `enum` y `Json` nativos |
| D7 | **Hash de claves con scrypt** (módulo nativo de Node) con parámetros OWASP; sin MD5 | argon2id | Cero dependencias nativas, simple de desplegar | argon2id es la primera recomendación de OWASP; scrypt es válido pero consume más memoria por hash (ver 6.2) |
| D8 🔬 | **Drive con cuenta de servicio sobre una Unidad Compartida** (si hay Google Workspace) o **OAuth con refresh token** de una cuenta corporativa | Subida manual | Automatizable sin intervención humana | Las cuentas de servicio no tienen cuota propia útil en "Mi unidad": puede fallar por cuota. Hay que validarlo antes de construir |
| D9 | **Archivos generados efímeros**: se renderizan en `/tmp`, se suben a Drive y se borran | Guardarlos en disco de Render | Render gratis no tiene disco persistente | Si el proceso se reinicia a mitad de un job, se reanuda desde `ExportItem` (idempotente) |
| D10 | **Editor como isla de React** dentro de Astro (solo carga en la página del editor) | Svelte/Preact + librería propia | Ecosistema maduro para drag and drop (`dnd-kit`) | Bundle mayor en esa página; el resto del sitio sigue siendo HTML estático |

---

## 4. Arquitectura por capas

```text
┌──────────────────────────────────────────────────────────┐
│ apps/web (Astro)  → Vercel                               │
│   páginas · islas (editor, tablas) · cliente API tipado  │
└──────────────────────────┬───────────────────────────────┘
                           │ /api/* (proxy same-origin)
┌──────────────────────────▼───────────────────────────────┐
│ apps/api (Node + TS) → Render                            │
│  http/            rutas, plugins, middlewares (capa fina)│
│  application/     casos de uso (orquestan)               │
│  domain/          entidades, reglas, authorizer (TS puro)│
│  infrastructure/  Prisma repos, Drive, render, cola, CSV │
└──────────────────────────┬───────────────────────────────┘
                           │
        SQLite (dev/test) · MySQL Hostinger (prod)
```

**Regla de dependencias:** `http → application → domain`; `infrastructure` implementa **puertos** definidos en `domain/application`. El dominio no importa Prisma, Express/Fastify ni SDKs externos.

### Puertos principales

| Puerto | Adaptadores |
|---|---|
| `FichaRepository`, `UserRepository`, `AssetRepository` | Prisma |
| `PermissionResolver` | Prisma (sin caché, como en la referencia) |
| `FichaRenderer` | Satori+resvg (principal); Playwright (plan B) |
| `JobQueue` | DB (v1); BullMQ (futuro) |
| `FileStorage` (destino de exportación) | Google Drive; disco local (tests) |
| `CsvParser` | `csv-parse` con detección de delimitador |
| `AuditLog` | Prisma |

### Estructura del monorepo (pnpm workspaces)

```text
/
├─ apps/
│  ├─ web/                  # Astro
│  │  └─ src/{pages,components,islands,lib}
│  └─ api/
│     ├─ prisma/{schema.template.prisma, seed.ts}
│     └─ src/
│        ├─ domain/{ficha,auth,authz,export}
│        ├─ application/{fichas,imports,exports,users}
│        ├─ infrastructure/{db,render,drive,queue,csv,storage}
│        └─ http/{plugins,middleware,routes}
├─ packages/
│  ├─ shared/               # tipos + esquemas zod + matriz de permisos
│  └─ ficha-render/         # función pura ficha+plantilla → SVG (usable en API y tests)
├─ .github/workflows/
├─ docs/{adr,runbook}
└─ pnpm-workspace.yaml
```

---

## 5. Modelo de datos

> Para compatibilidad SQLite/MySQL: **sin `enum` ni `Json` nativos**; usar `String` validado con zod y JSON serializado en `TEXT`.

### 5.1 Identidad y autorización (adaptado del sistema de referencia)

| Tabla | Campos clave |
|---|---|
| `User` | `id`, `coduser` (único), `email` (único), `name`, `passwordHash`, `active`, `createdAt` |
| `Session` | `id` (32 bytes hex = valor de cookie), `userId`, `expiresAt`, `createdAt` |
| `Role` | `id`, `name` (único: `admin`, `creador`, `visitante`), `description` |
| `Permission` | `id`, `key` (único), `description` |
| `RolePermission` | PK compuesta `(roleId, permissionId)`, cascada |
| `RoleUser` | PK compuesta `(roleId, userId)`, cascada (la UI asigna un solo rol; la tabla permite crecer) |
| `AuditLog` | `id`, `userId?`, `action`, `entity`, `entityId`, `meta` (TEXT), `createdAt` |

**Se elimina respecto a la referencia:** `contrasena2/3`, `cedula`, `cargo`, `hashAlgo = md5`, fallback Toolset y `viewColumns/viewPages` por rol.

### 5.2 Dominio de fichas

| Tabla | Campos clave | Notas |
|---|---|---|
| `Template` | `id`, `name`, `width`, `height`, `tokensJson` (colores, fuentes) | Define el lienzo y estilos base |
| `Ficha` | `id`, `referencia` (único), `titular`, `caracteristicas`, `tag`, `fondoAssetId`, `productoAssetId`, `templateId`, `layoutJson`, `status`, `version`, `createdBy`, `updatedAt`, `deletedAt` | `referencia` es la clave de negocio y de upsert por CSV. Soft delete |
| `Asset` | `id`, `kind` (`fondo`/`producto`/`icono`), `url` o `storageKey`, `mime`, `sha256`, `width`, `height` | Deduplicación por hash |
| `Icon` | `id`, `slug` (único), `label`, `assetId` | Biblioteca reutilizable de SVG |
| `FichaIcon` | `fichaId`, `iconId`, `grid` (`uno`/`dos`), `position` | Representa `iconosuno` e `iconosdos` de forma relacional |
| `Tag` | `id`, `slug`, `label` | `lanzamiento`, `promocional`, etc. En vez de string libre |
| `FichaVersion` | `id`, `fichaId`, `version`, `snapshotJson`, `createdBy`, `createdAt` | Historial y base para saber si hay que re-exportar |

### 5.3 Importación y exportación

| Tabla | Campos clave |
|---|---|
| `ImportJob` | `id`, `userId`, `filename`, `status`, `totalRows`, `okRows`, `errorRows`, `reportJson`, `createdAt` |
| `ExportJob` | `id`, `userId`, `formats` (`png,pdf`), `selectionJson`, `status`, `total`, `done`, `failed`, `driveFolderId`, `createdAt`, `finishedAt` |
| `ExportItem` | `id`, `jobId`, `fichaId`, `fichaVersion`, `format`, `status`, `attempts`, `error`, `driveFileId`, `checksum` |

### 5.4 Correcciones al modelo propuesto en tus notas

El `interface Ficha` original tiene dos puntos a ajustar:

- **`iconosdos: ImageBitmap[]`**: `ImageBitmap` es un tipo del navegador, no se puede serializar ni existe en Node. Se reemplaza por referencias (`FichaIcon` → `Icon` → `Asset`).
- **`fondo: URL` / `producto: URL`**: `URL` no viaja en JSON; se usa `string` (o `assetId`). Conviene guardar `Asset` en lugar de URL cruda para poder validar, deduplicar y cachear.

```typescript
// packages/shared — contrato de la ficha (API y render)
export interface FichaDTO {
  id: string;
  referencia: string;
  titular: string;
  caracteristicas: string;
  tag: string;                       // slug de Tag
  fondoAssetId: string;
  productoAssetId: string;
  iconosUno: string[];               // slugs de Icon, ordenados
  iconosDos: string[];               // slugs de Icon, ordenados
  templateId: string;
  layout: { left: BlockId[]; right: BlockId[] };
  version: number;
}
type BlockId = "titular" | "iconosUno" | "referencia" | "caracteristicas" | "iconosDos" | "tag" | "producto";
```

---

## 6. Autenticación y autorización

Se **adapta la lógica** del documento de referencia (identidad local, sesión opaca, RBAC con `Authorizer` puro, deny-by-default) a este sistema.

### 6.1 Qué se conserva y qué cambia

| Elemento de la referencia | En este proyecto |
|---|---|
| Login por `coduser` o correo | ✅ Igual |
| Sesión opaca en BD, cookie `HttpOnly`, TTL 12 h | ✅ Igual (cookie `__Host-` en producción) |
| Hook global *deny by default* con allowlist | ✅ Allowlist: `/health`, `/auth/login`, `/auth/logout` |
| `Authorizer` puro + `PermissionResolver` (Prisma, sin caché) | ✅ Igual |
| `requirePermission` / `requireRole` | ✅ Igual |
| Rate limit de login 10/min | ✅ Igual, más bloqueo temporal por cuenta tras N fallos |
| Auditoría de login y de usuarios | ✅ Igual; se agrega auditoría de cambios de roles/exportaciones |
| MD5 legado, re-hash, fallback Toolset | ❌ Eliminado |
| 9 roles y estados de pedido (409) | ❌ Reemplazado por 3 roles. El 409 se reserva para conflictos de versión de ficha |
| Roles por columna de estado | ❌ No aplica |

### 6.2 Hash de claves

- `scrypt` con sal aleatoria por usuario; formato `scrypt$N$r$p$salt$hash`.
- Parámetros recomendados por OWASP (p. ej. `N=2^15, r=8, p=3`); requiere ajustar `maxmem` en `crypto.scrypt`.
- Trade-off: cada hash consume memoria; con 512 MB en Render, limitar concurrencia de logins (el rate limit ya ayuda).
- Política de claves: longitud mínima 12, bloqueo de claves comunes, comparación en tiempo constante.
- `needsRehash` para subir parámetros en el siguiente login válido.

### 6.3 Roles y permisos

**Permisos:**

```text
ver_ficha · descargar_ficha · editar_ficha · eliminar_ficha
gestionar_assets · importar_csv · exportar_masivo
gestionar_usuarios · configurar_integraciones
```

| Rol | Permisos |
|---|---|
| `admin` | Todos |
| `creador` | `ver_ficha`, `descargar_ficha`, `editar_ficha`, `gestionar_assets`, `importar_csv`, `exportar_masivo` |
| `visitante` | `ver_ficha`, `descargar_ficha` *(confirmar, ver sección 15)* |

- El seed es **autoritativo**: sincroniza permisos por rol en cada ejecución.
- `admin` protegido: no se puede desactivar a sí mismo ni quitarse el rol.
- Como `Role` no se edita por UI, el trade-off es: menos flexibilidad a cambio de menos superficie de ataque y menos pantallas.

### 6.4 Endpoints de identidad y usuarios

| Método y ruta | Permiso |
|---|---|
| `POST /auth/login` · `POST /auth/logout` | Público (rate limit) |
| `GET /me` · `GET /me/permissions` | Sesión |
| `GET /users` · `POST /users` · `PATCH /users/:id` | `gestionar_usuarios` |

Desactivar un usuario borra sus sesiones (corte inmediato).

---

## 7. Seguridad — checklist aplicado

| # | Requisito | Implementación concreta | Fase |
|---|---|---|---|
| 1 | Oculta las claves API | Variables de entorno en Render/Vercel; nunca en el repo ni en el bundle del frontend; `.env.example` sin valores | 1 |
| 2 | Elimina secretos de Git | `gitleaks` en CI y pre-commit; si algo se filtró, rotar y reescribir historial | 1 |
| 3 | Activa RLS | **MySQL no tiene RLS nativo.** Equivalente: todas las consultas pasan por repositorios que aplican filtros de propiedad/permiso; nunca se consulta Prisma desde rutas directamente. Tests que verifican el aislamiento | 2–3 |
| 4 | Cifra datos sensibles | Credenciales de Drive (refresh token / JSON de servicio) cifradas con AES-256-GCM, llave en variable de entorno. TLS en la conexión a MySQL | 7 |
| 5 | Fuerza autenticación del servidor | Hook global deny-by-default; autorización siempre en backend, la UI solo oculta | 2 |
| 6 | Restringe acceso a registros | `requirePermission` por ruta + filtros en repositorio | 2–3 |
| 7 | Bloquea manipulación de campos | Esquemas zod **estrictos** (`.strict()`); DTOs de entrada separados de modelos Prisma (anti *mass assignment*) | 3 |
| 8 | Protege cookies de sesión | `HttpOnly`, `Secure`, `SameSite=Lax`, prefijo `__Host-`; mismo origen vía proxy | 2 |
| 9 | Hashea contraseñas | scrypt (sección 6.2); prohibido MD5/SHA simple | 2 |
| 10 | Limita intentos de inicio | Rate limit por IP y por cuenta + bloqueo temporal progresivo + auditoría `login_failed` | 2 |
| 11 | Protección contra bots | Cloudflare Turnstile en login (plan gratuito) | 2 |
| 12 | Monitoriza consultas de DB | Eventos de query de Prisma: log de consultas lentas (> umbral) y errores | 8 |
| 13 | Valida todas las entradas | zod en body, query y params; validación de CSV fila por fila | 3 |
| 14 | Escapa contenido del usuario | Render con Satori (no interpreta HTML); en frontend, sin `innerHTML` con datos de usuario; neutralizar fórmulas en cualquier CSV exportado (`=`, `+`, `-`, `@`) | 4–6 |
| 15 | Restringe subida de archivos | Lista blanca (PNG, JPG, WebP, SVG), tamaño máximo, verificación de *magic bytes*, **SVG sanitizado** (DOMPurify/`svgo`: sin `<script>`, sin eventos, sin referencias externas) | 3 |
| 16 | Limita respuestas de API | Paginación obligatoria (máx. 100), campos acotados, límites de tamaño de body | 3 |
| 17 | Añade cabeceras de seguridad | `helmet`/equivalente en API; CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors` en `vercel.json` | 1 |
| 18 | Fuerza HTTPS | Render y Vercel ya redirigen; HSTS; cookies `Secure` | 1 |
| 19 | Escanea dependencias | Dependabot + `pnpm audit` en CI + (opcional) CodeQL | 1 |

---

## 8. Motor de render y exportación

### 8.1 Pipeline de render

```text
FichaDTO + Template
      │
      ▼
 packages/ficha-render  (función pura)  → árbol de elementos flex (Satori)
      │
      ├─► Satori → SVG ──► resvg ──► PNG  (@2x opcional)
      └─► SVG ──► PDF (vectorial, p. ej. svg-to-pdfkit)
```

- **Dos columnas = `flex` horizontal**; cada columna es un `flex` vertical con los bloques en el orden de `layout`.
- Fuentes de marca empaquetadas en el repo y cargadas al arranque.
- Imágenes (fondo, producto, íconos): se descargan una vez, se normalizan con `sharp` y se cachean en `/tmp` por `sha256`.
- Trade-off del PDF: vectorial (nítido, ligero) vs. raster (idéntico al PNG pero más pesado). Se decide en el spike con una ficha real.

### 8.2 Exportación masiva

1. El usuario selecciona fichas (filtro, selección manual o "todas") y formatos.
2. `POST /exports` crea `ExportJob` + un `ExportItem` por ficha y formato.
3. Un *worker* en el mismo proceso toma ítems pendientes con **concurrencia baja (2)** para cuidar la RAM.
4. Por cada ítem: renderiza → sube a Drive → registra `driveFileId` y `checksum` → borra el temporal.
5. El frontend consulta el progreso por *polling* (esto además mantiene despierto el servicio gratuito mientras corre el job).
6. Reintentos con *backoff* exponencial (máx. 3); los fallos quedan visibles y se pueden reintentar solos.

**Idempotencia:** si `(fichaId, fichaVersion, formato)` ya está subido, se omite. Así un re-export solo procesa lo que cambió y un reinicio del servidor no duplica trabajo.

### 8.3 Subida a Drive

- Estructura sugerida: `Fichas técnicas / {fecha o lote} / png | pdf /`, nombre de archivo `{referencia}.png|pdf`.
- Actualizar archivos existentes (buscar por nombre + carpeta) en vez de crear duplicados.
- Subida resumible, respeto de cuotas (límite de peticiones por segundo) con *backoff*.
- **Volumen estimado** (a verificar): un export completo de 500 fichas en PNG + PDF puede estar en el orden de 1–3 GB. Definir política de lotes versionados vs. sobrescritura para no agotar la cuota.

### 8.4 Consideraciones del plan gratuito de Render

- El servicio se duerme tras inactividad → primer request lento ("cold start"). Mitigar con la pantalla de estado y un *health check* externo si se acepta el trade-off.
- Disco efímero → por eso D9.
- Memoria limitada → concurrencia baja, imágenes redimensionadas, sin Chromium.
- Si el volumen o los tiempos no cumplen en el spike, el plan B es un plan de pago básico o mover solo el worker de render.

---

## 9. Actualizador masivo por CSV

**Flujo:** subir → **vista previa (dry-run)** → corregir → confirmar → aplicar.

- **Clave de upsert:** `referencia`. Si existe se actualiza; si no, se crea (configurable: "solo actualizar").
- **Columnas:** `referencia, titular, caracteristicas, tag, fondo, producto, iconos_uno, iconos_dos`; los íconos van como **slugs separados por `|`**.
- **Compatibilidad con Excel en Colombia:** detectar delimitador `;` o `,`, UTF-8 con/sin BOM.
- **Validación por fila:** zod + existencia de tag/íconos/assets; reporte descargable con fila, columna y motivo del error.
- **Aplicación:** por lotes transaccionales; las filas válidas se aplican aunque otras fallen (configurable "todo o nada").
- **Versionado:** cada cambio genera `FichaVersion`, y las fichas modificadas quedan marcadas como "pendientes de re-exportar".
- **Límites:** tamaño máximo de archivo y de filas (p. ej. 2 000); rate limit en el endpoint.
- Plantilla CSV de ejemplo descargable desde la UI y exportación del estado actual a CSV (con neutralización de fórmulas).

---

## 10. Frontend (Astro)

### 10.1 Páginas

| Página | Roles |
|---|---|
| `/login` | Público |
| `/fichas` (listado, filtros, selección múltiple) | Todos |
| `/fichas/[id]` (vista) · `/fichas/[id]/editar` (editor) | Ver: todos · Editar: creador/admin |
| `/importar` | creador/admin |
| `/exportaciones` (historial y progreso) | creador/admin (visitante solo si tiene `descargar_ficha`) |
| `/assets` · `/iconos` | creador/admin |
| `/usuarios` · `/integraciones` | admin |

### 10.2 Editor

- Layout de **2 columnas**: izquierda información (titular, íconos 1, referencia, características, íconos 2, tag), derecha producto.
- **Drag and drop** con `dnd-kit` (listas ordenables, mover bloques entre columnas); teclado accesible.
- Paneles de edición por bloque; selector de íconos desde la biblioteca; selector de assets.
- **Vista previa fiel:** botón "Previsualizar render final" que pide el PNG real al backend (mismo motor que la exportación). La vista en vivo es HTML; el trade-off es posible diferencia mínima, controlada con pruebas de regresión visual (sección 13).
- Guardado con control de versión optimista (`version`): si otro usuario editó, responde 409 y se ofrece recargar.
- Componentes reutilizables: `BlockList`, `IconGrid`, `AssetPicker`, `FichaCanvas`, `ExportProgress`, `CsvPreviewTable`.

---

## 11. CI/CD y entornos

### 11.1 Entornos

| Entorno | Front | Back | BD |
|---|---|---|---|
| Local | `astro dev` | `tsx watch` | SQLite |
| Preview (PR) | Vercel preview | — (apunta a staging) | — |
| Staging (opcional) | Vercel | Render | MySQL de pruebas |
| Producción | Vercel | Render | MySQL Hostinger |

### 11.2 Pipeline (GitHub Actions)

```text
PR → lint → typecheck → tests (SQLite) → tests integración (servicio MySQL)
   → build → gitleaks → pnpm audit → [snapshot tests de render]
merge a main → Render y Vercel despliegan automáticamente
               (Render configurado para desplegar solo si pasa el CI)
```

- Ramas: `main` (producción), ramas cortas por funcionalidad, PR obligatorio con CI verde.
- Secretos solo en variables de entorno de cada plataforma.

### 11.3 Migraciones con base de datos dual (trade-off clave)

Prisma ata las migraciones al proveedor, así que no se pueden reutilizar entre SQLite y MySQL.

- **Local/tests:** `prisma db push` contra SQLite (rápido, descartable).
- **Fuente de verdad de migraciones:** se generan y versionan contra **MySQL** (Docker local o servicio en CI).
- **Producción:** `prisma migrate deploy` al arrancar el servicio (el *pre-deploy command* de Render suele ser de pago).
- **Riesgo:** diferencias de comportamiento SQLite vs. MySQL (collation, longitudes, case-sensitivity). Mitigación: suite de integración corriendo contra MySQL en CI.
- **Conexión Render → Hostinger:** MySQL remoto exige autorizar IPs, y Render gratis no ofrece IP de salida fija. Probar en el spike; alternativas: comodín de acceso + TLS + usuario de privilegios mínimos (menos seguro) o BD gestionada que acepte conexiones externas.

---

## 12. Fases de implementación

> Estimaciones orientativas (días hábiles) para 1 desarrollador + asistente de código. Total ≈ **8–10 semanas**.

### Fase 0 — Spike y decisiones (3–4 días)

**Objetivo:** reducir los riesgos de las decisiones 🔬 antes de construir.

- [ ] Prototipo de render de **1 ficha real** con Satori+resvg → PNG y PDF; medir tiempo y RAM en Render gratis.
- [ ] Prueba de subida a Drive (cuenta de servicio sobre Unidad Compartida vs. OAuth) incluyendo cuota.
- [ ] Conexión Render → MySQL Hostinger (IPs, TLS, latencia).
- [ ] Proxy same-origin Vercel → Render funcionando con una cookie de prueba.
- [ ] Generación de schema Prisma dual (sqlite/mysql) y primer ciclo de migración.
- [ ] ADRs escritos en `docs/adr/`.

**Criterio de salida:** render de ≤ 2 s por ficha y ≤ 400 MB de RAM; Drive y MySQL accesibles desde Render; decisión D1/D6/D8 cerrada.

### Fase 1 — Fundaciones (3–4 días)

- [ ] Monorepo pnpm, TypeScript estricto, lint, formateo.
- [ ] Esqueleto de capas en `apps/api`; `packages/shared`.
- [ ] Configuración tipada por entorno; logging estructurado; `/health`.
- [ ] CI completo (sección 11.2); Dependabot; gitleaks.
- [ ] Cabeceras de seguridad y HTTPS/HSTS.
- [ ] Despliegue vacío en Render y Vercel.

**DoD:** un PR pasa por CI y se despliega solo; sin secretos en el repo.

### Fase 2 — Autenticación y RBAC (3–4 días)

- [ ] Tablas de identidad, seed de 3 roles y permisos.
- [ ] `password.ts` (scrypt), `AuthService`, sesiones, cookie.
- [ ] Hook deny-by-default, `Authorizer`, `requirePermission`.
- [ ] Rate limit, bloqueo temporal, Turnstile.
- [ ] Endpoints de login/logout/me/users; auditoría.
- [ ] Páginas de login y usuarios; `session.ts` en frontend.

**DoD:** tests de autorización (401/403) por rol; desactivar usuario invalida sesión; cero MD5.

### Fase 3 — Catálogo y assets (4–5 días)

- [ ] Modelo de fichas, tags, íconos, assets, plantillas.
- [ ] CRUD con zod estricto, paginación, soft delete, versionado.
- [ ] Subida de assets con validaciones y sanitización de SVG.
- [ ] Biblioteca de íconos y selector.
- [ ] Listado de fichas con filtros y búsqueda.

**DoD:** un creador puede crear/editar una ficha completa; un visitante solo la ve.

### Fase 4 — Editor visual (6–8 días)

- [ ] Isla React con layout de 2 columnas.
- [ ] Drag and drop entre y dentro de columnas; persistencia de `layout`.
- [ ] Paneles de edición, selector de íconos/assets.
- [ ] Control de versión optimista y manejo del 409.
- [ ] Accesibilidad básica del DnD (teclado).

**DoD:** reordenar, guardar y recargar conserva el layout.

### Fase 5 — Motor de render y exportación individual (5–6 días)

- [ ] `packages/ficha-render` (función pura) + fuentes de marca.
- [ ] Adaptador `FichaRenderer` (PNG y PDF); caché de imágenes.
- [ ] Endpoint de render individual con rate limit.
- [ ] Vista previa fiel en el editor.
- [ ] Tests de regresión visual con imágenes de referencia.

**DoD:** el render del editor y el exportado coinciden dentro de la tolerancia acordada.

### Fase 6 — Actualizador masivo CSV (4–5 días)

- [ ] Parser con detección de delimitador/encoding.
- [ ] Dry-run con reporte de errores; aplicación por lotes.
- [ ] UI de vista previa, plantilla descargable y exportación del estado.
- [ ] Marcado de fichas pendientes de re-exportar.

**DoD:** importar 500 filas en < 1 min con reporte claro; reimportar el mismo archivo no cambia nada (idempotente).

### Fase 7 — Exportación masiva + Drive (6–8 días)

- [ ] `ExportJob/ExportItem`, `JobQueue` en BD, worker con concurrencia 2.
- [ ] Integración Drive (carpetas, subida resumible, actualización sin duplicar).
- [ ] Credenciales cifradas; pantalla de integraciones (admin).
- [ ] Progreso, reintentos, cancelación, re-export incremental.
- [ ] Pantalla de exportaciones.

**DoD:** exportar 500 fichas (PNG+PDF) termina sin intervención, sobrevive a un reinicio y no duplica archivos.

### Fase 8 — Endurecimiento y salida a producción (5–7 días)

- [ ] Auditoría de seguridad contra la sección 7.
- [ ] Monitoreo de consultas lentas y errores; alertas básicas.
- [ ] Pruebas de carga ligeras y de memoria con las 500 fichas reales.
- [ ] Runbook (despliegue, rollback, rotación de secretos, qué hacer si Drive falla).
- [ ] UAT con usuarios reales; ajustes; carga inicial de datos.

**DoD:** checklist de seguridad completo, runbook publicado y export completo validado por el usuario.

---

## 13. Estrategia de pruebas

| Nivel | Qué cubre | Dónde corre |
|---|---|---|
| Unitarias | `Authorizer`, hash, validadores, `ficha-render` puro, parser CSV | SQLite/memoria |
| Integración | Rutas HTTP, repositorios, import/export, cola | SQLite y **MySQL en CI** |
| Contrato | Esquemas de `packages/shared` compartidos front/back | CI |
| Regresión visual | PNG de referencia por plantilla/ficha tipo (tolerancia por píxel) | CI |
| E2E | Login → crear ficha → importar CSV → exportar (Drive simulado) | CI |
| Manual / UAT | Subida real a Drive con 500 fichas | Staging |

---

## 14. Riesgos

| # | Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|---|
| R1 | Render no cabe en RAM/tiempo del plan gratuito | Media | Alto | Spike en Fase 0; concurrencia baja; plan B de pago o worker aparte |
| R2 | Diferencia visual entre editor y exportado | Media | Medio | Preview con el mismo motor; tests de regresión visual |
| R3 | Cuota/permisos de Drive con cuenta de servicio | Media | Alto | Unidad Compartida u OAuth; validar en Fase 0 |
| R4 | Render no puede conectarse a MySQL de Hostinger (IPs) | Media | Alto | Probar en Fase 0; TLS + usuario mínimo; plan alterno de BD |
| R5 | Cookies bloqueadas entre Vercel y Render | Alta si no se mitiga | Alto | Proxy same-origin o dominio propio (D5) |
| R6 | Divergencia SQLite vs. MySQL | Media | Medio | Evitar features específicas; CI contra MySQL |
| R7 | Cold start de Render afecta la experiencia | Alta | Bajo–Medio | Mensaje de carga, health check, o plan de pago |
| R8 | Job de exportación interrumpido por reinicio | Media | Medio | Cola en BD e idempotencia por ítem |
| R9 | SVG malicioso subido por un usuario | Baja | Alto | Sanitización estricta y renderizado sin ejecución de scripts |
| R10 | Crecimiento del almacenamiento en Drive | Media | Medio | Política de lotes/sobrescritura y retención |

---

## 15. Preguntas abiertas

1. **Tamaño y plantillas:** ¿una sola plantilla con tamaño fijo (p. ej. 1080×1350) o varias? ¿Hay diseño/fuentes de marca definidos?
2. **Visitante:** ¿puede descargar fichas o solo verlas? ¿Puede exportar de forma individual?
3. **Creador:** ¿edita cualquier ficha o solo las suyas?
4. **Drive:** ¿hay Google Workspace con Unidad Compartida o es una cuenta personal? ¿Estructura de carpetas deseada (por fecha, categoría, marca)?
5. **Assets de producto:** ¿dónde viven hoy las imágenes (WooCommerce, Hostinger, otro)? ¿Se referencian por URL o se suben a la plataforma?
6. **Origen de los datos:** ¿las 500 fichas ya existen en algún formato (Excel, ERP) para la carga inicial?
7. **Tags:** ¿lista cerrada (lanzamiento, promocional, …) o ampliable por el creador?
8. **Plan de infraestructura:** ¿se acepta pasar a un plan de pago de Render si el spike lo exige?
9. **Dominio propio:** ¿se puede usar un dominio de la empresa para `app.` y `api.` (alternativa al proxy)?

---

## 16. Cronograma resumen

| Fase | Contenido | Duración est. | Acumulado |
|---|---|---|---|
| 0 | Spike y decisiones | 3–4 d | ~1 sem |
| 1 | Fundaciones + CI/CD | 3–4 d | ~1.5 sem |
| 2 | Auth y RBAC | 3–4 d | ~2.5 sem |
| 3 | Catálogo y assets | 4–5 d | ~3.5 sem |
| 4 | Editor visual | 6–8 d | ~5 sem |
| 5 | Motor de render | 5–6 d | ~6 sem |
| 6 | CSV masivo | 4–5 d | ~7 sem |
| 7 | Exportación + Drive | 6–8 d | ~8.5 sem |
| 8 | Endurecimiento y salida | 5–7 d | ~10 sem |

**Camino crítico:** Fase 0 → 5 → 7. Las fases 4 y 6 pueden avanzar en paralelo una vez cerrada la 3.
