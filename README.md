# A-specimg — Fichas técnicas JLC

Plataforma interna para **diseñar, mantener y exportar fichas técnicas de producto**
(~500 fichas) con exportación a PNG/PDF y actualización masiva por CSV.

Esta etapa entrega la **base del sistema**: identidad propia, sesiones en servidor,
roles/permisos (RBAC), biblioteca de fichas con editor visual, importación CSV,
exportación PNG/PDF y biblioteca de assets.

---

## Stack

| Capa | Tecnología | Despliegue |
|---|---|---|
| Frontend | Astro 7 (estático) + TypeScript | Vercel (free) |
| Backend | Node 22 + Fastify 5 + TypeScript | Render (free) |
| Base de datos | SQLite (local) · MySQL/Hostinger (producción) vía Prisma | — |
| Sesiones | Cookie HttpOnly + fila opaca en base (sin JWT) | — |

> ⚠️ **Node ≥ 22.23.4** (lo exige Astro 7). Verifica con `node -v`.
> En Windows con un Node anterior, `pnpm dev` / `pnpm build` usan
> `frontend/scripts/astro.mjs`, que busca un Node compatible en `ASTRO_NODE`,
> el instalado por `pnpm env use --global 22.23.5` o el portátil de
> `%LOCALAPPDATA%\nodejs\22.23.5`.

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
| `GET /api/grupos` | `ver_ficha` | Grupos con su presentación y conteo |
| `POST /api/grupos` | `editar_ficha` | Crear grupo |
| `PATCH /api/grupos/:id` | `editar_ficha` | Nombre, color, orden, logos y fondo |
| `DELETE /api/grupos/:id` | `eliminar_ficha` | Elimina el grupo (las fichas quedan sin grupo) |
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
- **SKU**: código único de producto; se muestra debajo de la referencia y se
  edita en el panel de contenido (la referencia sigue siendo la clave del CSV).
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
- **Imágenes**: `productoUrl` acepta PNG/JPG subidos desde el editor (botón
  *Subir PNG*) o una URL http(s)/data. Sin imagen se dibuja un marco de reserva.

Los 5 ejemplos del seed (`AIR FRYER`, `TELEVISOR`, `PARLANTE`, `VITRINA`,
`NEVERA`) reproducen la composición de las fichas de diseño. El seed **no
sobrescribe** fichas existentes.

### Exportación y Google Drive

- **PNG**: se rasteriza en el navegador (`html-to-image`) a 2× (2160×2700) y se
  descarga como `referencia.png`.
- **PDF**: abre `/imprimir?ids=…`, una página 1080×1350 por ficha; se guarda con
  el diálogo de impresión del navegador.
- **Drive**: la misma pantalla permite subir los PNG. Requiere:
  1. `GOOGLE_SERVICE_ACCOUNT_JSON` en el backend (JSON crudo o base64).
  2. La carpeta de Drive compartida con el `client_email` como Editor.
  3. `drive.enabled=true` y `drive.folderId` guardados en Integraciones.

| Endpoint | Permiso | Qué hace |
|---|---|---|
| `GET /api/drive/status` | `exportar_masivo` | Valida credenciales y acceso a la carpeta |
| `POST /api/drive/upload` | `exportar_masivo` | Sube/actualiza por nombre (`referencia.png`) y devuelve el enlace |

Si falta cualquier requisito, el estado responde `ok:false` con el motivo y el
botón «Subir a Drive» queda deshabilitado (la exportación local sigue funcionando).

### Presentación (por grupo)

La decoración **no es por ficha**: vive en el grupo y se aplica a todas sus
fichas. Se edita desde la biblioteca (`/fichas` → grupo → *Presentación*).

| Campo | Formato | Qué hace |
|---|---|---|
| `headerUrl` | SVG cuadrado | Logo del encabezado; reemplaza la marca JLC |
| `headerX` | 0–900 px | Desplazamiento horizontal del logo en el lienzo |
| `headerScale` | 0.3–2.5 | Escala del logo |
| `footerUrl` | SVG cuadrado | Logo del pie de la ficha |
| `footerX` / `footerScale` | idem | Posición y escala del logo del pie |
| `fondoUrl` | WebP 1080 × 1350 | Fondo a sangre (oculta piso y grano) |

- El encabezado y el pie son **contenedores cuadrados** (170 px y 140 px de
  base): el logo nunca se estira a todo el ancho.
- La ficha **no lleva bandas ni firma**: el lienzo es fondo + contenido + los
  logos que subas. Si no hay logo de encabezado se dibuja la marca JLC en tinta.
- El diálogo del grupo incluye vista previa en vivo con los controles de
  posición y escala.
