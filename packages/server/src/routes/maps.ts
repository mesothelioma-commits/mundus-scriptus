import { createMapInput, createPinInput, updateMapInput, updatePinInput } from '@wb/core';
import type { App } from '../app.js';
import { idParam } from '../app.js';

export function mapRoutes(app: App) {
  const maps = () => app.state.world.maps;

  app.get('/api/maps', async () => ({ maps: maps().maps() }));
  app.post('/api/maps', async (req) => maps().createMap(createMapInput.parse(req.body)));
  app.get('/api/maps/:id', async (req) => {
    const id = idParam(req);
    return { map: maps().getMap(id), pins: maps().pins(id), parents: maps().parents(id) };
  });
  app.patch('/api/maps/:id', async (req) =>
    maps().updateMap(idParam(req), updateMapInput.parse(req.body)),
  );
  app.delete('/api/maps/:id', async (req) => {
    maps().deleteMap(idParam(req));
    return { ok: true };
  });

  app.post('/api/pins', async (req) => maps().createPin(createPinInput.parse(req.body)));
  app.patch('/api/pins/:id', async (req) =>
    maps().updatePin(idParam(req), updatePinInput.parse(req.body)),
  );
  app.delete('/api/pins/:id', async (req) => {
    maps().deletePin(idParam(req));
    return { ok: true };
  });
}
