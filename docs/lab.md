se usa git para despliegue 

CI/CD


Proyecto tiene que ser modular, componetizado


## Seguridad (solo lo que aplica):

- Oculta las claves API
- Elimina secretos de Git
- Activa RLS
- Cifra datos sensibles
- Fuerza autenticación del servidor
- Restringe acceso a registros
- Bloquea manipulación de campos
- Protege cookies de sesión
- Hashea contraseñas
- Limita intentos de inicio
- Añade protección contra bots
- Monitoriza consultas de DB
- Valida todas las entradas
- Escapa contenido del usuario
- Restringe subida de archivos
- Limita respuestas de API
- Añade cabeceras de seguridad
- Fuerza HTTPS
- Escanea dependencias


backend se exporta en render | version gratis
front se exporta en vercel | version gratis




frontend astro
bacekend node.js
base de datos hybrida pruebas locales en sqlite y en produccion mysql hostinger



---

objetivo, generar fichas tecnicas de productos  y poder exportarlos masivamente 
son 500 fichas= exportar en imagen y en pdf , subida automatizada a drive 


---

```typescript

interface Ficha {
    fondo: URL;
    titular: string;
    iconosuno: // modulo grid por que son varios svg
    referencia: string;
    producto: URL;
    caracteristicas: string;
    iconosdos: ImageBitmap[]; // modulo grid por que son varios svg
    tag: string; // lanzamiento - promocional etc

}


```

actualizador masivo por csv en donde uno pueda actualizar la informacion de las fichas por archivo plano.



frontend

grid dos columnas informacion a la izquierda, derecha producto
opcion de mover y organizar la informacion drag and drop de la ficha



--- 
- Adapta este login a este sistema. hay contraseñas que no debes usar por ejemplo no uses md5. 
- Los roles solo crea Admin, creador y visitante 
- No tomes en cuenta toolset

proyecto C:\Users\DESARROLLO WEB\Documents\NICOLAS\2026\JLyRB\plataforma-central-marketplace\nodeCentralMarket

# Roles y perfiles — implementación en base de datos y backend (es un ejemplo no lo tomes literal. Toma el sistema y logica )

Última actualización: 2026-11-23

Este documento describe cómo quedó implementado el modelo de **usuarios,
roles, permisos y perfiles** de CentralMarket: el esquema Prisma, el seed, el
login propio, las sesiones, el motor de autorización RBAC, los endpoints de
administración y la parte de perfil visible del panel.

## 1. Resumen

- La identidad es **local**: `MarketplaceUser` + `MarketplaceSession`.
- El login acepta **usuario (`coduser`) o correo**; no usa el `id` interno ni la
  cédula.
- Las claves modernas se guardan con **scrypt**; se aceptan claves **MD5
  legadas** de Toolset y se re-hashean al primer login válido.
- Los roles y permisos viven en **MySQL** (Prisma) y se administran con el
  **seed** `prisma/seed.ts`.
- La autorización es **RBAC**: un usuario tiene roles; cada rol tiene permisos;
  los permisos se evalúan con `MarketplaceAuthorizer`.
- Existe un **perfil de usuario** (campos de `MarketplaceUser`) y un **perfil de
  rol** (`MarketplaceRole.viewPages` / `viewColumns` + permisos). No hay una
  tabla `Profile` separada.
- Además del RBAC por permiso, las **columnas de estados** tienen roles
  explícitos (`MarketplaceStatusGroupRole`) y pueden regirse por permiso.

## 2. Modelo de datos

Todo está en `prisma/schema.prisma`. La base es MySQL y el acceso se hace con
Prisma.

### 2.1 `MarketplaceUser` — identidad y perfil

