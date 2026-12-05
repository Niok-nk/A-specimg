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

try {
  await seedRolesAndPermissions();
  await seedAdmin();
  console.log('[seed] listo');
} catch (error) {
  console.error('[seed] fallo:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
