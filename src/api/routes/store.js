import { jsonResponse, readStore, storageError } from '../_lib/store.js';

export async function onRequestGet({ env }) {
  try {
    const state = await readStore(env);
    if (!state) return jsonResponse({ ok: true, kvAvailable: true, data: null });
    return jsonResponse({
      ok: true,
      kvAvailable: true,
      data: {
        version: state.version,
        settings: state.settings,
        products: state.products,
        revision: state.revision,
        updatedAt: state.updatedAt
      }
    });
  } catch (error) {
    return storageError(error);
  }
}

