/**
 * Escalado de las fichas (1080x1350) a cualquier contenedor.
 * El lienzo se dibuja a tamano real y se transforma; nunca se reflowea.
 */

export const SHEET_WIDTH = 1080;
export const SHEET_HEIGHT = 1350;

export function fitSheetFrame(frame: HTMLElement): void {
  const sheet = frame.querySelector<HTMLElement>('[data-sheet]');
  if (!sheet) return;

  const width = frame.clientWidth;
  if (width <= 0) return;

  const scale = width / SHEET_WIDTH;
  sheet.style.setProperty('--sheet-scale', String(scale));
  frame.style.height = `${Math.round(SHEET_HEIGHT * scale)}px`;
}

let observer: ResizeObserver | null = null;

/** Observa y ajusta todos los marcos dentro de `scope`. */
export function mountSheetFrames(scope: ParentNode = document): void {
  const frames = scope.querySelectorAll<HTMLElement>('[data-sheet-frame]');
  if (frames.length === 0) return;

  if (!observer && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver((entries) => {
      for (const entry of entries) fitSheetFrame(entry.target as HTMLElement);
    });
  }

  for (const frame of frames) {
    observer?.observe(frame);
    fitSheetFrame(frame);
  }
}
