import { renderToStaticMarkup } from 'react-dom/server';
import {
  Anchor,
  Building2,
  Castle,
  Church,
  House,
  Landmark,
  MapPin,
  Mountain,
  Star,
  Swords,
  TreePine,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { PinColor, PinIcon } from '@wb/core/shared';

export const PIN_ICON: Record<PinIcon, { label: string; Icon: LucideIcon }> = {
  pin: { label: 'Pin', Icon: MapPin },
  city: { label: 'City', Icon: Building2 },
  castle: { label: 'Castle', Icon: Castle },
  village: { label: 'Village', Icon: House },
  ruin: { label: 'Ruin', Icon: Landmark },
  mountain: { label: 'Mountain', Icon: Mountain },
  forest: { label: 'Forest', Icon: TreePine },
  water: { label: 'Water', Icon: Waves },
  port: { label: 'Port', Icon: Anchor },
  temple: { label: 'Temple', Icon: Church },
  battle: { label: 'Battle', Icon: Swords },
  star: { label: 'Point of interest', Icon: Star },
};

export const PIN_COLOR_LABEL: Record<PinColor, string> = {
  accent: 'Accent',
  ink: 'Ink',
  detect: 'Ochre',
  danger: 'Red',
  success: 'Green',
  warning: 'Amber',
};

const cache = new Map<string, string>();

/** Marker HTML for Leaflet: a teardrop in a theme color with the icon inside, plus a label. */
export function pinHtml(icon: PinIcon, color: PinColor, label: string, selected: boolean): string {
  const key = `${icon}|${color}`;
  let svg = cache.get(key);
  if (!svg) {
    const { Icon } = PIN_ICON[icon] ?? PIN_ICON.pin;
    svg = renderToStaticMarkup(<Icon size={14} strokeWidth={2.25} aria-hidden />);
    cache.set(key, svg);
  }
  const safe = label.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!,
  );
  return `<div class="map-pin${selected ? ' is-selected' : ''}" style="--pin: var(--wb-${color})">
    <span class="map-pin-head">${svg}</span>
    ${safe ? `<span class="map-pin-label">${safe}</span>` : ''}
  </div>`;
}
