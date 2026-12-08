/**
 * Seed autoritativo de identidad.
 *
 * - Crea/actualiza los 3 roles y los 9 permisos.
 * - Sincroniza los vinculos rol-permiso con la matriz de `domain/rbac.ts`
 *   (elimina los que ya no estan declarados).
 * - Crea el usuario admin inicial si no existe; nunca sobrescribe su clave.
 *
 * Ejecutar: pnpm db:seed
 */
import { randomBytes, randomUUID } from 'node:crypto';

import { PrismaClient } from '@prisma/client';

import { hashPassword } from '../src/domain/password.js';
import { DEFAULT_LAYOUT } from '../src/domain/ficha.js';
import {
  PERMISSIONS,
  PERMISSION_DESCRIPTIONS,
  ROLES,
  ROLE_INFO,
  ROLE_PERMISSIONS,
} from '../src/domain/rbac.js';

try {
  process.loadEnvFile();
} catch {
  // .env opcional
}

const prisma = new PrismaClient();

async function seedRolesAndPermissions(): Promise<void> {
  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      update: { description: PERMISSION_DESCRIPTIONS[key] },
      create: { id: `perm_${key}`, key, description: PERMISSION_DESCRIPTIONS[key] },
    });
  }

  for (const name of ROLES) {
    await prisma.role.upsert({
      where: { name },
      update: { description: ROLE_INFO[name].description },
      create: { id: `role_${name}`, name, description: ROLE_INFO[name].description },
    });
  }

  for (const name of ROLES) {
    const expected = ROLE_PERMISSIONS[name];
    const role = await prisma.role.findUniqueOrThrow({ where: { name } });

    // Autoritativo: permisos que ya no pertenecen al rol se eliminan.
    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id, permission: { key: { notIn: [...expected] } } },
    });

    for (const key of expected) {
      const permission = await prisma.permission.findUniqueOrThrow({ where: { key } });
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }
}

async function seedAdmin(): Promise<void> {
  const coduser = (process.env.SEED_ADMIN_CODUSER ?? 'admin').trim();
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@specimg.local').trim().toLowerCase();
  const name = (process.env.SEED_ADMIN_NAME ?? 'Administrador').trim();

  const existing = await prisma.user.findFirst({ where: { OR: [{ coduser }, { email }] } });

  if (existing) {
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'admin' } });
    await prisma.roleUser.upsert({
      where: { roleId_userId: { roleId: adminRole.id, userId: existing.id } },
      update: {},
      create: { roleId: adminRole.id, userId: existing.id },
    });
    console.log(`[seed] admin existente: ${existing.coduser} (${existing.email}) — sin cambios`);
    return;
  }

  const generated = !process.env.SEED_ADMIN_PASSWORD?.trim();
  const password = generated
    ? randomBytes(12).toString('base64url')
    : process.env.SEED_ADMIN_PASSWORD!.trim();

  if (password.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD debe tener al menos 12 caracteres.');
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'admin' } });
  await prisma.user.create({
    data: {
      id: randomUUID(),
      coduser,
      email,
      name,
      passwordHash: await hashPassword(password),
      roles: { create: [{ roleId: adminRole.id }] },
    },
  });

  console.log(`[seed] admin creado: ${coduser} / ${email}`);
  if (generated) {
    console.log(`[seed] clave generada (guardala, no se vuelve a mostrar): ${password}`);
  }
}

