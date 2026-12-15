(function () {
  const Grove = (window.Grove = window.Grove || {});

  const DB_NAME = 'GroveDayDB';
  const DB_VERSION = 1;
  const FALLBACK_KEY = 'groveday_local_storage_v1';

  /**
   * StorageAdapter:
   * Local-first IndexedDB storage with automatic localStorage fallback.
   * Also exposes `registerCloudSyncAdapter` so a zero-cost private cloud provider
   * (e.g. Supabase or private GitHub Gist) can be plugged in cleanly later without
   * rewriting UI or domain logic.
   */
  class LocalStorageAdapter {
    constructor() {
      this.db = null;
      this.useFallback = false;
      this.cloudSyncAdapter = null;
    }

    registerCloudSyncAdapter(adapter) {
      this.cloudSyncAdapter = adapter;
    }

    async init() {
      if (typeof indexedDB === 'undefined') {
        this.useFallback = true;
        return this._ensureDefaults();
      }

      try {
        this.db = await new Promise((resolve, reject) => {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('habits')) {
              db.createObjectStore('habits', { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains('entries')) {
              const store = db.createObjectStore('entries', { keyPath: 'id' });
              store.createIndex('by_date', 'date', { unique: false });
            }
            if (!db.objectStoreNames.contains('meta')) {
              db.createObjectStore('meta', { keyPath: 'key' });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
        });
      } catch (err) {
        console.warn('[GroveDay] IndexedDB unavailable, falling back to localStorage:', err);
        this.useFallback = true;
      }

      await this._ensureDefaults();
      return { engine: this.useFallback ? 'localStorage' : 'IndexedDB' };
    }

    _readFallback() {
      try {
        const raw = localStorage.getItem(FALLBACK_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return { habits: {}, entries: {}, meta: {} };
    }

    _writeFallback(data) {
      try {
        localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
      } catch (e) {
        console.error('[GroveDay] Failed to write localStorage:', e);
      }
    }

    _idbTx(storeName, mode, fn) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          result = fn(store);
        } catch (err) {
          reject(err);
          return;
        }
        if (result && typeof result.onsuccess !== 'undefined') {
          result.onsuccess = () => resolve(result.result);
          result.onerror = () => reject(result.error);
        } else {
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => reject(tx.error);
        }
      });
    }

    async _ensureDefaults() {
      const habits = await this.getAllHabits();
      if (!habits.length) {
        for (const h of Grove.Models.DEFAULT_HABITS) {
          await this.saveHabit(Object.assign({}, h));
        }
      }
      const settings = await this.getSettings();
      if (!settings || !settings.appName) {
        await this.saveSettings(Object.assign({}, Grove.Models.DEFAULT_SETTINGS));
      }
    }

    async getAllHabits() {
      if (this.useFallback) {
        const data = this._readFallback();
        return Object.values(data.habits).sort((a, b) => (a.order || 0) - (b.order || 0));
      }
      const list = await this._idbTx('habits', 'readonly', (s) => s.getAll());
      return list.sort((a, b) => (a.order || 0) - (b.order || 0));
    }

    async saveHabit(habit) {
      habit.updatedAt = new Date().toISOString();
      if (!habit.createdAt) habit.createdAt = habit.updatedAt;
      if (this.useFallback) {
        const data = this._readFallback();
        data.habits[habit.id] = habit;
        this._writeFallback(data);
        return habit;
      }
      await this._idbTx('habits', 'readwrite', (s) => s.put(habit));
      return habit;
    }

    async getAllEntries() {
      if (this.useFallback) {
        const data = this._readFallback();
        return Object.values(data.entries);
      }
      return await this._idbTx('entries', 'readonly', (s) => s.getAll());
    }

    async saveEntry(entry) {
      entry.updatedAt = new Date().toISOString();
      if (!entry.createdAt) entry.createdAt = entry.updatedAt;
      await this.clearDeletion(entry.id);
      if (this.useFallback) {
        const data = this._readFallback();
        data.entries[entry.id] = entry;
        this._writeFallback(data);
        return entry;
      }
      await this._idbTx('entries', 'readwrite', (s) => s.put(entry));
      return entry;
    }

    async deleteEntry(entryId) {
      await this.recordDeletion(entryId);
      if (this.useFallback) {
        const data = this._readFallback();
        delete data.entries[entryId];
        this._writeFallback(data);
        return;
      }
      await this._idbTx('entries', 'readwrite', (s) => s.delete(entryId));
    }

    async getDeletedEntries() {
      if (this.useFallback) {
        const data = this._readFallback();
        return Object.assign({}, data.meta.deletedEntries || {});
      }
      const rec = await this._idbTx('meta', 'readonly', (s) => s.get('deletedEntries'));
      return Object.assign({}, (rec && rec.value) || {});
    }

    async saveDeletedEntries(map) {
      const clean = Object.assign({}, map || {});
      if (this.useFallback) {
        const data = this._readFallback();
        data.meta.deletedEntries = clean;
        this._writeFallback(data);
        return clean;
      }
      await this._idbTx('meta', 'readwrite', (s) => s.put({ key: 'deletedEntries', value: clean }));
      return clean;
    }

    async recordDeletion(entryId, isoTime) {
      const map = await this.getDeletedEntries();
      map[entryId] = isoTime || new Date().toISOString();
      await this.saveDeletedEntries(map);
    }

    async clearDeletion(entryId) {
      const map = await this.getDeletedEntries();
      if (map[entryId]) {
        delete map[entryId];
        await this.saveDeletedEntries(map);
      }
    }

    async getSettings() {
      if (this.useFallback) {
        const data = this._readFallback();
        return Object.assign({}, Grove.Models.DEFAULT_SETTINGS, data.meta.settings || {});
      }
      const rec = await this._idbTx('meta', 'readonly', (s) => s.get('settings'));
      return Object.assign({}, Grove.Models.DEFAULT_SETTINGS, (rec && rec.value) || {});
    }

    async saveSettings(settings) {
      const merged = Object.assign({}, Grove.Models.DEFAULT_SETTINGS, settings, {
        updatedAt: new Date().toISOString()
      });
      if (this.useFallback) {
        const data = this._readFallback();
        data.meta.settings = merged;
        this._writeFallback(data);
        return merged;
      }
      await this._idbTx('meta', 'readwrite', (s) => s.put({ key: 'settings', value: merged }));
      return merged;
    }

    async exportPayload() {
      const [habits, entries, settings, deletedEntries] = await Promise.all([
        this.getAllHabits(),
        this.getAllEntries(),
        this.getSettings(),
        this.getDeletedEntries()
      ]);
      return {
        app: 'GroveDay',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        settings,
        habits,
        entries,
        deletedEntries
      };
    }

    /**
     * Conflict-free two-way merge between local state and remote synced payload.
     * Uses per-record `updatedAt` timestamps and deletion tombstones so neither
     * device silently overwrites the other's newer check-ins or resurrects deletions.
     */
    async mergeRemotePayload(remote) {
      const local = await this.exportPayload();
      const safeRemote = remote || { habits: [], entries: [], deletedEntries: {}, settings: {} };

      // 1. Merge habits by updatedAt
      const habitMap = new Map();
      (local.habits || []).forEach((h) => habitMap.set(h.id, h));
      (safeRemote.habits || []).forEach((rh) => {
        if (!rh || !rh.id || !rh.name) return;
        const lh = habitMap.get(rh.id);
        if (!lh || (rh.updatedAt || '') > (lh.updatedAt || '')) {
          habitMap.set(rh.id, rh);
        }
      });

      // 2. Merge deletion tombstones (keep latest deletion time per entryId)
      const mergedDeleted = Object.assign({}, local.deletedEntries || {});
      Object.entries(safeRemote.deletedEntries || {}).forEach(([id, ts]) => {
        if (!mergedDeleted[id] || ts > mergedDeleted[id]) {
          mergedDeleted[id] = ts;
        }
      });

      // 3. Merge entries by updatedAt, respecting newer tombstones
      const entryMap = new Map();
      (local.entries || []).forEach((e) => entryMap.set(e.id, e));
      (safeRemote.entries || []).forEach((re) => {
        if (!re || !re.id || !re.date || !re.habitId) return;
        const le = entryMap.get(re.id);
        if (!le || (re.updatedAt || '') > (le.updatedAt || '')) {
          entryMap.set(re.id, re);
        }
      });

      const finalEntries = [];
      for (const [id, entry] of entryMap.entries()) {
        const delTs = mergedDeleted[id];
        if (delTs && delTs > (entry.updatedAt || '')) {
          // Entry was deleted more recently than last edit -> keep deleted
          continue;
        }
        // Entry is newer than any older tombstone -> clear obsolete tombstone
        if (delTs) delete mergedDeleted[id];
        finalEntries.push(entry);
      }

      // 4. Merge settings (preserve local preferences if remote lacks updatedAt)
      const mergedSettings = Object.assign(
        {},
        Grove.Models.DEFAULT_SETTINGS,
        local.settings || {},
        (safeRemote.settings && (safeRemote.settings.updatedAt || '') > ((local.settings && local.settings.updatedAt) || ''))
          ? safeRemote.settings
          : {}
      );

      // Persist merged result cleanly to local storage
      await this.clearAllData(false);
      for (const h of habitMap.values()) {
        await this._putHabitRaw(h);
      }
      for (const e of finalEntries) {
        await this._putEntryRaw(e);
      }
      await this.saveDeletedEntries(mergedDeleted);
      await this.saveSettings(mergedSettings);
      await this._ensureDefaults();

      return await this.exportPayload();
    }

    async _putHabitRaw(habit) {
      if (this.useFallback) {
        const data = this._readFallback();
        data.habits[habit.id] = habit;
        this._writeFallback(data);
        return;
      }
      await this._idbTx('habits', 'readwrite', (s) => s.put(habit));
    }

    async _putEntryRaw(entry) {
      if (this.useFallback) {
        const data = this._readFallback();
        data.entries[entry.id] = entry;
        this._writeFallback(data);
        return;
      }
      await this._idbTx('entries', 'readwrite', (s) => s.put(entry));
    }

    async importPayload(payload, mode) {
      if (!payload || !Array.isArray(payload.habits) || !Array.isArray(payload.entries)) {
        throw new Error('备份文件格式不正确，未找到习惯或森林记录数据。');
      }
      if (mode === 'replace') {
        await this.clearAllData(false);
      }
      for (const h of payload.habits) {
        if (h && h.id && h.name) {
          await this.saveHabit(h);
        }
      }
      for (const e of payload.entries) {
        if (e && e.id && e.date && e.habitId) {
          await this.saveEntry(e);
        }
      }
      if (payload.settings) {
        await this.saveSettings(payload.settings);
      }
      await this._ensureDefaults();
    }

    async clearEntriesOnly() {
      if (this.useFallback) {
        const data = this._readFallback();
        data.entries = {};
        this._writeFallback(data);
        return;
      }
      await this._idbTx('entries', 'readwrite', (s) => s.clear());
    }

    async clearAllData(reseedDefaults = true) {
      if (this.useFallback) {
        this._writeFallback({ habits: {}, entries: {}, meta: {} });
      } else {
        await Promise.all([
          this._idbTx('habits', 'readwrite', (s) => s.clear()),
          this._idbTx('entries', 'readwrite', (s) => s.clear()),
          this._idbTx('meta', 'readwrite', (s) => s.clear())
        ]);
      }
      if (reseedDefaults) {
        await this._ensureDefaults();
      }
    }
  }

  Grove.Storage = new LocalStorageAdapter();
})();
