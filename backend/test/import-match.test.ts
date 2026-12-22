import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FichaService } from '../src/application/ficha-service.js';
import type { FichaRecord } from '../src/domain/ficha.js';

const base: FichaRecord = {
  id: 'ficha-base',
  referencia: 'REF-BASE',
  sku: 'SKU-BASE',
  titular: 'Titular base',
  subtitulo: null,
  tag: null,
  caracteristicas: '',
  destacadoValor: null,
  destacadoEtiqueta: null,
  sello: null,
  especificaciones: [],
  iconosUno: [],
  iconosDos: [],
  iconosUnoCols: null,
  iconosDosCols: null,
  productoUrl: null,
  obsequioUrl: null,
  obsequioX: 50,
  obsequioY: 50,
  obsequioScale: 50,
  fondo: 'acero',
  layout: { left: ['titular'], right: ['producto'], bottom: [], ratio: [52, 48] },
  version: 3,
  status: 'borrador',
  grupoId: null,
  grupo: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

interface Context {
  byId?: FichaRecord | null;
  bySku?: FichaRecord | null;
  byRef?: FichaRecord | null;
}

function setup(context: Context) {
  const calls = {
    lookups: [] as string[],
    updated: [] as { id: string; version: number; input: Record<string, unknown> }[],
    created: [] as Record<string, unknown>[],
  };

  const fichas = {
    list: async () => ({ items: [], total: 0 }),
    findById: async (id: string) => {
      calls.lookups.push(`id:${id}`);
      return context.byId ?? null;
    },
    findBySku: async (sku: string) => {
      calls.lookups.push(`sku:${sku}`);
      return context.bySku ?? null;
    },
    findByReferencia: async (referencia: string) => {
      calls.lookups.push(`ref:${referencia}`);
      return context.byRef ?? null;
    },
    create: async (input: Record<string, unknown>) => {
      calls.created.push(input);
      return { ...base, ...input } as FichaRecord;
    },
    update: async (id: string, version: number, input: Record<string, unknown>) => {
      calls.updated.push({ id, version, input });
      return { ...base, ...input, id, version: version + 1 } as FichaRecord;
    },
    archive: async () => true,
    count: async () => 0,
  };

  const audit = { record: async () => {} };
  const service = new FichaService({
    fichas: fichas as never,
    audit: audit as never,
  });

  return { service, calls };
}

describe('importMany: emparejamiento por id, SKU o referencia', () => {
  it('prioriza el id unico aunque cambien referencia y SKU', async () => {
    const existing: FichaRecord = { ...base, id: 'id-1', version: 5 };
    const { service, calls } = setup({
      byId: existing,
      bySku: { ...base, id: 'otro-sku' },
      byRef: { ...base, id: 'otro-ref' },
    });

    const summary = await service.importMany('actor', [
      { id: 'id-1', referencia: 'REF-NUEVA', sku: 'SKU-NUEVO', titular: 'Titular nuevo' },
    ]);

    assert.equal(summary.updated, 1);
    assert.equal(summary.created, 0);
    assert.deepEqual(calls.lookups, ['id:id-1']);
    assert.equal(calls.updated.length, 1);
    assert.equal(calls.updated[0]?.id, 'id-1');
    assert.equal(calls.updated[0]?.version, 5);
    assert.equal(calls.updated[0]?.input.referencia, 'REF-NUEVA');
    assert.equal(calls.updated[0]?.input.sku, 'SKU-NUEVO');
    assert.equal('id' in (calls.updated[0]?.input ?? {}), false);
  });

  it('si el id no existe, busca por SKU', async () => {
    const existing: FichaRecord = { ...base, id: 'id-sku', referencia: 'REF-OLD', sku: 'SKU-X' };
    const { service, calls } = setup({
      byId: null,
      bySku: existing,
      byRef: { ...base, id: 'otro-ref' },
    });

    const summary = await service.importMany('actor', [
      { id: 'id-inexistente', sku: 'SKU-X', referencia: 'REF-NUEVA', titular: 'Nuevo' },
    ]);

    assert.equal(summary.updated, 1);
    assert.deepEqual(calls.lookups, ['id:id-inexistente', 'sku:SKU-X']);
    assert.equal(calls.updated[0]?.id, 'id-sku');
    assert.equal(calls.updated[0]?.input.referencia, 'REF-NUEVA');
  });

  it('si no hay id ni SKU coincidente, busca por referencia', async () => {
    const existing: FichaRecord = { ...base, id: 'id-ref', referencia: 'REF-1' };
    const { service, calls } = setup({
      byId: null,
      bySku: null,
      byRef: existing,
    });

    const summary = await service.importMany('actor', [
      { sku: 'SKU-NUEVO', referencia: 'REF-1', titular: 'Titular actualizado' },
    ]);

    assert.equal(summary.updated, 1);
    assert.deepEqual(calls.lookups, ['sku:SKU-NUEVO', 'ref:REF-1']);
    assert.equal(calls.updated[0]?.id, 'id-ref');
  });

  it('si no coincide ninguno, crea la ficha sin reenviar el id', async () => {
    const { service, calls } = setup({ byId: null, bySku: null, byRef: null });

    const summary = await service.importMany('actor', [
      { id: 'id-fantasma', sku: 'SKU-NUEVO', referencia: 'REF-NUEVA', titular: 'Ficha nueva' },
    ]);

    assert.equal(summary.created, 1);
    // Los tres primeros lookups son el emparejamiento; el ultimo es el chequeo
    // de referencia duplicada dentro de create().
    assert.deepEqual(calls.lookups.slice(0, 3), ['id:id-fantasma', 'sku:SKU-NUEVO', 'ref:REF-NUEVA']);
    assert.equal(calls.created.length, 1);
    // El repositorio genera un id nuevo; no reutiliza el id del CSV inexistente.
    assert.ok(calls.created[0]?.id);
    assert.notEqual(calls.created[0]?.id, 'id-fantasma');
    assert.equal(calls.created[0]?.referencia, 'REF-NUEVA');
    assert.equal(calls.created[0]?.titular, 'Ficha nueva');
  });
});