const SAMPLE_FICHAS = [
  {
    referencia: 'JLC-AF9105',
    titular: 'AIR FRYER',
    subtitulo: '2.8LT',
    tag: null,
    caracteristicas:
      'Selector de temperatura hasta 200°C / Temporizador de 60 min. / Capacidad de 2.8 Lt. / Mango frío al tacto / Fácil limpieza / Superficie antiadherente / Diseño de perilla rómbico (mayor agarre) / Sistema de cocción con aire caliente a 360° / Indicador de encendido (verde) y apagado (rojo) / 120V - 60Hz - 1200W.',
    destacadoValor: '1200W',
    destacadoEtiqueta: 'Potencia',
    sello: null,
    especificaciones: [],
    iconosUno: ['aire-caliente', 'temporizador', 'antiadherente', 'temperatura'],
    iconosDos: [],
    fondo: 'acero',
    layout: {
      left: ['producto'],
      right: ['titular', 'referencia', 'destacado', 'caracteristicas'],
      bottom: [],
      ratio: [50, 50],
    },
  },
  {
    referencia: 'JLC-65A71SGO',
    titular: 'TELEVISOR',
    subtitulo: 'SMART 65"',
    tag: 'LANZAMIENTO',
    caracteristicas:
      'TV HD LED 65" / Google TV / Bluetooth / Sistema TDT / Diseño Borderless / 3 entradas HDMI 1.4 / 2 entradas USB / Wifi / Puerto de Internet RJ45 / Salida de audio óptica / Control con comando de voz',
    destacadoValor: null,
    destacadoEtiqueta: null,
    sello: 'INCLUYE CONTROL CON COMANDO DE VOZ',
    especificaciones: [],
    iconosUno: ['tv', 'bluetooth', 'hdmi', 'usb', 'smart-remote', 'comando-voz', 'dolby', 'hey-google'],
    iconosDos: [],
    fondo: 'hielo',
    layout: {
      left: ['titular', 'referencia', 'producto'],
      right: ['tag', 'sello'],
      bottom: ['caracteristicas', 'iconosUno'],
      ratio: [62, 38],
    },
  },
  {
    referencia: 'JLC-SP2100',
    titular: 'PARLANTE',
    subtitulo: '10x2W RMS PORTÁTIL BLUETOOTH',
    tag: 'PROMOCIONAL',
    caracteristicas:
      'Sonido estéreo 10W x 2 RMS / Conexión Bluetooth hasta 10 m / Ranura para tarjeta SD y USB / Radio FM integrada / Batería recargable de larga duración / Diseño portátil con correa',
    destacadoValor: null,
    destacadoEtiqueta: null,
    sello: null,
    especificaciones: [],
    iconosUno: ['bluetooth', 'usb', 'sd', 'fm', 'tws'],
    iconosDos: [],
    fondo: 'acero',
    layout: {
      left: ['titular', 'referencia', 'iconosUno'],
      right: ['tag', 'producto'],
      bottom: ['caracteristicas'],
      ratio: [55, 45],
    },
  },
  {
    referencia: 'JLC-VT400',
    titular: 'VITRINA',
    subtitulo: 'PANORÁMICA 400 L',
    tag: 'LANZAMIENTO',
    caracteristicas:
      'Iluminación LED / Control de temperatura / Vidrio panorámico doble / Bajo consumo energético / Estantes regulables',
    destacadoValor: null,
    destacadoEtiqueta: null,
    sello: '10 AÑOS DE GARANTÍA',
    especificaciones: [
      { etiqueta: 'Ancho', valor: '1.200 mm' },
      { etiqueta: 'Alto', valor: '1.980 mm' },
      { etiqueta: 'Profundo', valor: '620 mm' },
    ],
    iconosUno: ['gas-ecologico', 'medidas', 'garantia'],
    iconosDos: [],
    fondo: 'hielo',
    layout: {
      left: ['producto'],
      right: ['titular', 'referencia', 'iconosUno', 'especificaciones'],
      bottom: ['caracteristicas', 'tag'],
      ratio: [48, 52],
    },
  },
  {
    referencia: 'JLC-NF400',
    titular: 'NEVERA',
    subtitulo: 'NO FROST 2 PUERTAS',
    tag: null,
    caracteristicas:
      'Tecnología No Frost / Dispensador de agua / Control de temperatura digital / Cestas ajustables / Bajo consumo energético',
    destacadoValor: '28.5',
    destacadoEtiqueta: 'kWh/mes',
    sello: null,
    especificaciones: [
      { etiqueta: 'Ahorro', valor: '56.8%' },
      { etiqueta: 'Tipo', valor: 'B' },
    ],
    iconosUno: ['no-frost', 'dispensador', 'energia-a'],
    iconosDos: [],
    fondo: 'acero',
    layout: {
      left: ['titular', 'referencia', 'iconosUno', 'destacado'],
      right: ['producto'],
      bottom: ['caracteristicas', 'especificaciones'],
      ratio: [55, 45],
    },
  },
];

/**
 * Fichas de ejemplo basadas en las referencias de diseno.
 * Solo inserta las que faltan: nunca sobrescribe ediciones del usuario.
 */
async function seedFichas(): Promise<void> {
  const admin = await prisma.user.findFirst({ where: { roles: { some: { role: { name: 'admin' } } } } });

  let created = 0;
  for (const sample of SAMPLE_FICHAS) {
    const existing = await prisma.ficha.findUnique({ where: { referencia: sample.referencia } });
    if (existing) continue;

    await prisma.ficha.create({
      data: {
        id: randomUUID(),
        referencia: sample.referencia,
        titular: sample.titular,
        subtitulo: sample.subtitulo,
        tag: sample.tag,
        caracteristicas: sample.caracteristicas,
        destacadoValor: sample.destacadoValor,
        destacadoEtiqueta: sample.destacadoEtiqueta,
        sello: sample.sello,
        especificaciones: JSON.stringify(sample.especificaciones),
        iconosUno: JSON.stringify(sample.iconosUno),
        iconosDos: JSON.stringify(sample.iconosDos),
        fondo: sample.fondo,
        layout: JSON.stringify(sample.layout ?? DEFAULT_LAYOUT),
        status: 'publicado',
        createdBy: admin?.id ?? null,
      },
    });
    created += 1;
  }

  console.log(`[seed] fichas: ${created} creadas, ${SAMPLE_FICHAS.length - created} ya existian`);
}

try {
  await seedRolesAndPermissions();
  await seedAdmin();
  await seedFichas();
  console.log('[seed] listo');
} catch (error) {
  console.error('[seed] fallo:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
