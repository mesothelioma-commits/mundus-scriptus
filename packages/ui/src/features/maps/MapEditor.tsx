import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChevronRight, Layers, MapPinPlus, MoreHorizontal, Trash2, X } from 'lucide-react';
import {
  TRADE_ROUTE,
  PIN_COLORS,
  PIN_ICONS,
  type MapPin,
  type PinColor,
  type PinIcon,
  type WorldMap,
} from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import { mapApi, useEntries, useMap, useMapMutation, useMaps, type MapDetail } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input, Select, Textarea } from '@/components/ui/Field';
import { Menu, MenuItem, MenuSeparator, Popover } from '@/components/ui/Menu';
import { EntryPicker } from '@/components/EntryPicker';
import { toastError } from '@/components/ui/Toast';
import { PIN_COLOR_LABEL, PIN_ICON, pinHtml } from './pinIcons';
import { SidePane } from '@/components/ui/SidePane';

const ROUTES_LAYER = 'Trade routes';

/** Image pixels (origin top-left) to Leaflet's simple CRS (origin bottom-left) and back. */
export const toLatLng = (x: number, y: number, height: number) => L.latLng(height - y, x);
export const fromLatLng = (ll: L.LatLng, map: WorldMap) => ({
  x: Math.min(map.width, Math.max(0, ll.lng)),
  y: Math.min(map.height, Math.max(0, map.height - ll.lat)),
});

export function MapEditor({ mapId }: { mapId: string }) {
  const detail = useMap(mapId);
  if (detail.isPending) return <div aria-busy="true" className="h-full" />;
  if (detail.isError) return <div className="p-8 text-danger">{detail.error.message}</div>;
  return <LoadedMap detail={detail.data} />;
}

