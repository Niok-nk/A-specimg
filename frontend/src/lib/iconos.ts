/**
 * Biblioteca de iconos de ficha (line art 24x24).
 * El slug es lo que se guarda en la ficha; el backend solo valida el formato.
 * Se usa tanto en el render como en el selector del editor.
 */

export interface FichaIcon {
  slug: string;
  label: string;
  /** Contenido del <svg viewBox="0 0 24 24">. Trazos sobre currentColor. */
  svg: string;
}

const stroke = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';

export const FICHA_ICONS: FichaIcon[] = [
  {
    slug: 'aire-caliente',
    label: 'Aire caliente',
    svg: `<g ${stroke}><path d="M3 8h9a3 3 0 1 0-3-3"/><path d="M3 12h13a3 3 0 1 1-3 3"/><path d="M3 16h7"/></g>`,
  },
  {
    slug: 'temporizador',
    label: 'Temporizador',
    svg: `<g ${stroke}><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.8"/><path d="M9 2.5h6"/></g>`,
  },
  {
    slug: 'antiadherente',
    label: 'Antiaderente',
    svg: `<g ${stroke}><circle cx="10" cy="11" r="7"/><path d="M17 11h4"/><path d="M10 6.5v9"/></g>`,
  },
  {
    slug: 'temperatura',
    label: 'Temperatura',
    svg: `<g ${stroke}><path d="M14 14.5V5a2 2 0 1 0-4 0v9.5a4 4 0 1 0 4 0Z"/><path d="M12 9v6"/></g>`,
  },
  {
    slug: 'tv',
    label: 'Televisor',
    svg: `<g ${stroke}><rect x="2.5" y="4.5" width="19" height="12.5" rx="2"/><path d="M8 20.5h8"/><path d="M12 17v3.5"/></g>`,
  },
  {
    slug: 'bluetooth',
    label: 'Bluetooth',
    svg: `<g ${stroke}><path d="M8 8.5 16 15l-4 3.5v-13L16 9l-8 6.5"/></g>`,
  },
  {
    slug: 'hdmi',
    label: 'HDMI',
    svg: `<g ${stroke}><path d="M3 9.5h18v4.2a1.3 1.3 0 0 1-1.3 1.3H4.3A1.3 1.3 0 0 1 3 13.7V9.5Z"/><path d="M6 9.5V7.2h12v2.3"/></g>`,
  },
  {
    slug: 'usb',
    label: 'USB',
    svg: `<g ${stroke}><path d="M12 21V6"/><path d="M12 6 9 9"/><path d="M12 6l3 3"/><circle cx="12" cy="3.6" r="1.1"/><path d="M9.2 12.4 6 15.6l-1.8-1.8"/><rect x="14.5" y="11.2" width="3.6" height="3.6" rx=".7"/></g>`,
  },
  {
    slug: 'smart-remote',
    label: 'Smart remote',
    svg: `<g ${stroke}><rect x="8" y="2.5" width="8" height="19" rx="3"/><circle cx="12" cy="7" r="1"/><circle cx="12" cy="11.4" r="3"/><path d="M9.6 17.2h4.8"/></g>`,
  },
  {
    slug: 'comando-voz',
    label: 'Comando de voz',
    svg: `<g ${stroke}><rect x="9" y="2.5" width="6" height="10.5" rx="3"/><path d="M6 11a6 6 0 0 0 12 0"/><path d="M12 17v4"/></g>`,
  },
  {
    slug: 'dolby',
    label: 'Dolby Audio',
    svg: `<g ${stroke}><path d="M4 10v4"/><path d="M8 7v10"/><path d="M12 4.5v15"/><path d="M16 7v10"/><path d="M20 10v4"/></g>`,
  },
  {
    slug: 'hey-google',
    label: 'Hey Google',
    svg: `<g ${stroke}><circle cx="12" cy="12" r="8.5"/><path d="M15.6 9.6a4 4 0 1 0 .9 4.4h-4"/></g>`,
  },
  {
    slug: 'sd',
    label: 'Tarjeta SD',
    svg: `<g ${stroke}><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 3v5.5h6V3"/><path d="M9.8 3v3.2M11.6 3v3.2M13.4 3v3.2"/></g>`,
  },
  {
    slug: 'fm',
    label: 'Radio FM',
    svg: `<g ${stroke}><path d="M4 20.5h16"/><path d="M12 20.5V9.5"/><path d="M12 9.5 19 4"/><circle cx="12" cy="9.5" r="2.2"/></g>`,
  },
  {
    slug: 'tws',
    label: 'TWS',
    svg: `<g ${stroke}><circle cx="8" cy="6.2" r="2.8"/><path d="M8 9v6.2a3 3 0 0 0 3 3"/><circle cx="16" cy="6.2" r="2.8"/><path d="M16 9v6.2a3 3 0 0 1-3 3"/></g>`,
  },
  {
    slug: 'gas-ecologico',
    label: 'Gas ecológico',
    svg: `<g ${stroke}><path d="M12 21c4 0 7-2.7 7-6.5C19 9 12 3 12 3S5 9 5 14.5C5 18.3 8 21 12 21Z"/><path d="M12 21v-7"/></g>`,
  },
  {
    slug: 'medidas',
    label: 'Medidas',
    svg: `<g ${stroke}><rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3.2M9.5 8v4.4M13 8v3.2M16.5 8v4.4M20 8v3.2"/></g>`,
  },
  {
    slug: 'garantia',
    label: 'Garantía',
    svg: `<g ${stroke}><path d="M12 3 5 6v5c0 4 2.9 7.6 7 8.9 4.1-1.3 7-4.9 7-8.9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/></g>`,
  },
  {
    slug: 'no-frost',
    label: 'No Frost',
    svg: `<g ${stroke}><path d="M12 2.5v19"/><path d="M4 7.2l16 9.6"/><path d="M20 7.2 4 16.8"/><path d="M9.5 4.5 12 7l2.5-2.5"/><path d="M9.5 19.5 12 17l2.5 2.5"/></g>`,
  },
  {
    slug: 'dispensador',
    label: 'Dispensador',
    svg: `<g ${stroke}><path d="M12 3s6 6.4 6 10.4A6 6 0 0 1 6 13.4C6 9.4 12 3 12 3Z"/></g>`,
  },
  {
    slug: 'energia-a',
    label: 'Eficiencia A',
    svg: `<g ${stroke}><circle cx="12" cy="12" r="9"/><path d="m13 7-5 7h4l-1 4 5-7h-4l1-4Z"/></g>`,
  },
  {
    slug: 'led',
    label: 'Iluminación LED',
    svg: `<g ${stroke}><path d="M9 17.5h6"/><path d="M10 21h4"/><path d="M12 2.5a6 6 0 0 0-3.5 10.9c.4.3.5.7.5 1.2v.9h6v-.9c0-.5.1-.9.5-1.2A6 6 0 0 0 12 2.5Z"/></g>`,
  },
  {
    slug: 'wifi',
    label: 'Wifi',
    svg: `<g ${stroke}><path d="M3.5 9a12 12 0 0 1 17 0"/><path d="M6.8 12.5a7.5 7.5 0 0 1 10.4 0"/><path d="M10 16a3.5 3.5 0 0 1 4 0"/><circle cx="12" cy="19" r=".8" fill="currentColor" stroke="none"/></g>`,
  },
  {
    slug: 'control',
    label: 'Control remoto',
    svg: `<g ${stroke}><rect x="7" y="2.5" width="10" height="19" rx="3"/><circle cx="12" cy="6.5" r="1.4"/><path d="M9.5 11h5M9.5 14h5M9.5 17h5"/></g>`,
  },
  {
    slug: 'eco',
    label: 'Ecológico',
    svg: `<g ${stroke}><path d="M20 4c-9.5 0-16 3.6-16 10.6 0 2.2.8 4 2.1 5.4C7.6 15.4 11.5 12 17 11c-4.6 2.4-7.6 5.6-9 9.4"/></g>`,
  },
];

const BY_SLUG = new Map(FICHA_ICONS.map((icon) => [icon.slug, icon]));

export function findIcon(slug: string): FichaIcon | undefined {
  return BY_SLUG.get(slug);
}
