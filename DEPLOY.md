# Despliegue paso a paso

Arquitectura objetivo:

```
Navegador
   │  https://tu-app.vercel.app   (Astro estático)
   ▼
Vercel  ──/api/*──►  https://api.tudominio.com  (Fastify, Hostinger Node)
                                   │
                                   ▼
                            MySQL (Hostinger)
```

> Regla de oro: **el backend va en un subdominio** (`api.…`), no en un subdirectorio.
> Nuestras rutas ya viven bajo `/api/*`, así que el proxy reenvía
> `https://api.dominio.com/api/:path*` tal cual.

---

## 0. Antes de empezar

- [ ] `pnpm build` pasa en `frontend/` y `backend/` en local.
- [ ] `pnpm test` pasa en ambos.
- [ ] No hay `.env` ni `dev.db` en Git (`git status` limpio, `.gitignore` activo).
- [ ] Tienes el dominio (o subdominio) donde vivirá la API.

---

## 1. Base de datos MySQL (Hostinger)

hPanel → **Bases de datos → MySQL**:

- [ ] Crear base de datos (el nombre queda tipo `u123456789_specimg`).
- [ ] Crear usuario y contraseña (tipo `u123456789_admin`).
- [ ] Anotar: **base**, **usuario**, **clave**. El host en el servidor es `localhost`, puerto `3306`.
- [ ] (Solo si vas a conectarte desde tu PC) **MySQL remoto** → añade tu IP.

Si la clave tiene caracteres especiales, codifícalos en la URL:
`@`→`%40`, `#`→`%23`, `/`→`%2F`, `:`→`%3A`.

---

## 2. Backend en Hostinger (Node.js)

### 2.1 Subir el código

Recomendado: **fuera de `public_html`** (si queda dentro, el `.env` y el código
serían accesibles por HTTP).

```bash
# por SSH (hPanel → Avanzado → Acceso SSH)
mkdir -p ~/apps && cd ~/apps
git clone https://github.com/Niok-nk/A-specimg.git
cd A-specimg/backend
```

Sin SSH: sube `backend/` por FTP (sin `node_modules`, `dist`, `uploads`, `.env`).

### 2.2 Crear la aplicación Node

hPanel → **Sitios web → Node.js** (o “Crear aplicación Node”):

- Directorio: `~/apps/A-specimg/backend`
- Startup file: **`dist/index.js`**
- Node: **22.x** (o 24)
- Dominio: **`api.tudominio.com`**

### 2.3 Variables de entorno (panel, no en el repo)

```env
NODE_ENV=production
PORT=<el que asigne el panel; si no, 3000>
DATABASE_URL="mysql://u123456789_admin:CLAVE@localhost:3306/u123456789_specimg"
COOKIE_SECRET=<32+ caracteres aleatorios>
APP_ORIGINS=https://tu-app.vercel.app
TRUST_PROXY=true
SESSION_TTL_HOURS=12
LOGIN_MAX_ATTEMPTS=5
LOGIN_LOCK_MINUTES=15
MEDIA_DIR=/home/USUARIO/domains/tudominio.com/media
MEDIA_MAX_MB=8
GOOGLE_SERVICE_ACCOUNT_JSON=
SEED_ADMIN_CODUSER=admin
SEED_ADMIN_EMAIL=admin@tudominio.com
SEED_ADMIN_NAME=Administrador
# Déjala VACÍA: el seed genera una clave aleatoria y la imprime una vez.
SEED_ADMIN_PASSWORD=
```

Genera el `COOKIE_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Crea la carpeta de media **fuera** de la app para que sobreviva a redeploys:

```bash
mkdir -p /home/USUARIO/domains/tudominio.com/media
chmod 775 /home/USUARIO/domains/tudominio.com/media
```

### 2.4 Instalar, compilar y migrar

```bash
cd ~/apps/A-specimg/backend
pnpm install --prod=false      # devDeps necesarias para prisma + tsc
pnpm build                     # genera schema (mysql) + prisma generate + tsc
npx prisma db push             # crea las tablas
pnpm db:seed                   # roles, admin y fichas de ejemplo
```

> `SEED_ADMIN_PASSWORD` vacía ⇒ el seed imprime la clave aleatoria **una sola
> vez**. Cópiala, entra y cámbiala desde Usuarios.

### 2.5 Reiniciar y verificar

Reinicia la app desde el panel (o `mkdir -p tmp && touch tmp/restart.txt`).

```bash
curl https://api.tudominio.com/health
# {"status":"ok",...}