- Los archivos se suben a `POST /api/media` y se guardan por hash SHA-256 en
  `MEDIA_DIR`; se sirven en `/api/media/<sha>.<ext>` con caché inmutable.
- **Validación**: SVG de hasta 1.5 MB sin `<script>`, `foreignObject`, eventos
  `on*` ni referencias externas; WebP/PNG/JPG de hasta 6 MB con *magic bytes*
  (también para la imagen de producto).
- En Render el disco es efímero: para producción usa un volumen persistente o
  mueve los archivos a S3/Drive.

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
- **Sesión opaca**: en la cookie va un token de 32 bytes hex y en la tabla
  `Session` solo su **SHA-256**. Cookie `HttpOnly`, `SameSite=Lax`, `Secure` y
  prefijo `__Host-` en producción. No hay JWT.
- **Deny by default**: todo endpoint exige sesión salvo allowlist explícita
  (`/health`, `/auth/login`, `/auth/logout`).
- **RBAC** con `Authorizer` puro y `PermissionResolver` sin caché (un cambio de
  rol aplica en la siguiente petición).
- Bloqueo temporal de cuenta tras 5 intentos fallidos + rate limit de login
  (10/min, 300/min global) y **campo trampa** (honeypot) anti-bots en el login.
- **CSRF**: `SameSite=Lax` + validación de `Origin` en métodos que mutan estado.
- Bloquea manipulación de campos con zod estricto (sin `default` en updates
  parciales, para no resetear lo no enviado).
- Subidas restringidas: SVG/WebP/PNG/JPG por *magic bytes*, límite de tamaño,
  SVG saneado (sin scripts ni referencias externas), servido con CSP restrictiva
  y rate limit propio. Subida a Drive con tipo y *magic bytes* verificados.
- URLs de imagen validadas (sin comillas, espacios ni controles) y el editor
  construye el DOM con APIs seguras (sin `innerHTML` con datos del usuario).
- Las respuestas JSON de la API llevan `Cache-Control: no-store`.
- Nunca se devuelve `passwordHash`; el hash no sale de la base. Las claves de
  Google viven solo en variables de entorno del servidor.
- Desactivar un usuario o cambiarle la clave **borra sus sesiones**.
- Auditoría de `login`, `login_failed`, `logout`, `user_create`, `user_update`
  y de accesos denegados (`authz.denied`).
- Consultas lentas (>200 ms) registradas vía eventos de Prisma.
- Cabeceras de seguridad en Vercel (`vercel.json`) y Helmet en la API.
- Deshabilitar el último admin está bloqueado; nadie puede auto-desactivarse.

### Avisos de dependencias

- **Frontend**: `astro@7.4.x` corrige el aviso crítico de Astro 6 (RCE vía AVIF,
  `>= 7.2.8`). Quedan 3 avisos **moderados**; `pnpm audit --audit-level=high` pasa.
- **Backend**: `@prisma/config` (CLI) arrastra `effect` y `deepmerge-ts`
  transitivos con avisos altos sin versión corregida aguas arriba. Afectan a la
  CLI de Prisma, no al cliente en tiempo de ejecución.

`pnpm audit --audit-level=high` corre en CI como reporte (`continue-on-error`).

---

## Despliegue

Esquema recomendado: **frontend en Vercel** (estático) + **backend en Hostinger**
(Node.js, proceso persistente) + **MySQL de Hostinger**.

### 1. Backend en Hostinger (Node.js)

Hostinger soporta **Fastify** y **Node 22/24**, así que corre tal cual.

- **Archivos:** sube el contenido de `backend/` (o clona el repo y apunta el
  directorio de la app a `backend`).
- **Instalación:** `pnpm install` **con devDependencies** (hacen falta `prisma`
  y `typescript` para compilar). Si el panel define `NODE_ENV=production` antes
  de instalar, usa `pnpm install --prod=false` o ejecuta el build primero.
- **Build:** `pnpm build` → genera `schema.prisma` según `DATABASE_URL`,
  ejecuta `prisma generate` y compila a `dist/`.
- **Startup file:** `dist/index.js`.
- **Variables de entorno** (panel de Hostinger):

  ```env
  NODE_ENV=production
  PORT=<el que asigne Hostinger; si no, 3000>
  DATABASE_URL=mysql://usuario:clave@localhost:3306/basededatos
  COOKIE_SECRET=<32+ caracteres aleatorios>
  APP_ORIGINS=https://tu-app.vercel.app
  TRUST_PROXY=true
  MEDIA_DIR=/home/USUARIO/domains/tudominio.com/media
  MEDIA_MAX_MB=8
  GOOGLE_SERVICE_ACCOUNT_JSON=<json de la cuenta de servicio, opcional>
  ```

  `MEDIA_DIR` debe ser una **ruta absoluta fuera del directorio de la app**:
  así las imágenes subidas sobreviven a los redeploys. Crea la carpeta y dale
  permisos de escritura.

