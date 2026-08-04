/**
 * redux-persist storage engine backed by IndexedDB.
 *
 * IndexedDB is the source of truth for everything that matters. localStorage is
 * used only for UI preferences that are cheap to lose (see uiPrefs.js).
 */

import { clear, createStore, del, get, set } from 'idb-keyval';

const dbStore = createStore('circadia', 'state');

/** @type {{getItem: Function, setItem: Function, removeItem: Function}} */
export const idbStorage = {
  async getItem(key) {
    try {
      const value = await get(key, dbStore);
      return value === undefined ? null : value;
    } catch (err) {
      console.error('[circadia] IndexedDB read failed', err);
      return null;
    }
  },
  async setItem(key, value) {
    try {
      await set(key, value, dbStore);
    } catch (err) {
      console.error('[circadia] IndexedDB write failed', err);
    }
  },
  async removeItem(key) {
    try {
      await del(key, dbStore);
    } catch (err) {
      console.error('[circadia] IndexedDB delete failed', err);
    }
  },
};

/** Nuke everything. Used by the recovery screen. */
export async function wipeStorage() {
  await clear(dbStore);
}