| Campo | Tipo | Uso |
|---|---|---|
| `id` | `String @id` | Identificador interno. **No sirve para login**. |
| `coduser` | `String? @unique` | Código de usuario; identificador de login. |
| `email` | `String?` | Correo; también identificador de login. |
| `name` | `String?` | Nombre visible. |
| `cedula` | `String?` | Documento; se usa para mostrar/importar, no para login. |
| `telefono` | `String?` | Contacto. |
| `cargo` | `String?` | Cargo heredado de Toolset. |
| `passwordHash` | `String?` | `scrypt$...` o MD5 legado. |
| `contrasena2`, `contrasena3` | `String?` | Claves secundarias legadas de Toolset. |
| `hashAlgo` | `String @default("scrypt")` | `scrypt` o `md5`. |
| `active` | `Boolean @default(true)` | Si está inactivo no puede iniciar sesión. |
| `createdAt` | `DateTime @default(now())` | Alta. |
| `roles` | `MarketplaceRoleUser[]` | Roles asignados. |
| `sessions` | `MarketplaceSession[]` | Sesiones activas. |

Notas:

- `coduser` es único a nivel de base. `email` y `cedula` **no** tienen `@unique`;
  la API de usuarios valida duplicados antes de crear.
- El perfil no tiene tabla aparte: estos campos **son** el perfil.
- El login no usa `id` ni `cedula`; solo `coduser` o `email`.

### 2.2 `MarketplaceSession` — sesión opaca

| Campo | Tipo | Uso |
|---|---|---|
| `id` | `String @id` | 32 bytes aleatorios en hex; es el valor de la cookie. |
| `userId` | `String` | Usuario dueño. |
| `expiresAt` | `DateTime` | Vencimiento (12 h). |
| `createdAt` | `DateTime` | Alta. |

Índices por `userId` y `expiresAt`. La sesión se guarda en base; **no hay JWT**.
Al desactivar un usuario se borran sus sesiones.

### 2.3 Roles, permisos y vínculos

#### `MarketplaceRole`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | `String @id @default(cuid())` | Id. |
| `name` | `String @unique` | `admin`, `bodega`, `marketplace_ops`, etc. |
| `description` | `String?` | Descripción. |
| `viewColumns` | `String?` | JSON array de columnas visibles del rol. `null` = default del código. |
| `viewPages` | `String?` | JSON array de páginas visibles del rol. `null` = default del código. |
| `rolePermissions` | `MarketplaceRolePermission[]` | Permisos del rol. |
| `users` | `MarketplaceRoleUser[]` | Usuarios con el rol. |
| `statusGroups` | `MarketplaceStatusGroupRole[]` | Columnas de estado que puede mover. |

#### `MarketplacePermission`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | `String @id @default(cuid())` | Id. |
| `key` | `String @unique` | `ver_pedido`, `facturar`, `gestionar_usuarios`, etc. |
| `description` | `String?` | Descripción para la UI. |

#### `MarketplaceRolePermission`

Tabla puente **N:M** rol ↔ permiso:

- `roleId`, `permissionId`.
- PK compuesta `@@id([roleId, permissionId])`.
- Borrado en cascada si se borra el rol o el permiso.

#### `MarketplaceRoleUser`

Tabla puente **N:M** usuario ↔ rol:

- `roleId`, `userId`.
- PK compuesta `@@id([roleId, userId])`.
- Borrado en cascada.
- La base admite varios roles por usuario; la API de alta crea uno y la de
  edición reemplaza todos los vínculos por el rol elegido.

### 2.4 Perfil de rol: `viewPages` y `viewColumns`

El “perfil” de un rol no es una tabla aparte: se compone de:

1. Sus **permisos** (`MarketplaceRolePermission`).
2. Sus **páginas visibles** (`viewPages`, JSON de hrefs).
3. Sus **columnas visibles** (`viewColumns`, JSON de claves de la tabla).

Reglas:

- `viewPages = null` o `viewColumns = null` significa “usar el default del
  código” (`NAV` / `isNavVisible` / `defaultColumnsFor`).
- La página **Roles** permite editar esos dos arrays y los permisos.
- En Pedidos, el frontend carga `GET /api/roles`, busca los roles del usuario y
  calcula las columnas: si **todos** sus roles tienen `viewColumns`, usa la
  unión; si alguno es `null`, usa el default.