function LoadedMap({ detail }: { detail: MapDetail }) {
  const { map, pins, parents } = detail;
  const { openMap, openEntry } = useUi();
  const entries = useEntries();
  const el = useRef<HTMLDivElement>(null);
  const leaflet = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const createPin = useMapMutation(mapApi.createPin);
  const updatePin = useMapMutation(mapApi.updatePin);
  const deleteMap = useMapMutation(mapApi.deleteMap);

  const layers = useMemo(() => [...new Set(['Places', ...pins.map((p) => p.layer)])], [pins]);
  const nameOf = (p: MapPin) =>
    p.label || entries.data?.find((e) => e.id === p.entryId)?.name || '';

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const bounds = L.latLngBounds([0, 0], [map.height, map.width]);
    const m = L.map(el.current, {
      crs: L.CRS.Simple,
      minZoom: -6,
      maxZoom: 4,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      attributionControl: false,
      maxBounds: bounds.pad(0.5),
    });
    L.imageOverlay(assetUrl(map.image) ?? '', bounds).addTo(m);
    m.fitBounds(bounds);
    m.setMinZoom(m.getZoom() - 1);
    leaflet.current = m;
    const current = markers.current;
    // Panels opening beside the map change its size; Leaflet must know, or clicks land off-target.
    const resize = new ResizeObserver(() => m.invalidateSize({ pan: false }));
    resize.observe(el.current);
    return () => {
      resize.disconnect();
      m.remove();
      leaflet.current = null;
      current.clear();
    };
  }, [map.image, map.width, map.height]);

  // Clicking the map places a pin while in "add" mode.
  useEffect(() => {
    const m = leaflet.current;
    if (!m) return;
    const onClick = (e: L.LeafletMouseEvent) => {
      if (!adding) {
        setSelected(null);
        return;
      }
      const { x, y } = fromLatLng(e.latlng, map);
      setAdding(false);
      createPin.mutate(
        { mapId: map.id, x, y, layer: layers.find((l) => !hidden.includes(l)) ?? 'Places' },
        { onSuccess: (p) => setSelected(p.id), onError: toastError },
      );
    };
    m.on('click', onClick);
    el.current?.classList.toggle('is-adding', adding);
    return () => {
      m.off('click', onClick);
    };
  }, [adding, map, createPin, layers, hidden]);

  // Trade routes whose two ends are both pinned on this map, drawn as dashed lines.
  const routes = useMemo(() => {
    const pinOf = (entryId: unknown) =>
      typeof entryId === 'string' ? pins.find((p) => p.entryId === entryId) : undefined;
    return (entries.data ?? [])
      .filter((e) => e.type === TRADE_ROUTE)
      .map((r) => ({ route: r, from: pinOf(r.fields.from), to: pinOf(r.fields.to) }))
      .filter((r): r is { route: typeof r.route; from: MapPin; to: MapPin } => !!r.from && !!r.to);
  }, [entries.data, pins]);

  useEffect(() => {
    const m = leaflet.current;
    if (!m || hidden.includes(ROUTES_LAYER)) return;
    const group = L.layerGroup(
      routes.map(({ route, from, to }) =>
        L.polyline([toLatLng(from.x, from.y, map.height), toLatLng(to.x, to.y, map.height)], {
          className: 'map-route',
          weight: 3,
          dashArray: '8 6',
          interactive: true,
        })
          .bindTooltip(route.name, { sticky: true, className: 'map-route-tooltip' })
          .on('click', () => openEntry(route.id)),
      ),
    ).addTo(m);
    // Routes sit under the pins.
    group.eachLayer((l) => (l as L.Polyline).bringToBack());
    return () => {
      group.remove();
    };
  }, [routes, hidden, map.height, openEntry]);

  // Keep markers in step with the pins.
  useEffect(() => {
    const m = leaflet.current;
    if (!m) return;
    const seen = new Set<string>();
    for (const p of pins) {
      seen.add(p.id);
      const visible = !hidden.includes(p.layer);
      const icon = L.divIcon({
        html: pinHtml(p.icon, p.color, nameOf(p), p.id === selected),
        className: 'map-pin-wrap',
        iconSize: [28, 34],
        iconAnchor: [14, 32],
      });
      let marker = markers.current.get(p.id);
      if (!marker) {
        marker = L.marker(toLatLng(p.x, p.y, map.height), {
          icon,
          draggable: true,
          keyboard: true,
          title: nameOf(p) || 'Pin',
        });
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelected(p.id);
        });
        marker.on('dragend', () => {
          const { x, y } = fromLatLng(marker!.getLatLng(), map);
          updatePin.mutate({ id: p.id, x, y }, { onError: toastError });
        });
        markers.current.set(p.id, marker);
      } else {
        marker.setLatLng(toLatLng(p.x, p.y, map.height));
        marker.setIcon(icon);
      }
      if (visible && !m.hasLayer(marker)) marker.addTo(m);
      if (!visible && m.hasLayer(marker)) marker.remove();
    }
    for (const [id, marker] of markers.current) {
      if (!seen.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, hidden, selected, entries.data, map]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (setAdding(false), setSelected(null));
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pin = pins.find((p) => p.id === selected) ?? null;
  const linkedEntry = map.entryId ? entries.data?.find((e) => e.id === map.entryId) : null;

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b bg-surface px-4 py-2">
          <nav aria-label="Map trail" className="flex min-w-0 items-center gap-1 text-sm">
            <button
              type="button"
              className="text-muted hover:text-ink"
              onClick={() => openMap(null)}
            >
              Maps
            </button>
            {[...parents].reverse().map((p) => (
              <span key={p.id} className="flex items-center gap-1">
                <ChevronRight className="size-3.5 text-muted" />
                <button
                  type="button"
                  className="text-muted hover:text-ink"
                  onClick={() => openMap(p.id)}
                >
                  {p.name}
                </button>
              </span>
            ))}
            <ChevronRight className="size-3.5 text-muted" />
            <h1 className="truncate font-heading text-lg">{map.name}</h1>
            {linkedEntry && (
              <button
                type="button"
                className="ml-2 text-xs text-accent hover:underline"
                onClick={() => openEntry(linkedEntry.id)}
              >
                {linkedEntry.name} in the codex
              </button>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant={adding ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={adding}
              onClick={() => setAdding((a) => !a)}
            >
              <MapPinPlus className="size-3.5" /> {adding ? 'Click the map to place it' : 'Add pin'}
            </Button>
            <Popover
              align="end"
              trigger={
                <Button variant="quiet" size="sm">
                  <Layers className="size-3.5" /> Layers
                </Button>
              }
              className="w-[14rem]"
            >
              <div className="space-y-1.5">
                {layers.map((l) => (
                  <label key={l} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!hidden.includes(l)}
                      onChange={(e) =>
                        setHidden((h) => (e.target.checked ? h.filter((x) => x !== l) : [...h, l]))
                      }
                    />
                    <span className="flex-1">{l}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {pins.filter((p) => p.layer === l).length}
                    </span>
                  </label>
                ))}
                {routes.length > 0 && (
                  <label className="flex items-center gap-2 border-t pt-1.5">
                    <input
                      type="checkbox"
                      checked={!hidden.includes(ROUTES_LAYER)}
                      onChange={(e) =>
                        setHidden((h) =>
                          e.target.checked
                            ? h.filter((x) => x !== ROUTES_LAYER)
                            : [...h, ROUTES_LAYER],
                        )
                      }
                    />
                    <span className="flex-1">{ROUTES_LAYER}</span>
                    <span className="text-xs text-muted tabular-nums">{routes.length}</span>
                  </label>
                )}
              </div>
            </Popover>
            <Menu
              align="end"
              trigger={
                <Button variant="quiet" size="icon" aria-label="Map options">
                  <MoreHorizontal className="size-4" />
                </Button>
              }
            >
              <MenuItem onSelect={() => setRenaming(true)}>Rename or link to a place</MenuItem>
              <MenuSeparator />
              <MenuItem
                danger
                icon={<Trash2 className="size-4" />}
                onSelect={() => setConfirmDelete(true)}
              >
                Delete map
              </MenuItem>
            </Menu>
          </div>
        </header>
        <div
          ref={el}
          className="map-canvas min-h-0 flex-1"
          role="application"
          aria-label={`Map of ${map.name}. ${pins.length} pins.`}
        />
        <PinList
          pins={pins.filter((p) => !hidden.includes(p.layer))}
          nameOf={nameOf}
          selected={selected}
          onSelect={(id) => {
            setSelected(id);
            const p = pins.find((x) => x.id === id);
            if (p) leaflet.current?.panTo(toLatLng(p.x, p.y, map.height));
          }}
        />
      </div>

      {pin && (
        <PinPanel
          key={pin.id}
          pin={pin}
          map={map}
          layers={layers}
          onClose={() => setSelected(null)}
        />
      )}

      <RenameMapDialog open={renaming} onOpenChange={setRenaming} map={map} />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${map.name}?`}
        description={`The map and its ${pins.length} pins are removed. The image file stays in the world folder; codex entries are not affected.`}
        confirmLabel="Delete map"
        onConfirm={() =>
          deleteMap.mutate(map.id, { onSuccess: () => openMap(null), onError: toastError })
        }
      />
    </div>
  );
}

/** The pins as a list: an accessible way to reach every pin without a mouse. */
function PinList({
  pins,
  nameOf,
  selected,
  onSelect,
}: {
  pins: MapPin[];
  nameOf: (p: MapPin) => string;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  if (pins.length === 0) return null;
  return (
    <ul
      aria-label="Pins on this map"
      className="flex max-h-[6rem] flex-wrap gap-1.5 overflow-y-auto border-t bg-surface px-4 py-2"
    >
      {pins.map((p) => {
        const { Icon } = PIN_ICON[p.icon] ?? PIN_ICON.pin;
        return (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onSelect(p.id)}
              aria-current={p.id === selected ? 'true' : undefined}
              className={cn(
                'flex h-7 items-center gap-1.5 rounded-control border px-2 text-sm',
                p.id === selected ? 'border-accent bg-accent-soft' : 'hover:border-line-strong',
              )}
            >
              <Icon className="size-3.5" style={{ color: `var(--wb-${p.color})` }} aria-hidden />
              {nameOf(p) || 'Unnamed pin'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function PinPanel({
  pin,
  map,
  layers,
  onClose,
}: {
  pin: MapPin;
  map: WorldMap;
  layers: string[];
  onClose: () => void;
}) {
  const entries = useEntries();
  const maps = useMaps();
  const { openEntry, openMap } = useUi();
  const update = useMapMutation(mapApi.updatePin);
  const remove = useMapMutation(mapApi.deletePin);
  const [label, setLabel] = useState(pin.label);
  const [note, setNote] = useState(pin.note);
  const [layer, setLayer] = useState(pin.layer);
  const entry = pin.entryId ? entries.data?.find((e) => e.id === pin.entryId) : null;
  const save = (p: Partial<MapPin>) => update.mutate({ id: pin.id, ...p }, { onError: toastError });

  return (
    <SidePane
      open
      onOpenChange={(o) => !o && onClose()}
      ownHeader
      title="Pin"
      ariaLabel="Pin"
      className="flex w-[22rem] shrink-0 flex-col border-l bg-panel"
    >
      <div className="flex items-center justify-between border-b px-4 py-2 max-sm:flex-wrap max-sm:gap-y-2">
        <h2 className="font-heading text-lg">{label || entry?.name || 'New pin'}</h2>
        <Button variant="quiet" size="icon-sm" aria-label="Close" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <FieldRow label="Codex entry" help="The place, event or thing this pin marks.">
          {(id) => (
            <div className="flex gap-2">
              <EntryPicker
                selected={pin.entryId ? [pin.entryId] : []}
                onPick={(e) => save({ entryId: e.id })}
                trigger={
                  <button id={id} type="button" className="field flex items-center text-left">
                    {entry ? entry.name : <span className="text-muted">Choose an entry…</span>}
                  </button>
                }
              />
              {entry && (
                <Button
                  variant="quiet"
                  size="icon"
                  aria-label="Unlink entry"
                  onClick={() => save({ entryId: null })}
                >
                  <X className="size-4" />
                </Button>
              )}
            </div>
          )}
        </FieldRow>
        {entry && (
          <div className="rounded-card border bg-surface p-3 text-sm">
            {entry.summary || <span className="text-muted">No summary yet.</span>}
            <Button
              variant="quiet"
              size="sm"
              className="mt-2 -ml-2"
              onClick={() => openEntry(entry.id)}
            >
              Open in codex
            </Button>
          </div>
        )}
        <FieldRow label="Label" help={entry ? `Leave empty to show “${entry.name}”.` : undefined}>
          {(id) => (
            <Input
              id={id}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onBlur={() => label !== pin.label && save({ label })}
            />
          )}
        </FieldRow>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Symbol</legend>
          <div className="grid grid-cols-6 gap-1">
            {PIN_ICONS.map((i) => {
              const { Icon, label: l } = PIN_ICON[i];
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={l}
                  title={l}
                  aria-pressed={pin.icon === i}
                  onClick={() => save({ icon: i as PinIcon })}
                  className={cn(
                    'flex aspect-square items-center justify-center rounded-control border',
                    pin.icon === i
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'hover:border-line-strong',
                  )}
                >
                  <Icon className="size-4" />
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Color</legend>
          <div className="flex gap-1.5">
            {PIN_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={PIN_COLOR_LABEL[c]}
                title={PIN_COLOR_LABEL[c]}
                aria-pressed={pin.color === c}
                onClick={() => save({ color: c as PinColor })}
                className={cn(
                  'size-7 rounded-full border-2',
                  pin.color === c ? 'border-ink' : 'border-transparent',
                )}
                style={{ background: `var(--wb-${c})` }}
              />
            ))}
          </div>
        </fieldset>
        <FieldRow label="Layer" help="Group pins so you can show or hide them together.">
          {(id) => (
            <>
              <Input
                id={id}
                list="pin-layers"
                value={layer}
                onChange={(e) => setLayer(e.target.value)}
                onBlur={() => layer.trim() && layer !== pin.layer && save({ layer: layer.trim() })}
              />
              <datalist id="pin-layers">
                {layers.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </>
          )}
        </FieldRow>
        <FieldRow label="Opens a closer map" help="Click through from a region to its city map.">
          {(id) => (
            <div className="flex gap-2">
              <Select
                id={id}
                value={pin.childMapId ?? ''}
                onChange={(e) => save({ childMapId: e.target.value || null })}
              >
                <option value="">None</option>
                {maps.data
                  ?.filter((m) => m.id !== map.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </Select>
              {pin.childMapId && (
                <Button variant="secondary" onClick={() => openMap(pin.childMapId)}>
                  Open
                </Button>
              )}
            </div>
          )}
        </FieldRow>
        <FieldRow label="Notes">
          {(id) => (
            <Textarea
              id={id}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => note !== pin.note && save({ note })}
            />
          )}
        </FieldRow>
      </div>
      <div className="border-t p-3">
        <Button
          variant="danger"
          size="sm"
          onClick={() => remove.mutate(pin.id, { onSuccess: onClose, onError: toastError })}
        >
          Delete pin
        </Button>
      </div>
    </SidePane>
  );
}

function RenameMapDialog({
  open,
  onOpenChange,
  map,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  map: WorldMap;
}) {
  const entries = useEntries();
  const [name, setName] = useState(map.name);
  const [entryId, setEntryId] = useState<string | null>(map.entryId);
  const update = useMapMutation(mapApi.updateMap);
  const entry = entryId ? entries.data?.find((e) => e.id === entryId) : null;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Map details"
      width="w-[28rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!name.trim()}
            onClick={() =>
              update.mutate(
                { id: map.id, name: name.trim(), entryId },
                { onSuccess: () => onOpenChange(false), onError: toastError },
              )
            }
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <FieldRow label="Name">
          {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}
        </FieldRow>
        <FieldRow label="Shows the place" help="Link the map to its region or city in the codex.">
          {(id) => (
            <div className="flex gap-2">
              <EntryPicker
                selected={entryId ? [entryId] : []}
                onPick={(e) => setEntryId(e.id)}
                trigger={
                  <button id={id} type="button" className="field flex items-center text-left">
                    {entry ? entry.name : <span className="text-muted">No place linked</span>}
                  </button>
                }
              />
              {entry && (
                <Button
                  variant="quiet"
                  size="icon"
                  aria-label="Unlink place"
                  onClick={() => setEntryId(null)}
                >
                  <X className="size-4" />
                </Button>
              )}
            </div>
          )}
        </FieldRow>
      </div>
    </Dialog>
  );
}
