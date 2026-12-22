import { normalizeIcons, type Ficha, type FichaBlock, type FichaIconInput, type FichaZone } from './fichas';

/**
 * Render en cliente de una ficha sobre la plantilla del DOM.
 *
 * La plantilla (FichaTemplate.astro) trae un ejemplar de cada bloque con los
 * estilos ya calculados por Astro. Aqui solo se mueven nodos, se escriben
 * textos y se clonan los iconos; no se duplica markup.
 */

const TEXT_FIELDS = [
  'titular',
  'subtitulo',
  'referencia',
  'sku',
  'tag',
  'destacadoValor',
  'destacadoEtiqueta',
  'caracteristicas',
  'sello',
] as const;

type TextField = (typeof TEXT_FIELDS)[number];

function fieldValue(ficha: Ficha, field: TextField): string {
  return ficha[field] ?? '';
}

function hasContent(ficha: Ficha, block: FichaBlock): boolean {
  switch (block) {
    case 'titular':
      return Boolean(ficha.titular);
    case 'referencia':
      return Boolean(ficha.referencia);
    case 'tag':
      return Boolean(ficha.tag);
    case 'destacado':
      return Boolean(ficha.destacadoValor || ficha.destacadoEtiqueta);
    case 'caracteristicas':
      return Boolean(ficha.caracteristicas);
    case 'iconosUno':
      return ficha.iconosUno.length > 0;
    case 'iconosDos':
      return ficha.iconosDos.length > 0;
    case 'especificaciones':
      return ficha.especificaciones.length > 0;
    case 'sello':
      return Boolean(ficha.sello);
    case 'producto':
      return true;
    default:
      return false;
  }
}

export function applyFicha(root: HTMLElement, ficha: Ficha): void {
  // --- Fondo -------------------------------------------------------------
  root.classList.remove('sheet--acero', 'sheet--hielo', 'sheet--grafito');
  root.classList.add(`sheet--${ficha.fondo}`);

  // --- Textos ------------------------------------------------------------
  for (const field of TEXT_FIELDS) {
    root.querySelectorAll<HTMLElement>(`[data-field="${field}"]`).forEach((element) => {
      element.textContent = fieldValue(ficha, field);
    });
  }

  const subtitle = root.querySelector<HTMLElement>('[data-field="subtitulo"]');
  if (subtitle) {
    subtitle.hidden = !ficha.subtitulo;
    subtitle.classList.toggle('titular__sub--block', (ficha.subtitulo?.length ?? 0) > 14);
  }

  const skuRow = root.querySelector<HTMLElement>('[data-sku-row]');
  if (skuRow) skuRow.hidden = !ficha.sku;

  const destacadoLabel = root.querySelector<HTMLElement>('[data-field="destacadoEtiqueta"]');
  if (destacadoLabel) destacadoLabel.hidden = !ficha.destacadoEtiqueta;

  // --- Columnas ----------------------------------------------------------
  const grid = root.querySelector<HTMLElement>('.sheet__grid');
  if (grid) {
    grid.style.gridTemplateColumns = `${ficha.layout.ratio[0]}fr ${ficha.layout.ratio[1]}fr`;
  }

  const zones: Record<FichaZone, HTMLElement | null> = {
    left: root.querySelector<HTMLElement>('[data-zone="left"]'),
    right: root.querySelector<HTMLElement>('[data-zone="right"]'),
    bottom: root.querySelector<HTMLElement>('[data-zone="bottom"]'),
  };

  // Los bloques que no estan en el layout se guardan aqui (ocultos) para no
  // perderlos: si no, al mover nodos quedarian fuera del documento y el
  // editor no podria volver a insertarlos.
  const pool = ensureBlockPool(root);

  // Guardar referencias antes de vaciar (los nodos se reciclan).
  const blocks = new Map<string, HTMLElement>();
  root.querySelectorAll<HTMLElement>('[data-block]').forEach((element) => {
    const id = element.dataset.block;
    if (id) blocks.set(id, element);
  });

  for (const zone of Object.values(zones)) {
    if (zone) zone.replaceChildren();
  }

  const used = new Set<string>();
  (['left', 'right', 'bottom'] as const).forEach((zoneName) => {
    const container = zones[zoneName];
    const ids = ficha.layout[zoneName];
    if (!container) return;

    container.hidden = ids.length === 0;

    for (const id of ids) {
      const block = blocks.get(id);
      if (!block) continue;
      block.hidden = !hasContent(ficha, id);
      container.append(block);
      used.add(id);
    }
  });

  blocks.forEach((block, id) => {
    if (used.has(id)) return;
    block.hidden = true;
    pool.append(block);
  });

  // --- Listas dinamicas --------------------------------------------------
  renderIcons(root, 'iconosUno', ficha.iconosUno, ficha.iconosUnoCols);
  renderIcons(root, 'iconosDos', ficha.iconosDos, ficha.iconosDosCols);
  renderSpecs(root, ficha);

  // --- Producto ----------------------------------------------------------
  const image = root.querySelector<HTMLImageElement>('[data-field-img="producto"]');
  const empty = root.querySelector<HTMLElement>('[data-producto-empty]');
  if (image && empty) {
    if (ficha.productoUrl) {
      image.src = ficha.productoUrl;
      image.alt = ficha.titular;
      image.hidden = false;
      empty.hidden = true;
    } else {
      image.removeAttribute('src');
      image.hidden = true;
      empty.hidden = false;
    }
  }

  // Obsequio superpuesto al producto (x/y/escala en % del bloque producto).
  const obsequio = root.querySelector<HTMLImageElement>('[data-field-img="obsequio"]');
  if (obsequio) {
    if (ficha.obsequioUrl) {
      obsequio.src = ficha.obsequioUrl;
      obsequio.alt = '';
      obsequio.hidden = false;
      obsequio.style.setProperty('--obsequio-x', `${ficha.obsequioX ?? 50}%`);
      obsequio.style.setProperty('--obsequio-y', `${ficha.obsequioY ?? 50}%`);
      obsequio.style.setProperty('--obsequio-scale', `${ficha.obsequioScale ?? 50}%`);
    } else {
      obsequio.removeAttribute('src');
      obsequio.hidden = true;
    }
  }

  root.dataset.fichaId = ficha.id;

  // --- Presentacion: logos y fondo heredados del grupo -------------------
  const grupo = ficha.grupo;
  const headerLogo = grupo?.headerUrl ?? null;
  const footerLogo = grupo?.footerUrl ?? null;
  const fondoUrl = grupo?.fondoUrl ?? null;

  const customHeader = root.querySelector<HTMLImageElement>('[data-custom-header]');
  if (customHeader) {
    if (headerLogo) {
      customHeader.src = headerLogo;
      customHeader.hidden = false;
      customHeader.style.setProperty('--logo-x', `${grupo?.headerX ?? 0}px`);
      customHeader.style.setProperty('--logo-scale', String(grupo?.headerScale ?? 1));
    } else {
      customHeader.removeAttribute('src');
      customHeader.hidden = true;
    }
  }

  const customFooter = root.querySelector<HTMLImageElement>('[data-custom-footer]');
  if (customFooter) {
    if (footerLogo) {
      customFooter.src = footerLogo;
      customFooter.hidden = false;
      customFooter.style.setProperty('--logo-x', `${grupo?.footerX ?? 0}px`);
      customFooter.style.setProperty('--logo-scale', String(grupo?.footerScale ?? 1));
    } else {
      customFooter.removeAttribute('src');
      customFooter.hidden = true;
    }
  }

  const background = root.querySelector<HTMLElement>('.sheet__bg');
  if (background) {
    if (fondoUrl) {
      background.style.backgroundImage = `url("${fondoUrl}")`;
      background.style.backgroundSize = 'cover';
      background.style.backgroundPosition = 'center';
      background.style.backgroundRepeat = 'no-repeat';
      root.classList.add('sheet--bg-custom');
    } else {
      background.style.removeProperty('background-image');
      background.style.removeProperty('background-size');
      background.style.removeProperty('background-position');
      background.style.removeProperty('background-repeat');
      root.classList.remove('sheet--bg-custom');
    }
  }
}