curl -i https://api.tudominio.com/api/me
# HTTP/1.1 401 (sin sesión, es lo esperado)
```

- [ ] `/health` responde 200.
- [ ] `/api/me` responde 401.
- [ ] El certificado SSL del subdominio está activo (hPanel → SSL).

---

## 3. Frontend en Vercel

1. Vercel → **Add New Project** → importa el repo de GitHub.
2. Configuración:
   - **Root Directory**: `frontend`
   - Framework: **Astro**
   - Build: `pnpm build`
   - Output: `dist`
   - Node: 22.x
3. Edita `frontend/vercel.json` **antes** de desplegar:

   ```json
   { "source": "/api/:path*", "destination": "https://api.tudominio.com/api/:path*" }
   ```

4. Deploy.
5. Si usas un dominio propio en Vercel: añádelo y **actualiza `APP_ORIGINS`**
   en el backend con ese dominio (y reinicia la app).

- [ ] La web carga.
- [ ] El login funciona y la cookie aparece como `__Host-specimg_session`
      (HttpOnly, Secure, SameSite=Lax).
- [ ] `/api/*` responde a través del dominio de Vercel (pestaña Network → 200).

---

## 4. Prueba de humo (end-to-end)

- [ ] Login con el admin.
- [ ] Crear una ficha y editarla (guardar → versión sube).
- [ ] Subir un PNG de producto y **reiniciar el backend**: la imagen debe seguir
      (confirma que `MEDIA_DIR` es persistente).
- [ ] Exportar PNG.
- [ ] Importar un CSV de prueba y comprobar el reporte.
- [ ] Exportaciones → “Subir a Drive” (solo si configuraste credenciales).
- [ ] Cerrar sesión y comprobar que `/api/me` da 401.

---

## 5. CI/CD (opcional)

El workflow `.github/workflows/deploy.yml` ya está listo. Secrets/variables en
GitHub → Settings:

**Secrets:** `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`,
`FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` (y `SSH_HOST`, `SSH_USERNAME`,
`SSH_PRIVATE_KEY` si usas SSH).

**Variables:** `DEPLOY_METHOD=ssh`, `SSH_APP_DIR`, `FTP_SERVER_DIR`.

Con `DEPLOY_METHOD=ssh` el pipeline hace en el servidor:
`git pull → pnpm install → pnpm build → prisma db push → restart`.

---

## Problemas típicos

| Síntoma | Causa / solución |
|---|---|
| `prisma generate` falla en el servidor | `DATABASE_URL` no definida al compilar, o client generado para sqlite. Define el env **antes** de `pnpm build`. |
| `vendor`/devDeps faltan | `NODE_ENV=production` durante `install`. Usa `pnpm install --prod=false`. |
| `P1001: Can't reach database` | Host equivocado (desde tu PC usa el hostname, no `localhost`) o falta tu IP en MySQL remoto. |
| Imágenes desaparecen tras redeploy | `MEDIA_DIR` dentro de la app. Muévela fuera y recrea la carpeta. |
| 404 en `/api/...` desde Vercel | `vercel.json` apunta a otro dominio o falta `/api/:path*` en el destino. |
| Login 403 `bad_origin` | `APP_ORIGINS` no incluye el dominio exacto de Vercel (con `https://`). |
| Cookie no se guarda | La web debe ser HTTPS y el proxy same-origin; revisa que el rewrite funcione. |
| El servicio Node no arranca | Startup file debe ser `dist/index.js` y existir (`pnpm build`). |
| `.env` accesible por web | La carpeta del backend está dentro de `public_html`. Muévela fuera. |