- El default ya oculta `clasificacion` a los roles que no son admin,
  marketplace_ops o bodega; y `docTipo`/`docNumero` a quien no es
  cartera/admin/marketplace_ops. `visitante` oculta columnas sensibles.

### 2.5 Roles por columna de estado

`MarketplaceStatusGroup` representa una columna del panel (Pedido, Bodega,
Facturación, Entrega, Cartera, Novedad):

| Campo | Uso |
|---|---|
| `key` | Identificador de la columna. |
| `label` | Nombre visible. |
| `sort` | Orden. |
| `roleBypass` | Si `true`, un rol del grupo puede mover la columna sin exigir `editar_pedido`. |
| `permission` | Si la columna se rige por permiso (`legalizar_pago`, `gestionar_novedades`), manda este permiso; si es `null`, mandan los roles. |
| `states` | Estados de la columna (`MarketplaceStatusGroupState`). |
| `roles` | Roles que pueden mover la columna (`MarketplaceStatusGroupRole`). |

`MarketplaceStatusGroupState` guarda el estado, su orden, si es inicial y las
reglas (`requiresSeries`, `requiresInvoice`). `MarketplaceStatusGroupRole` es la
tabla puente columna ↔ rol con PK compuesta y cascada.

## 3. Seed de roles y permisos

El seed está en `prisma/seed.ts`; se ejecuta con:

```bash
pnpm seed
```

### 3.1 Catálogo de permisos

Los permisos que usa el backend son:

```text
ver_pedido
imprimir_pedido
editar_pedido
eliminar_pedido
facturar
gestionar_series
ver_reportes
gestionar_catalogo
gestionar_usuarios
descargar_etiquetas
gestionar_novedades
legalizar_pago
subir_factura
```

El seed crea las filas de `MarketplacePermission` que aparecen en la matriz y
crea los vínculos rol-permiso. Es **autoritativo**: elimina los permisos de un
rol que ya no estén declarados en `ROLE_PERMISSIONS`.

### 3.2 Matriz rol → permisos

| Rol | Permisos |
|---|---|
| `admin` | Todos los 13. |
| `marketplace_ops` | `ver_pedido`, `editar_pedido`, `imprimir_pedido`, `descargar_etiquetas`, `ver_reportes`, `subir_factura`, `gestionar_novedades`. |
| `bodega` | `ver_pedido`, `ver_reportes`, `descargar_etiquetas`, `gestionar_novedades`. |
| `facturacion` | `ver_pedido`, `imprimir_pedido`, `facturar`, `gestionar_series`. |
| `cartera` | `ver_pedido`, `ver_reportes`, `legalizar_pago`. |
| `auditoria` | `ver_pedido`, `ver_reportes`. |
| `visitante` | `ver_pedido`. |
| `transportadora` | `ver_pedido`. |
| `coordinador_general` | `ver_pedido`, `editar_pedido`, `ver_reportes`, `imprimir_pedido`, `gestionar_novedades`. |

El rol `admin` es del sistema: la API `PUT /api/roles/:name` lo rechaza con
`403 role_protected`. Los demás roles se pueden editar desde la página Roles.

### 3.3 Matriz de columnas de estado

| Columna | Roles | `roleBypass` | Permiso |
|---|---|---|---|
| Pedido | `admin`, `marketplace_ops` | `true` | — |
| Bodega | `bodega`, `admin`, `marketplace_ops`, `coordinador_general` | `true` | — |
| Facturación | `facturacion`, `admin` | `true` | — |
| Entrega | `transportadora`, `admin`, `marketplace_ops`, `bodega`, `coordinador_general` | `true` | — |
| Cartera | `cartera`, `admin` | `false` | `legalizar_pago` |
| Novedad | `bodega`, `admin`, `marketplace_ops`, `cartera`, `coordinador_general` | `false` | `gestionar_novedades` |