function ensureBlockPool(root: HTMLElement): HTMLElement {
  let pool = root.querySelector<HTMLElement>('[data-block-pool]');
  if (!pool) {
    pool = document.createElement('div');
    pool.dataset.blockPool = 'true';
    pool.hidden = true;
    root.append(pool);
  }
  return pool;
}

function renderIcons(
  root: HTMLElement,
  blockId: 'iconosUno' | 'iconosDos',
  refs: FichaIconInput[],
  cols: number | null,
): void {
  const block = root.querySelector<HTMLElement>(`[data-block="${blockId}"]`);
  const library = document.getElementById('icono-template') as HTMLTemplateElement | null;
  if (!block || !library) return;

  if (cols) {
    block.dataset.cols = String(cols);
    block.style.setProperty('--iconos-cols', String(cols));
  } else {
    delete block.dataset.cols;
    block.style.removeProperty('--iconos-cols');
  }

  const figures: Node[] = [];

  for (const ref of normalizeIcons(refs)) {
    if (ref.slug) {
      const prototype = library.content.querySelector<HTMLElement>(`[data-icono="${ref.slug}"]`);
      if (!prototype) continue;

      const clone = prototype.cloneNode(true) as HTMLElement;
      const label = clone.querySelector<HTMLElement>('[data-icono-label]');
      if (label && ref.label?.trim()) label.textContent = ref.label.trim();
      figures.push(clone);
      continue;
    }

    if (ref.url) {
      const figure = document.createElement('figure');
      figure.className = 'f-icono';

      const image = document.createElement('img');
      image.className = 'f-icono__img';
      image.src = ref.url;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';

      const caption = document.createElement('figcaption');
      caption.className = 'f-icono__label';
      caption.dataset.iconoLabel = 'true';
      caption.textContent = ref.label?.trim() ?? '';

      figure.append(image, caption);
      figures.push(figure);
    }
  }

  block.replaceChildren(...figures);
  block.hidden = figures.length === 0;
}

function renderSpecs(root: HTMLElement, ficha: Ficha): void {
  const block = root.querySelector<HTMLElement>('[data-block="especificaciones"]');
  const template = document.getElementById('spec-template') as HTMLTemplateElement | null;
  if (!block || !template) return;

  const rows: Node[] = ficha.especificaciones.map((spec) => {
    const node = template.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
    if (!node) return document.createComment('spec');

    const label = node.querySelector<HTMLElement>('[data-field="specEtiqueta"]');
    const value = node.querySelector<HTMLElement>('[data-field="specValor"]');
    if (label) label.textContent = spec.etiqueta;
    if (value) value.textContent = spec.valor;
    return node;
  });

  block.replaceChildren(...rows);
  block.hidden = rows.length === 0;
}

/** Copia la plantilla de ficha que vive en el documento. */
export function cloneSheetTemplate(): HTMLElement | null {
  const template = document.getElementById('ficha-template') as HTMLTemplateElement | null;
  const sheet = template?.content.querySelector<HTMLElement>('[data-sheet]');
  return sheet ? (sheet.cloneNode(true) as HTMLElement) : null;
}
