import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normalizeHeader, parseCsv } from './csv.ts';

describe('parseCsv', () => {
  it('detecta el delimitador punto y coma', () => {
    const rows = parseCsv('referencia;titular\nA;Uno');
    assert.deepEqual(rows, [
      ['referencia', 'titular'],
      ['A', 'Uno'],
    ]);
  });

  it('detecta el delimitador coma', () => {
    const rows = parseCsv('referencia,titular\nA,Uno');
    assert.deepEqual(rows, [
      ['referencia', 'titular'],
      ['A', 'Uno'],
    ]);
  });

  it('respeta comillas con delimitador dentro', () => {
    const rows = parseCsv('titular;caracteristicas\nA;"uno; dos"');
    assert.deepEqual(rows[1], ['A', 'uno; dos']);
  });

  it('desescapa comillas dobles', () => {
    const rows = parseCsv('titular\n"Parlante ""X"""');
    assert.equal(rows[1]?.[0], 'Parlante "X"');
  });

  it('ignora el BOM y las lineas vacias', () => {
    const rows = parseCsv('\uFEFFreferencia\n\nA\n\n');
    assert.deepEqual(rows, [['referencia'], ['A']]);
  });

  it('soporta saltos de linea CRLF', () => {
    const rows = parseCsv('a,b\r\n1,2\r\n');
    assert.deepEqual(rows, [
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('normalizeHeader', () => {
  it('minusculas, sin acentos y con guion bajo', () => {
    assert.equal(normalizeHeader('  Destacado Valor '), 'destacado_valor');
    assert.equal(normalizeHeader('Características'), 'caracteristicas');
    assert.equal(normalizeHeader('Iconos Dos'), 'iconos_dos');
  });
});