- **Primera puesta en marcha** (por SSH/Terminal del panel):
  ```bash
  pnpm db:generate
  npx prisma db push        # crea/actualiza las tablas en MySQL
  pnpm db:seed              # 3 roles, admin inicial y fichas de ejemplo
  ```
  Guarda la clave que imprime el seed (o define `SEED_ADMIN_PASSWORD` antes).

- El backend escucha en `0.0.0.0` y lee `PORT`, que es lo que espera el proxy de
  Hostinger. No hace falta ningún adaptador: es un Fastify normal.

### 2. Frontend en Vercel

- Root directory: `frontend` · Build: `pnpm build` · Output: `dist`.
- Edita `frontend/vercel.json` y reemplaza el destino del rewrite por tu dominio
  real del backend:
  ```json
  { "source": "/api/:path*", "destination": "https://api.tudominio.com/api/:path*" }
  ```
- El rewrite hace que `/api/*` sea **same-origin**: la cookie `HttpOnly`
  (`__Host-specimg_session` en producción) queda first-party y `SameSite=Lax`
  funciona sin CORS.

### 3. CI/CD (GitHub Actions)

Workflow: `.github/workflows/deploy.yml` (push/PR a `main`).

- **`changes`**: `dorny/paths-filter` detecta si cambió `frontend/**` o `backend/**`.
- **`ci-backend`**: instala, genera Prisma con SQLite, `typecheck` y tests.
- **`ci-frontend`**: instala, tests del parser CSV y `build`.
- **`deploy-frontend`**: Vercel CLI (`pull` → `build` → `deploy --prebuilt`).
- **`deploy-backend`**: FTP (código) o SSH (compila en el servidor).

**Secrets** (Settings → Secrets → Actions):

| Secret | Uso |
|---|---|
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Deploy del frontend |
| `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` | Backend por FTP |
| `SSH_HOST`, `SSH_USERNAME`, `SSH_PRIVATE_KEY` | Backend por SSH (opcional) |

**Variables** (Settings → Variables → Actions):

| Variable | Uso |
|---|---|
| `DEPLOY_METHOD=ssh` | Compila y reinicia en el servidor (recomendado) |
| `SSH_APP_DIR` | Ruta absoluta del backend en el servidor |
| `FTP_SERVER_DIR` | Carpeta remota del backend (por defecto `/api/`) |

> **Node por FTP**: sí se puede subir el código, pero **no** `node_modules` ni
> `dist`: el motor de Prisma y los binarios son específicos de Linux y deben
> generarse en el servidor. El job de FTP deja el resumen con los comandos
> (`pnpm install --prod=false`, `pnpm build`, `npx prisma db push`,
> `touch tmp/restart.txt`). Si el plan tiene SSH, usa `DEPLOY_METHOD=ssh` y el
> workflow lo hace solo.

---

### Alternativa

Render (free) sigue sirviendo como backend, pero se duerme por inactividad y su
disco es efímero (las imágenes subidas se pierden). Hostinger evita ambos
problemas porque el proceso y el disco son persistentes.

---

## Licencia

Este proyecto está licenciado bajo **Creative Commons
Atribución-NoComercial-CompartirIgual 4.0 Internacional (CC BY-NC-SA 4.0)**.
El texto completo está en [`LICENSE`](./LICENSE).

**Puedes:**

- ✅ Usar, copiar y compartir el proyecto.
- ✅ Modificarlo, mejorarlo y publicar tus cambios.

**Con estas condiciones:**

- **Atribución (BY):** debes citar al autor original (**Niok-nk**) e indicar los
  cambios realizados, enlazando a la licencia.
- **NoComercial (NC):** no se permite uso comercial (venderlo, cobrar por
  acceso o integrarlo en un producto/servicio que genere ingresos).
- **CompartirIgual (SA):** los *forks* y trabajos derivados que se distribuyan
  deben mantener exactamente esta misma licencia **CC BY-NC-SA 4.0**; no se
  puede cerrar el código ni quitar la restricción no comercial.

> ⚠️ **No es una licencia de código abierto (OSI).** Al restringir el uso
> comercial no cumple la definición de *Open Source*; el código es visible y
> modificable, pero no libre para explotación comercial. Creative Commons
> recomienda licencias específicas de software cuando el código es el núcleo del
> producto.

**Resumen y texto legal:**
<https://creativecommons.org/licenses/by-nc-sa/4.0/>

> Nota: esto describe la licencia del proyecto, no constituye asesoría jurídica.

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