## 4. Login, usuarios y sesiones

### 4.1 Identidad local

`backend/auth/auth.service.ts` implementa:

- `findForLogin(identifier)`: busca por `coduser` exacto o `email`
  (comparación insensible); no por `id` ni cédula.
- `verify(identifier, plain)`: valida `passwordHash` con scrypt o MD5. Si el
  hash es legado (`hashAlgo = "md5"` o parámetros viejos), lo re-hashea a scrypt
  en el mismo login.
- Usuario **inactivo** → `InactiveUserError` (no se permite entrar).
- Si no coincide en local, intenta el **fallback Toolset** (solo lectura): busca
  por `coduser`, compara el MD5 de `contrasena` y crea/actualiza el usuario local
  con su rol (`toolsetRoleFor`). Esto permite migrar sin importar toda la base.

### 4.2 Hash de claves

`backend/auth/password.ts`:

- scrypt con `N=16384`, `r=8`, `p=1`, keylen 64.
- Formato: `scrypt$N$r$p$saltHex$hashHex`.
- MD5 solo para verificar legados.
- `needsRehash` sube de parámetros sin perder el hash: se re-hashea en el
  siguiente login válido.
- La API de usuarios **nunca** devuelve `passwordHash`.

### 4.3 Sesiones

`AuthService`:

- `createSession`: id aleatorio de 32 bytes, TTL **12 h**, fila en
  `MarketplaceSession`.
- `resolveSession`: valida existencia, vencimiento y `user.active`.
- `destroySession`: logout.
- `pruneExpired`: limpia sesiones vencidas (se llama al hacer login).

La cookie es `cm_session`:

- `HttpOnly`, `SameSite=Lax`.
- `Secure` en producción.
- `Path=/`.
- Sin JWT: el valor es el id opaco de la sesión en base.

El hook global `http/plugins/auth.ts`:

- Lee `cm_session` en cada request.
- Resuelve `req.user = { userId }` o responde `401`.
- Es **deny by default**: solo pasa la allowlist:
  `/health`, `/webhooks`, `/ml`, `/auth/login`, `/auth/logout`.
- En tests permite `devUserId` para saltar la sesión.

### 4.4 Endpoints de identidad

Rutas declaradas en el código (bajo el prefijo de la API, en producción
`/marketplace/api`):

| Método y ruta | Acceso | Qué hace |
|---|---|---|
| `POST /auth/login` | Público, rate limit 10/min | Verifica, crea sesión y setea `cm_session`. |
| `POST /auth/logout` | Público | Borra la sesión y expira la cookie. |
| `GET /me` | Sesión | Devuelve `id`, `name`, `email` y `roles[]`. |
| `GET /me/permissions` | Sesión | Devuelve el set efectivo de permisos del usuario. |

El login registra `login` o `login_failed` en auditoría y responde el mismo
`401` para credenciales inválidas o usuario inactivo.

## 5. Motor de autorización (RBAC)

### 5.1 `MarketplaceAuthorizer`

`backend/authz/marketplace-authorizer.ts` es TypeScript puro (sin HTTP ni
Prisma). Recibe:

- Un `PermissionResolver` (por defecto Prisma).
- Un `ScopeResolver` opcional (canales). En el wiring actual no se pasa, por lo
  que el alcance es `null` = sin restricción por canal. Es el punto de extensión
  si se necesita limitar por marketplace.

`can(userId, permission, context)`:

1. Resuelve los permisos del usuario.
2. Si falta el permiso → `forbidden` (403).
3. Si hay `context.marketplace` y el scope no incluye el canal → `forbidden`
   (403).
4. Si hay `context.orderStatus` y el permiso exige un estado concreto →
   `conflict` (409).

Reglas de estado:

- `facturar` requiere `series_asignadas`.
- `gestionar_series` requiere `en_alistamiento` o `series_asignadas`.

### 5.2 Resolver Prisma

`backend/authz/prisma-permission-resolver.ts`:

- Busca `MarketplaceRoleUser` del usuario.
- Incluye `role.rolePermissions.permission`.
- Agrega los `permission.key` en un `Set`.
- **No cachea**: cada request vuelve a leer; un cambio de permisos aplica en la
  siguiente petición.

`aggregatePermissions` es el helper puro para tests: agrega permisos desde un
mapa rol → permisos.

### 5.3 Middlewares

`http/middleware/require-permission.ts`:

- `requirePermission(authorizer, permission, getContext?)`: 401 si no hay
  sesión, 403/409 según `can`. Registra `authz.denied` con el motivo.
- `requirePermissionOrRole(authorizer, db, permission, roles)`: pasa si tiene el
  permiso **o** alguno de los roles. Se usa para capacidades compartidas, por
  ejemplo subir facturas (`facturar` o `marketplace_ops`).

`http/middleware/require-role.ts`:

- `userHasRole(db, userId, role)`.
- `userHasAnyRole(db, userId, roles[])`.
- `requireRole(db, role)`: exige el rol exacto; 401/403 y log de denegación.
  Es más estricto que un permiso: mira el nombre del rol, no el permiso.

### 5.4 401 / 403 / 409

- **401**: no hay sesión válida.
- **403**: el usuario no tiene el permiso, el rol requerido o el alcance del
  canal.
- **409**: el permiso existe pero el estado del recurso no lo permite (p. ej.
  facturar antes de `series_asignadas`).
- La UI recibe estos códigos y muestra/oculta acciones; el backend siempre es la
  fuente de verdad.

## 6. Administración de roles y usuarios

### 6.1 Roles

`http/routes/roles.routes.ts`:

- `GET /api/roles` (requiere `ver_pedido`): devuelve el catálogo de permisos y
  los roles con sus permisos, `viewPages` y `viewColumns`.
- `PUT /api/roles/:name` (requiere `gestionar_usuarios`, típicamente admin):
  - Rechaza `admin` con `403 role_protected`.
  - Actualiza `viewPages`/`viewColumns` si vienen.
  - Reemplaza los permisos del rol en una transacción
    (`deleteMany` + `create` de los permisos existentes).
  - Los permisos que no existen en el catálogo se ignoran.
- No hay endpoints para crear/borrar roles: el catálogo se define en el seed.
  La página Roles edita los existentes.

### 6.2 Usuarios

`http/routes/users.routes.ts`:

- `GET /users` (requiere `gestionar_usuarios`): lista hasta 200, sin hashes, con
  roles.
- `POST /users` (requiere `gestionar_usuarios`):
  - Acepta `coduser`, `name`, `email`, `cedula`, `telefono`, `password`,
    `roleName`.
  - Exige al menos `coduser` o `email`.
  - Valida que el rol exista.
  - Rechaza duplicados de `coduser`, `email` o `cedula` (la base no tiene
    `@unique` para email/cédula).
  - Crea el usuario con `randomUUID`, scrypt y `active=true`.
  - Crea el vínculo `MarketplaceRoleUser`.
  - Audita `user_create`.
- `PATCH /users/:id` (requiere `gestionar_usuarios`):
  - Solo permite cambiar `roleName` y/o `active`.
  - No permite modificarse a sí mismo.
  - Si cambia el rol, borra todos los vínculos y crea el nuevo.
  - Si desactiva, borra las sesiones activas (corte inmediato) y audita
    `user_update`.

### 6.3 Auditoría

- Login: `login`, `login_failed` en `MarketplaceAuditLog`.
- Usuarios: `user_create`, `user_update`.
- Denegaciones de autorización: `req.log.info({ audit: "authz.denied", ... })`.
- La ruta de roles actualmente no registra un evento de auditoría; si se
  requiere trazabilidad de cambios de permisos, se puede agregar
  `container.audit.record` en `PUT /api/roles/:name`.

## 7. Frontend: perfil visible

- `frontend/src/lib/session.ts` cachea `/me` y `/me/permissions` una vez por
  página.
