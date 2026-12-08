# A-specimg — Fichas técnicas JLC

Plataforma interna para **diseñar, mantener y exportar fichas técnicas de producto**
(~500 fichas) con exportación a PNG/PDF y actualización masiva por CSV.

Esta etapa entrega la **base del sistema**: identidad propia, sesiones en servidor,
roles/permisos (RBAC) y administración de usuarios, con el sistema de diseño ya
alineado a las fichas de referencia (`referencias/`).

---

## Stack

| Capa | Tecnología | Despliegue |
|---|---|---|
| Frontend | Astro 6 (estático) + TypeScript | Vercel (free) |
| Backend | Node 22 + Fastify 5 + TypeScript | Render (free) |
| Base de datos | SQLite (local) · MySQL/Hostinger (producción) vía Prisma | — |
| Sesiones | Cookie HttpOnly + fila opaca en base (sin JWT) | — |

> ⚠️ **Node ≥ 22.12.0** (lo exige Astro 6). Verifica con `node -v`.

---

## Estructura

```text
/
├─ frontend/                 # Astro
│  ├─ src/components/        # ui/ (Icon), layout/ (AppShell), brand/ (LogoJlyrb)
│  ├─ src/layouts/           # BaseLayout (documento HTML + fuentes + estilos)
│  ├─ src/lib/               # api.ts (cliente tipado), session.ts, nav.ts
│  ├─ src/pages/             # login, panel, usuarios, 404
│  ├─ src/styles/            # tokens.css + global.css (sistema de diseño)
│  └─ vercel.json            # proxy /api/* -> Render + cabeceras de seguridad
│
├─ backend/                  # API Fastify
│  ├─ prisma/
│  │  ├─ schema.template.prisma   # modelo dual sqlite/mysql
│  │  └─ seed.ts                  # roles, permisos y admin inicial
│  ├─ scripts/generate-schema.mjs # elige el proveedor según DATABASE_URL
│  └─ src/
│     ├─ domain/             # puro: errores, rbac, password (scrypt), authorizer
│     ├─ application/        # casos de uso: AuthService, UserService
│     ├─ infrastructure/     # Prisma: repositorios, resolver de permisos, auditoría
│     ├─ http/               # plugin auth (deny-by-default), guards, rutas
│     └─ container.ts        # composición de dependencias
│
├─ docs/                     # plan de implementación
└─ referencias/              # fichas de diseño (fuente visual)
```

**Regla de dependencias:** `http → application → domain`; `infrastructure`
implementa los puertos declarados en `domain/ports.ts`. El dominio no importa
Prisma ni HTTP.

---

## Puesta en marcha

### 1. Backend

```bash
cd backend
cp .env.example .env        # ajusta COOKIE_SECRET y DATABASE_URL
pnpm install
pnpm db:push                # genera schema.prisma (sqlite) y crea dev.db
pnpm db:seed                # 3 roles, 9 permisos y usuario admin
pnpm dev                    # http://localhost:3000
```

Sin `SEED_ADMIN_PASSWORD`, el seed genera una clave aleatoria y la imprime **una sola vez**.
En local el `.env` de ejemplo trae `admin / Admin.2026.Specimg` (cámbialo).

### 2. Frontend

```bash
cd frontend
pnpm install
pnpm dev                    # http://localhost:4321
```

El proxy de Vite (`astro.config.mjs`) reenvía `/api/*` a `localhost:3000`, así la
cookie es first-party igual que en producción.

---

## API

| Método y ruta | Acceso | Descripción |
|---|---|---|
| `GET /health` | Público | Estado del servicio |
| `POST /api/auth/login` | Público · 10/min | Login por `coduser` o correo; setea la cookie |
| `POST /api/auth/logout` | Público | Invalida la sesión y borra la cookie |
| `GET /api/me` | Sesión | Identidad + permisos efectivos |
| `GET /api/users` | `gestionar_usuarios` | Listado (máx. 200) |
| `POST /api/users` | `gestionar_usuarios` | Alta con rol |
| `PATCH /api/users/:id` | `gestionar_usuarios` | Rol, estado, nombre o clave |
| `GET /api/meta/roles` | `gestionar_usuarios` | Catálogo de roles y permisos |
| `GET /api/fichas` | `ver_ficha` | Listado paginado con búsqueda (`q`) |
| `GET /api/fichas/:id` | `ver_ficha` | Detalle de una ficha |
| `POST /api/fichas` | `editar_ficha` | Alta (referencia única) |
| `PATCH /api/fichas/:id` | `editar_ficha` | Actualización con versión optimista (`version`) |
| `DELETE /api/fichas/:id` | `eliminar_ficha` | Archivo lógico (soft delete) |
| `POST /api/media` | `gestionar_assets` | Sube un SVG (encabezado/pie) o WebP (fondo) |
| `GET /api/media/:file` | Público | Sirve el archivo con caché inmutable |

Errores con formato estable: `{ "error": { "code", "message", "details"? } }`
· `401` sin sesión · `403` sin permiso · `409` conflicto · `422` validación.

---

## Fichas

El módulo central. Una ficha es un **lienzo fijo de 1080 × 1350 px** (4:5) con
tres zonas de bloques: `left`, `right` y `bottom`.

- **Bloques**: `titular`, `referencia`, `tag`, `destacado`, `caracteristicas`,
  `iconosUno`, `iconosDos`, `especificaciones`, `sello`, `producto`.
- **Layout** guardado como JSON (`{ left, right, bottom, ratio }`); la
  proporción de columnas va de 30/70 a 70/30.
- **Render**: `components/ficha/FichaSheet.astro` dibuja el lienzo y
  `lib/render-ficha.ts` lo rellena en cliente moviendo los nodos de la
  plantilla oculta (`FichaTemplate.astro`). Una sola fuente de markup para
  listado, detalle y editor.
