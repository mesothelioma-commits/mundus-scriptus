import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { assetUrl, uploadImage } from '@/lib/api';
import { mapApi, useMapMutation, useMaps } from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';
import { MapEditor } from './MapEditor';
import { useBackHandler } from '@/lib/back';

/** Read an image's pixel size before uploading it. */
function imageSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => reject(new Error('That image could not be opened'));
    img.src = url;
  });
}

export function MapsView() {
  const { mapId, openMap } = useUi();
  // Phones: Back leaves a map for the list of maps.
  useBackHandler(!!mapId, () => openMap(null));
  const maps = useMaps();
  const [adding, setAdding] = useState(false);

  if (mapId && maps.data?.some((m) => m.id === mapId)) {
    return <MapEditor key={mapId} mapId={mapId} />;
  }

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-10 py-5 sm:py-8">
      <div className="flex items-center justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <h1 className="text-2xl sm:text-display">Maps</h1>
        <Button onClick={() => setAdding(true)}>
          <ImagePlus className="size-4" /> Add a map
        </Button>
      </div>
      {maps.isPending ? null : maps.data?.length === 0 ? (
        <EmptyState
          title="No maps yet"
          action={<Button onClick={() => setAdding(true)}>Upload a map image</Button>}
        >
          Use any image: a hand-drawn sketch, a scan, or art from a map-making app. Pin places from
          your codex onto it.
        </EmptyState>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
          {maps.data?.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => openMap(m.id)}
                className="block w-full overflow-hidden rounded-card border bg-surface text-left transition-colors hover:border-line-strong"
              >
                <img
                  src={assetUrl(m.image) ?? ''}
                  alt=""
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="px-3 py-2">
                  <div className="truncate font-heading text-lg">{m.name}</div>
                  <div className="text-xs text-muted tabular-nums">
                    {m.width.toLocaleString()} by {m.height.toLocaleString()} pixels
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddMapDialog open={adding} onOpenChange={setAdding} onCreated={openMap} />
    </div>
  );
}

export function AddMapDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const create = useMapMutation(mapApi.createMap);

  const pick = (f: File) => {
    setFile(f);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(f));
    if (!name) setName(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const size = await imageSize(file);
      const image = await uploadImage(file);
      const map = await create.mutateAsync({ name: name.trim(), image, ...size });
      onOpenChange(false);
      setName('');
      setFile(null);
      setPreview(null);
      onCreated(map.id);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add a map"
      width="w-[32rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!file || !name.trim() || busy} onClick={submit}>
            {busy ? 'Adding…' : 'Add map'}
          </Button>
        </>
      }
    >
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) pick(f);
        }}
        className="flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-card border-2 border-dashed border-line-strong bg-bg text-muted hover:border-accent hover:text-accent"
      >
        {preview ? (
          <img src={preview} alt="" className="size-full object-contain" />
        ) : (
          <span className="text-sm">Choose or drop a PNG, JPEG or WebP image</span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) pick(f);
          e.target.value = '';
        }}
      />
      <FieldRow label="Name" className="mt-4">
        {(id) => (
          <Input
            id={id}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="The Salt Coast"
          />
        )}
      </FieldRow>
    </Dialog>
  );
}
