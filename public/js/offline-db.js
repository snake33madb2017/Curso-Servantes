/**
 * CCSE Studio — Capa IndexedDB para estudio 100% offline y sincronización automática
 */
(function (global) {
  'use strict';

  const DB_NAME = 'ccse-studio-offline-v1';
  const DB_VERSION = 1;

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('questions')) {
          db.createObjectStore('questions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('local_progress')) {
          db.createObjectStore('local_progress', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          db.createObjectStore('sync_queue', { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function withStore(storeName, mode, callback) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const res = callback(store, tx);
      tx.oncomplete = () => resolve(res && res.result !== undefined ? res.result : res);
      tx.onerror = () => reject(tx.error);
    });
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const OfflineDB = {
    async setKV(key, value) {
      return withStore('kv', 'readwrite', (store) => store.put({ key, value, updatedAt: Date.now() }));
    },

    async getKV(key) {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readonly');
        const req = tx.objectStore('kv').get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => reject(req.error);
      });
    },

    async saveQuestions(questions) {
      return withStore('questions', 'readwrite', (store) => {
        store.clear();
        for (const q of questions) {
          store.put(q);
        }
      });
    },

    async getAllQuestions() {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('questions', 'readonly');
        const req = tx.objectStore('questions').getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },

    async recordLocalProgress(profileId, questionId, isCorrect) {
      const key = `${profileId}_${questionId}`;
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('local_progress', 'readwrite');
        const store = tx.objectStore('local_progress');
        const getReq = store.get(key);
        getReq.onsuccess = () => {
          const prev = getReq.result || {
            key,
            profileId,
            questionId,
            attempts: 0,
            correctCount: 0,
            isFailed: false
          };
          prev.attempts += 1;
          if (isCorrect) {
            prev.correctCount += 1;
            prev.isFailed = false;
          } else {
            prev.isFailed = true;
          }
          prev.updatedAt = Date.now();
          store.put(prev);
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },

    async getProfileLocalProgress(profileId) {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('local_progress', 'readonly');
        const req = tx.objectStore('local_progress').getAll();
        req.onsuccess = () => {
          const map = new Map();
          for (const item of req.result || []) {
            if (item.profileId === profileId) map.set(item.questionId, item);
          }
          resolve(map);
        };
        req.onerror = () => reject(req.error);
      });
    },

    async enqueueSync(item) {
      return withStore('sync_queue', 'readwrite', (store) => {
        store.add({ ...item, queuedAt: new Date().toISOString() });
      });
    },

    async getPendingSyncItems() {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('sync_queue', 'readonly');
        const req = tx.objectStore('sync_queue').getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },

    async clearSyncItems(ids) {
      return withStore('sync_queue', 'readwrite', (store) => {
        for (const id of ids) store.delete(id);
      });
    },

    async buildOfflineSession(mode, profileId, tarea = null, count = 10) {
      const all = await this.getAllQuestions();
      if (all.length === 0) return [];
      const progress = await this.getProfileLocalProgress(profileId);

      if (mode === 'simulacro') {
        const weights = { 1: 10, 2: 3, 3: 2, 4: 3, 5: 7 };
        const byTarea = { 1: [], 2: [], 3: [], 4: [], 5: [] };
        all.forEach((q) => byTarea[q.tarea]?.push(q));
        const selected = [];
        const used = new Set();
        for (let t = 1; t <= 5; t++) {
          shuffle(byTarea[t]).slice(0, weights[t]).forEach((q) => {
            selected.push(q);
            used.add(q.id);
          });
        }
        if (selected.length < 25) {
          const rest = shuffle(all.filter((q) => !used.has(q.id)));
          selected.push(...rest.slice(0, 25 - selected.length));
        }
        return shuffle(selected).slice(0, 25);
      }

      if (mode === 'tarea' && tarea) {
        return shuffle(all.filter((q) => q.tarea === Number(tarea))).slice(0, count);
      }

      if (mode === 'review') {
        const failed = all.filter((q) => progress.get(q.id)?.isFailed);
        return shuffle(failed).slice(0, count).map((q) => ({ ...q, isReviewItem: true }));
      }

      // Modo quick offline
      const failed = all.filter((q) => progress.get(q.id)?.isFailed);
      const unseen = all.filter((q) => !progress.has(q.id));
      const seen = all.filter((q) => progress.has(q.id) && !progress.get(q.id)?.isFailed);
      const chosen = [
        ...shuffle(failed).slice(0, Math.ceil(count * 0.4)).map((q) => ({ ...q, isReviewItem: true })),
        ...shuffle(unseen).slice(0, Math.ceil(count * 0.45))
      ];
      const used = new Set(chosen.map((q) => q.id));
      if (chosen.length < count) {
        const filler = shuffle([...failed, ...unseen, ...seen].filter((q) => !used.has(q.id)));
        chosen.push(...filler.slice(0, count - chosen.length));
      }
      return shuffle(chosen).slice(0, count);
    }
  };

  global.OfflineDB = OfflineDB;
})(window);