- **Páginas**: `/fichas` (biblioteca), `/ficha?id=…` (vista) y
  `/editor?id=…` (editor con drag & drop, iconos, especificaciones y vista
  previa en vivo).
- **Versión optimista**: cada `PATCH` envía `version`; si otra persona guardó
  antes, responde `409 version_conflict`.
- **Imágenes**: `productoUrl` acepta http(s) o data URL. Sin imagen se dibuja
  un marco de reserva.

Los 5 ejemplos del seed (`AIR FRYER`, `TELEVISOR`, `PARLANTE`, `VITRINA`,
`NEVERA`) reproducen la composición de `referencias/`. El seed **no sobrescribe**
fichas existentes.

### Presentación (encabezado, pie y fondo)

Cada ficha puede reemplazar la decoración por defecto desde la sección
**Presentación** del editor:

| Campo | Formato | Medida sugerida | Efecto |
|---|---|---|---|
| `headerUrl` | SVG | 1080 × 250 px | Reemplaza la banda navy y la marca JLC |
| `footerUrl` | SVG | 1080 × 220 px | Reemplaza la banda inferior y el CTA |
| `fondoUrl` | WebP | 1080 × 1350 px | Fondo a sangre (oculta piso y grano) |

- Los archivos se suben a `POST /api/media` (multipart) y se guardan por hash
  SHA-256 en `MEDIA_DIR` (`backend/uploads` por defecto).
- **Validación**: SVG de hasta 1.5 MB sin `<script>`, `<foreignObject>`,
  eventos `on*`, `javascript:` ni referencias externas; WebP de hasta 6 MB con
  verificación de *magic bytes*.
- Se sirven en `/api/media/<sha>.<ext>` con `Cache-Control: immutable`; los SVG
  se envían como `image/svg+xml` con CSP `default-src 'none'` (nunca se ejecutan).
- En Render el disco es efímero: para producción hay que usar un volumen
  persistente o mover los archivos a S3/Drive.

---

## Roles y permisos
| Permiso | admin | creador | visitante |
|---|:-:|:-:|:-:|
| `ver_ficha` | ✅ | ✅ | ✅ |
| `descargar_ficha` | ✅ | ✅ | ✅ |
| `editar_ficha` | ✅ | ✅ | — |
| `eliminar_ficha` | ✅ | ✅ | — |
| `gestionar_assets` | ✅ | ✅ | — |
| `importar_csv` | ✅ | ✅ | — |
| `exportar_masivo` | ✅ | ✅ | — |
| `gestionar_usuarios` | ✅ | — | — |
| `configurar_integraciones` | ✅ | — | — |

El catálogo vive en `backend/src/domain/rbac.ts` y el seed es **autoritativo**:
correr `pnpm db:seed` sincroniza la matriz. `admin` es el único rol protegido.

---

## Seguridad implementada

- Claves con **scrypt** (`N=2^15, r=8, p=1`), nunca MD5; política de 12+
  caracteres y re-hash transparente si cambian los parámetros.
- **Sesión opaca** en base (32 bytes hex) con cookie `HttpOnly`, `SameSite=Lax`,
  `Secure` y prefijo `__Host-` en producción. No hay JWT.
- **Deny by default**: todo endpoint exige sesión salvo allowlist explícita
  (`/health`, `/auth/login`, `/auth/logout`).
- **RBAC** con `Authorizer` puro y `PermissionResolver` sin caché (un cambio de
  rol aplica en la siguiente petición).
- Bloqueo temporal de cuenta tras 5 intentos fallidos + rate limit de login.
- **CSRF**: `SameSite=Lax` + validación de `Origin` en métodos que mutan estado.
- Bloquea manipulación de campos con zod estricto (sin `default` en updates
  parciales, para no resetear lo no enviado).
- Subidas restringidas: SVG/WebP por *magic bytes*, límite de tamaño, SVG
  saneado (sin scripts ni referencias externas) y servido con CSP restrictiva.
- Nunca se devuelve `passwordHash`; el hash no sale de la base.
- Desactivar un usuario o cambiarle la clave **borra sus sesiones**.
- Auditoría de `login`, `login_failed`, `logout`, `user_create`, `user_update`.
- Consultas lentas (>200 ms) registradas vía eventos de Prisma.
- Cabeceras de seguridad en Vercel (`vercel.json`) y Helmet en la API.
- Deshabilitar el último admin está bloqueado; nadie puede auto-desactivarse.

---

## Despliegue

**Backend (Render):** root `backend`, build `pnpm install && pnpm db:push && pnpm build`,
start `node dist/index.js`. Variables: `DATABASE_URL` (MySQL), `COOKIE_SECRET`,
`APP_ORIGINS=https://tu-app.vercel.app`, `NODE_ENV=production`, `TRUST_PROXY=true`.
Ejecuta `pnpm db:seed` una vez tras el primer deploy.

**Frontend (Vercel):** root `frontend`, build `pnpm build`, output `dist`.
Edita `frontend/vercel.json` y reemplaza `https://specimg-api.onrender.com` por la
URL real del servicio en Render. El rewrite hace que `/api/*` sea same-origin, así
la cookie sigue siendo first-party.

---

## Próximas fases

1. Motor de render PNG/PDF (Satori + resvg) y exportación individual.
2. Importador CSV con dry-run y reporte por fila.
3. Exportación masiva con cola en base y subida a Google Drive.
4. Subida de assets (fondos e imágenes de producto) con validación y
   sanitización, en lugar de solo URL.
5. Paginación del listado (hoy trae las 100 fichas más recientes).

La vista previa del editor y el futuro render del servidor comparten los tokens
de `src/styles/tokens.css` y `src/styles/ficha.css`.