- La página **Roles** (`frontend/src/pages/roles.astro`) muestra los roles como
  tarjetas con toggles de permisos, páginas y columnas. Solo admin puede
  guardar; el backend también lo exige.
- La página **Usuarios** (`frontend/src/pages/usuarios.astro`) crea usuarios con
  `coduser`, nombre, correo, cédula, teléfono, clave y rol; lista, filtra y
  activa/desactiva.
- La navegación (`layout.ts` / `NAV`) y las columnas de la tabla (`pedidos.astro`
  + `GET /api/roles`) usan los roles/permisos y los `viewPages`/`viewColumns`.
- Los `viewPages`/`viewColumns` son el “perfil de rol” persistido; si son
  `null`, se usan los defaults del código.

## 8. Flujos típicos

### Login y primera petición

```text
POST /api/auth/login
  -> AuthService.verify (local o Toolset)
  -> createSession (MarketplaceSession)
  -> Set-Cookie: cm_session=<id opaco>; HttpOnly; SameSite=Lax

GET /api/pedidos
  -> auth plugin lee cm_session -> req.user
  -> requirePermission("ver_pedido")
  -> PrismaPermissionResolver (roles -> permisos)
  -> 200 / 401 / 403
```

### Cambio de permisos de un rol

```text
PUT /api/roles/bodega
  -> requirePermission("gestionar_usuarios") -> admin
  -> transacción: reemplaza MarketplaceRolePermission
  -> siguiente request: el resolver lee los permisos nuevos (sin cache)
```

### Desactivar un usuario

```text
PATCH /api/users/<id> { active: false }
  -> update active=false
  -> deleteMany MarketplaceSession del usuario
  -> siguiente request con cookie vieja: 401
```

### Facturar con estado incorrecto

```text
POST /api/orders/<id>/...
  -> permiso facturar OK
  -> context.orderStatus != series_asignadas
  -> 409 conflict (no 403)
```

## 9. Pruebas

- `test/marketplace-authorizer.test.ts`: autorización pura, permisos, scope y
  conflicto de estado.
- `test/e2e-http.test.ts`: login, `/me`, `/me/permissions`, roles, usuarios,
  401/403 y flujos de administración.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`.

## 10. Archivos clave

```text
prisma/schema.prisma
prisma/seed.ts
backend/auth/auth.service.ts
backend/auth/password.ts
backend/authz/marketplace-authorizer.ts
backend/authz/prisma-permission-resolver.ts
http/plugins/auth.ts
http/middleware/require-permission.ts
http/middleware/require-role.ts
http/routes/auth.routes.ts
http/routes/me.routes.ts
http/routes/roles.routes.ts
http/routes/users.routes.ts
frontend/src/pages/roles.astro
frontend/src/pages/usuarios.astro
frontend/src/lib/session.ts
scripts/import-toolset-users.ts
backend/integrations/toolset-roles.ts
```

## 11. Notas operativas

- El seed es la fuente de verdad de roles/permisos/columnas; correr `pnpm seed`
  después de cambiar la matriz.
- El rol `admin` está protegido por la API; no se edita desde la página Roles.
- No se crean roles nuevos por API; si se necesita, se agrega al seed.
- El `ScopeResolver` por canal está previsto pero no activado en el wiring
  actual (`MarketplaceAuthorizer` se construye solo con el resolver de permisos).
- El esquema está en `prisma/schema.prisma`. En este repo no hay carpeta
  `prisma/migrations`; el esquema se aplica con las herramientas de Prisma
  (`prisma db push` o `prisma migrate deploy`, según el entorno) y luego se
  ejecuta el seed.
- Los usuarios de Toolset se pueden importar con
  `scripts/import-toolset-users.ts` (conserva MD5 y re-hashea al entrar) o se
  crean desde la página Usuarios (scrypt desde el inicio).
- El perfil de usuario no incluye dirección ni datos de facturación; esos datos
  viven en los pedidos.


---








