import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseCsv } from './csv.ts';
import {
  FICHA_CSV_COLUMNS,
  csvLine,
  fichasToCsv,
  iconsToCell,
  parseColsCell,
  parseIconsCell,
  parseLayoutCell,
  parseRangeIntCell,
  parseSpecsCell,
} from './fichas-csv.ts';

const ficha = {
  id: 'f1',
  referencia: 'JLC-001',
  sku: 'SKU-001',
  titular: 'Parlante "X"',
  subtitulo: 'Modelo 1',
  tag: 'Lanzamiento',
  caracteristicas: 'Uno; dos\ncon "comillas"',
  destacadoValor: '1200W',
  destacadoEtiqueta: 'Potencia',
  sello: null,
  especificaciones: [
    { etiqueta: 'Potencia', valor: '1200W' },
    { etiqueta: 'Voltaje', valor: '110V' },
  ],
  iconosUno: ['bluetooth', 'usb'],
  iconosDos: [
    { slug: 'tv', label: 'TV propia' },
    { url: '/api/media/abc.svg', label: 'Logo subido' },
  ],
  iconosUnoCols: 2,
  iconosDosCols: null,
  productoUrl: '/api/media/producto.png',
  obsequioUrl: '/api/media/obsequio.png',
  obsequioX: 72,
  obsequioY: 88,
  obsequioScale: 45,
  fondo: 'acero',
  layout: {
    left: ['titular', 'referencia'],
    right: ['producto'],
    bottom: ['tag'],
    ratio: [52, 48],
  },
  version: 1,
  status: 'publicado',
  grupoId: 'g1',
  grupo: { id: 'g1', name: 'Audio', color: 'teal' },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('csv escaping', () => {
  it('escapa delimitador, comillas y saltos de línea', () => {
    assert.equal(csvLine(['a', 'b;c', 'd"e', 'f\ng']), 'a;"b;c";"d""e";"f\ng"');
  });
});

describe('iconos en CSV', () => {
  it('exporta slugs simples separados por |', () => {
    assert.equal(iconsToCell(['bluetooth', 'usb']), 'bluetooth|usb');
    assert.equal(iconsToCell([]), '');
  });

  it('exporta JSON si hay url o titular propio y lo puede reimportar', () => {
    const icons = [
      { slug: 'tv', label: 'TV propia' },
      { url: '/api/media/abc.svg', label: 'Logo subido' },
    ];
    const cell = iconsToCell(icons);
    assert.ok(cell.startsWith('['));
    assert.deepEqual(parseIconsCell(cell), icons);
  });

  it('parsea el formato simple y rechaza JSON inválido', () => {
    assert.deepEqual(parseIconsCell('bluetooth | usb'), ['bluetooth', 'usb']);
    assert.deepEqual(parseIconsCell(''), []);
    assert.throws(() => parseIconsCell('[no-json'), /JSON/);
    assert.throws(() => parseIconsCell('[{"label":"sin origen"}]'), /slug o url/);
  });
});

describe('especificaciones, layout y columnas', () => {
  it('especificaciones en JSON', () => {
    const specs = [{ etiqueta: 'Potencia', valor: '1200W' }];
    assert.deepEqual(parseSpecsCell(JSON.stringify(specs)), specs);
    assert.deepEqual(parseSpecsCell(''), []);
    assert.throws(() => parseSpecsCell('[{"etiqueta":"x"}]'), /etiqueta y valor/);
  });

  it('layout en JSON', () => {
    const layout = ficha.layout;
    assert.deepEqual(parseLayoutCell(JSON.stringify(layout)), layout);
    assert.equal(parseLayoutCell(''), undefined);
    assert.throws(() => parseLayoutCell('{"left":["raro"],"right":[],"bottom":[],"ratio":[50,50]}'), /bloque desconocido/);
    assert.throws(() => parseLayoutCell('{"left":[],"right":[],"bottom":[],"ratio":[10,90]}'), /ratio/);
  });

  it('columnas de iconos entre 1 y 8', () => {
    assert.equal(parseColsCell('2'), 2);
    assert.equal(parseColsCell(''), undefined);
    assert.throws(() => parseColsCell('9'), /entre 1 y 8/);
    assert.throws(() => parseColsCell('1.5'), /entre 1 y 8/);
  });

  it('posicion y escala del obsequio', () => {
    assert.equal(parseRangeIntCell('72', 0, 100, 'Obsequio X'), 72);
    assert.equal(parseRangeIntCell('', 0, 100, 'Obsequio X'), undefined);
    assert.throws(() => parseRangeIntCell('101', 0, 100, 'Obsequio X'), /entre 0 y 100/);
    assert.throws(() => parseRangeIntCell('5', 10, 150, 'Escala'), /entre 10 y 150/);
  });
});

describe('fichasToCsv', () => {
  it('genera cabecera + fila reimportable con el mismo numero de columnas', () => {
    const csv = fichasToCsv([ficha as never]);
    assert.ok(csv.startsWith('\uFEFFid;referencia;sku;titular;'));
    const rows = parseCsv(csv);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], [...FICHA_CSV_COLUMNS]);
    assert.equal(rows[0]?.[0], 'id');
    assert.equal(rows[1]?.length, FICHA_CSV_COLUMNS.length);

    const data = Object.fromEntries(rows[0]!.map((key, index) => [key, rows[1]![index]]));
    assert.equal(data.id, 'f1');
    assert.equal(data.referencia, 'JLC-001');
    assert.equal(data.titular, 'Parlante "X"');
    assert.equal(data.caracteristicas, 'Uno; dos\ncon "comillas"');
    assert.equal(data.producto_url, '/api/media/producto.png');
    assert.equal(data.obsequio_url, '/api/media/obsequio.png');
    assert.equal(data.obsequio_x, '72');
    assert.equal(data.obsequio_y, '88');
    assert.equal(data.obsequio_scale, '45');
    assert.equal(data.iconos_uno, 'bluetooth|usb');
    assert.deepEqual(parseIconsCell(data.iconos_dos ?? ''), ficha.iconosDos);
    assert.deepEqual(parseSpecsCell(data.especificaciones ?? ''), ficha.especificaciones);
    assert.deepEqual(parseLayoutCell(data.layout ?? ''), ficha.layout);
    assert.equal(data.grupo, 'Audio');
  });
});
