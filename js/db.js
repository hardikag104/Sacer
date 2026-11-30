(function (global) {
  'use strict';

  const Sacer = (global.Sacer = global.Sacer || {});

  const DB_NAME = 'SacerDB';
  const DB_VERSION = 1;
  const STORES = ['people', 'reminders', 'meta'];
  const FALLBACK_STORAGE_KEY = 'sacerDB_fallback';
  const LEGACY_STORAGE_KEY = 'sacerData';
  const DEFAULT_GROUPS = ['Friend', 'Family', 'Partner', 'Work', 'Other'];

  let idbInstance = null;
  let useFallback = false;
  let initPromise = null;
  let memFallback = { people: {}, reminders: {}, meta: {} };

  function makeId() {
    if (Sacer.utils && typeof Sacer.utils.uid === 'function') {
      return Sacer.utils.uid();
    }
    return Date.now().toString(36) + (Math.random().toString(36) + '00000').slice(2, 7);
  }

  function offsetLocalISO(offsetDays, overrideYear) {
    const now = new Date();
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
    const month = dt.getMonth() + 1;
    let day = dt.getDate();
    let year = overrideYear || dt.getFullYear();
    if (overrideYear && month === 2 && day === 29) {
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      if (!leap) day = 28;
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function cleanStr(val, fallback = '') {
    return typeof val === 'string' ? val : (val === null || val === undefined ? fallback : String(val));
  }

  function normalizeTagList(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (typeof item === 'string') {
        const text = item.trim();
        if (text) out.push({ id: makeId(), text });
      } else if (item && typeof item === 'object') {
        const text = cleanStr(item.text).trim();
        if (text) {
          out.push({ id: item.id ? String(item.id) : makeId(), text });
        }
      }
    }
    return out;
  }

  function normalizeMemories(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const m = arr[i];
      if (typeof m === 'string') {
        const text = m.trim();
        if (text) out.push({ id: makeId(), text, date: '', mood: '', photo: null });
      } else if (m && typeof m === 'object') {
        out.push({
          id: m.id ? String(m.id) : makeId(),
          text: cleanStr(m.text),
          date: typeof m.date === 'string' ? m.date : '',
          mood: typeof m.mood === 'string' ? m.mood : '',
          photo: typeof m.photo === 'string' && m.photo ? m.photo : null
        });
      }
    }
    return out;
  }

  function normalizeReactions(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const r = arr[i];
      if (!r || typeof r !== 'object') continue;
      out.push({
        id: r.id ? String(r.id) : makeId(),
        situation: cleanStr(r.situation),
        reaction: cleanStr(r.reaction),
        mood: typeof r.mood === 'string' ? r.mood : '',
        date: typeof r.date === 'string' ? r.date : ''
      });
    }
    return out;
  }

  function normalizeMessages(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const m = arr[i];
      if (typeof m === 'string') {
        const text = m.trim();
        if (text) out.push({ id: makeId(), text, context: '', date: '' });
      } else if (m && typeof m === 'object') {
        out.push({
          id: m.id ? String(m.id) : makeId(),
          text: cleanStr(m.text),
          context: typeof m.context === 'string' ? m.context : '',
          date: typeof m.date === 'string' ? m.date : ''
        });
      }
    }
    return out;
  }

  function normalizeNumbers(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const n = arr[i];
      if (!n || typeof n !== 'object') continue;
      const val = (typeof n.value === 'number' && Number.isFinite(n.value))
        ? n.value
        : cleanStr(n.value);
      out.push({
        id: n.id ? String(n.id) : makeId(),
        label: cleanStr(n.label),
        value: val,
        note: typeof n.note === 'string' ? n.note : '',
        isCounter: Boolean(n.isCounter)
      });
    }
    return out;
  }

  function normalizeGallery(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const g = arr[i];
      if (typeof g === 'string') {
        if (g) out.push({ id: makeId(), dataUrl: g, caption: '', date: '' });
      } else if (g && typeof g === 'object') {
        const dataUrl = typeof g.dataUrl === 'string' ? g.dataUrl
          : (typeof g.src === 'string' ? g.src : (typeof g.url === 'string' ? g.url : ''));
        if (!dataUrl) continue;
        out.push({
          id: g.id ? String(g.id) : makeId(),
          dataUrl,
          caption: typeof g.caption === 'string' ? g.caption : '',
          date: typeof g.date === 'string' ? g.date : ''
        });
      }
    }
    return out;
  }

  function normalizePerson(p) {
    const raw = p && typeof p === 'object' ? p : {};
    const now = Date.now();
    const rawName = cleanStr(raw.name).trim();
    const rawCat = typeof raw.category === 'string' ? raw.category.trim() : '';

    return {
      id: raw.id ? String(raw.id) : makeId(),
      name: rawName || 'Unnamed',
      relation: typeof raw.relation === 'string' ? raw.relation.trim() : '',
      category: rawCat || 'Friend',
      birthday: typeof raw.birthday === 'string' ? raw.birthday.trim() : '',
      anniversary: typeof raw.anniversary === 'string' ? raw.anniversary.trim() : '',
      phone: typeof raw.phone === 'string' ? raw.phone.trim() : '',
      photo: typeof raw.photo === 'string' && raw.photo ? raw.photo : null,
      bio: typeof raw.bio === 'string' ? raw.bio : '',
      memories: normalizeMemories(raw.memories),
      likes: normalizeTagList(raw.likes),
      dislikes: normalizeTagList(raw.dislikes),
      reactions: normalizeReactions(raw.reactions),
      messages: normalizeMessages(raw.messages),
      numbers: normalizeNumbers(raw.numbers),
      gallery: normalizeGallery(raw.gallery),
      notes: typeof raw.notes === 'string' ? raw.notes : '',
      createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now
    };
  }

  function normalizeReminder(r) {
    const raw = r && typeof r === 'object' ? r : {};
    const rawTitle = cleanStr(raw.title).trim();
    const rawRepeat = typeof raw.repeat === 'string' ? raw.repeat.trim() : '';

    return {
      id: raw.id ? String(raw.id) : makeId(),
      personId: raw.personId ? String(raw.personId) : null,
      title: rawTitle || 'Reminder',
      date: typeof raw.date === 'string' ? raw.date.trim() : '',
      time: typeof raw.time === 'string' ? raw.time.trim() : '',
      repeat: rawRepeat || 'none',
      note: typeof raw.note === 'string' ? raw.note : '',
      done: Boolean(raw.done),
      completedDates: Array.isArray(raw.completedDates)
        ? raw.completedDates.filter(function (d) { return typeof d === 'string' && d.length > 0; })
        : [],
      lastNotifiedDate: typeof raw.lastNotifiedDate === 'string' ? raw.lastNotifiedDate : '',
      createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now()
    };
  }

  function readLocalFallback() {
    try {
      if (typeof localStorage === 'undefined') return memFallback;
      const raw = localStorage.getItem(FALLBACK_STORAGE_KEY);
      if (!raw) return memFallback;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memFallback = {
          people: parsed.people && typeof parsed.people === 'object' ? parsed.people : {},
          reminders: parsed.reminders && typeof parsed.reminders === 'object' ? parsed.reminders : {},
          meta: parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {}
        };
      }
    } catch (_err) {
      // Keep in-memory copy when localStorage is unavailable or corrupt.
    }
    return memFallback;
  }

  function writeLocalFallback(state) {
    memFallback = state;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(state));
      }
    } catch (_err) {
      // Never throw if storage quota or privacy restrictions block writes.
    }
  }

  function keyFieldForStore(storeName) {
    return storeName === 'meta' ? 'key' : 'id';
  }

  function openIndexedDB() {
    return new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined' || !indexedDB) {
        resolve(null);
        return;
      }

      let req;
      try {
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (_err) {
        resolve(null);
        return;
      }

      req.onupgradeneeded = function (ev) {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains('people')) {
          db.createObjectStore('people', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('reminders')) {
          db.createObjectStore('reminders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };

      req.onsuccess = function (ev) {
        const db = ev.target.result;
        db.onversionchange = function () {
          db.close();
          if (idbInstance === db) idbInstance = null;
        };
        resolve(db);
      };

      req.onerror = function () {
        resolve(null);
      };

      req.onblocked = function () {
        resolve(null);
      };
    });
  }

  async function runIDB(storeName, mode, executor) {
    if (useFallback) return null;
    if (!idbInstance) {
      idbInstance = await openIndexedDB();
      if (!idbInstance) {
        useFallback = true;
        readLocalFallback();
        return null;
      }
    }

    function executeOnce(db) {
      return new Promise(function (resolve, reject) {
        let tx;
        try {
          tx = db.transaction(storeName, mode);
        } catch (err) {
          reject(err);
          return;
        }

        const store = tx.objectStore(storeName);
        let resultValue;
        let hasResult = false;

        tx.oncomplete = function () {
          resolve(hasResult ? resultValue : undefined);
        };
        tx.onerror = function () {
          reject(tx.error || new Error('IndexedDB transaction failed'));
        };
        tx.onabort = function () {
          reject(tx.error || new Error('IndexedDB transaction aborted'));
        };

        try {
          executor(store, function setResult(val) {
            resultValue = val;
            hasResult = true;
          });
        } catch (err) {
          reject(err);
        }
      });
    }

    try {
      return await executeOnce(idbInstance);
    } catch (err) {
      // Reopen once if Safari/mobile closed an idle IndexedDB connection.
      if (err && (err.name === 'InvalidStateError' || err.name === 'TransactionInactiveError')) {
        try { idbInstance.close(); } catch (_e) { /* ignore */ }
        idbInstance = await openIndexedDB();
        if (idbInstance) {
          return await executeOnce(idbInstance);
        }
      }
      throw err;
    }
  }

  const backend = {
    async getAll(storeName) {
      if (!useFallback) {
        try {
          const res = await runIDB(storeName, 'readonly', function (store, setResult) {
            const req = store.getAll();
            req.onsuccess = function () { setResult(req.result || []); };
          });
          if (!useFallback && Array.isArray(res)) return res;
        } catch (_err) {
          useFallback = true;
        }
      }
      const state = readLocalFallback();
      return Object.values(state[storeName] || {});
    },

    async get(storeName, key) {
      if (!useFallback) {
        try {
          const res = await runIDB(storeName, 'readonly', function (store, setResult) {
            const req = store.get(key);
            req.onsuccess = function () { setResult(req.result || null); };
          });
          if (!useFallback) return res || null;
        } catch (_err) {
          useFallback = true;
        }
      }
      const state = readLocalFallback();
      return (state[storeName] && state[storeName][key]) || null;
    },

    async put(storeName, record) {
      if (!useFallback) {
        try {
          await runIDB(storeName, 'readwrite', function (store) {
            store.put(record);
          });
          if (!useFallback) return;
        } catch (_err) {
          useFallback = true;
        }
      }
      const state = readLocalFallback();
      const kField = keyFieldForStore(storeName);
      state[storeName][record[kField]] = record;
      writeLocalFallback(state);
    },

    async putMany(storeName, records) {
      if (!records || records.length === 0) return;
      if (!useFallback) {
        try {
          await runIDB(storeName, 'readwrite', function (store) {
            for (let i = 0; i < records.length; i++) {
              store.put(records[i]);
            }
          });
          if (!useFallback) return;
        } catch (_err) {
          useFallback = true;
        }
      }
      const state = readLocalFallback();
      const kField = keyFieldForStore(storeName);
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        state[storeName][rec[kField]] = rec;
      }
      writeLocalFallback(state);
    },

    async delete(storeName, key) {
      if (!useFallback) {
        try {
          await runIDB(storeName, 'readwrite', function (store) {
            store.delete(key);
          });
          if (!useFallback) return;
        } catch (_err) {
          useFallback = true;
        }
      }
      const state = readLocalFallback();
      if (state[storeName]) {
        delete state[storeName][key];
        writeLocalFallback(state);
      }
    },

    async clear(storeName) {
      if (!useFallback) {
        try {
          await runIDB(storeName, 'readwrite', function (store) {
            store.clear();
          });
          if (!useFallback) return;
        } catch (_err) {
          useFallback = true;
        }
      }
      const state = readLocalFallback();
      state[storeName] = {};
      writeLocalFallback(state);
    }
  };

  async function migrateLegacyIfNeeded() {
    const alreadyMigrated = await getMetaRaw('migratedLegacy', false);
    if (alreadyMigrated) return;

    let legacyRaw = null;
    try {
      if (typeof localStorage !== 'undefined') {
        legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      }
    } catch (_err) {
      legacyRaw = null;
    }

    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw);
        if (parsed && Array.isArray(parsed.people) && parsed.people.length > 0) {
          const migratedPeople = parsed.people
            .filter(function (p) { return p && typeof p === 'object'; })
            .map(normalizePerson);
          await backend.putMany('people', migratedPeople);
        }
      } catch (_err) {
        // Ignore malformed legacy payload and still mark migration done so boot stays clean.
      }
    }

    await setMetaRaw('migratedLegacy', true);
  }

  async function getMetaRaw(key, defaultVal = null) {
    const rec = await backend.get('meta', String(key));
    if (rec && Object.prototype.hasOwnProperty.call(rec, 'value') && rec.value !== undefined) {
      return rec.value;
    }
    return defaultVal;
  }

  async function setMetaRaw(key, value) {
    await backend.put('meta', { key: String(key), value });
  }

  async function init() {
    if (initPromise) return initPromise;
    initPromise = (async function () {
      idbInstance = await openIndexedDB();
      if (!idbInstance) {
        useFallback = true;
        readLocalFallback();
      }
      await migrateLegacyIfNeeded();
    })();
    return initPromise;
  }

  async function ensureInit() {
    if (!initPromise) {
      await init();
    } else {
      await initPromise;
    }
  }

  async function getAllPeople() {
    await ensureInit();
    const list = await backend.getAll('people');
    const normalized = list.map(normalizePerson);
    normalized.sort(function (a, b) {
      return (b.updatedAt - a.updatedAt) || a.name.localeCompare(b.name);
    });
    return normalized;
  }

  async function getPerson(id) {
    await ensureInit();
    if (!id) return null;
    const rec = await backend.get('people', String(id));
    return rec ? normalizePerson(rec) : null;
  }

  async function savePerson(person) {
    await ensureInit();
    const now = Date.now();
    const input = person && typeof person === 'object' ? person : {};
    let createdAt = input.createdAt;
    if (!createdAt && input.id) {
      const existing = await backend.get('people', String(input.id));
      if (existing && existing.createdAt) createdAt = existing.createdAt;
    }
    const normalized = normalizePerson(Object.assign({}, input, {
      createdAt: createdAt || now,
      updatedAt: now
    }));
    normalized.updatedAt = now;
    await backend.put('people', normalized);
    return normalized;
  }

  async function deletePerson(id) {
    await ensureInit();
    if (!id) return;
    const pid = String(id);
    await backend.delete('people', pid);
    const reminders = await backend.getAll('reminders');
    for (let i = 0; i < reminders.length; i++) {
      const rem = reminders[i];
      if (rem && rem.personId === pid) {
        await backend.delete('reminders', rem.id);
      }
    }
  }

  async function getAllReminders() {
    await ensureInit();
    const list = await backend.getAll('reminders');
    const normalized = list.map(normalizeReminder);
    normalized.sort(function (a, b) {
      const d = (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99');
      if (d !== 0) return d;
      const t = (a.time || '99:99').localeCompare(b.time || '99:99');
      if (t !== 0) return t;
      return b.createdAt - a.createdAt;
    });
    return normalized;
  }

  async function saveReminder(rem) {
    await ensureInit();
    const now = Date.now();
    const input = rem && typeof rem === 'object' ? rem : {};
    let createdAt = input.createdAt;
    if (!createdAt && input.id) {
      const existing = await backend.get('reminders', String(input.id));
      if (existing && existing.createdAt) createdAt = existing.createdAt;
    }
    const normalized = normalizeReminder(Object.assign({}, input, {
      createdAt: createdAt || now
    }));
    await backend.put('reminders', normalized);
    return normalized;
  }

  async function deleteReminder(id) {
    await ensureInit();
    if (!id) return;
    await backend.delete('reminders', String(id));
  }

  async function getMeta(key, defaultVal = null) {
    await ensureInit();
    return getMetaRaw(key, defaultVal);
  }

  async function setMeta(key, value) {
    await ensureInit();
    return setMetaRaw(key, value);
  }

  function normalizeGroupList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const name = typeof list[i] === 'string' ? list[i].trim() : '';
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(name);
    }
    return out;
  }

  async function getGroups() {
    await ensureInit();
    const raw = await getMetaRaw('circleGroups', null);
    const cleaned = normalizeGroupList(raw);
    return cleaned.length > 0 ? cleaned : DEFAULT_GROUPS.slice();
  }

  async function saveGroups(list) {
    await ensureInit();
    const cleaned = normalizeGroupList(list);
    const finalList = cleaned.length > 0 ? cleaned : DEFAULT_GROUPS.slice();
    await setMetaRaw('circleGroups', finalList);
    return finalList;
  }

  async function exportAll() {
    await ensureInit();
    const [people, reminders] = await Promise.all([getAllPeople(), getAllReminders()]);
    return {
      app: 'Sacer',
      version: 1,
      exportedAt: new Date().toISOString(),
      people,
      reminders
    };
  }

  async function importAll(jsonObj, mode = 'replace') {
    await ensureInit();
    if (!jsonObj || typeof jsonObj !== 'object' || !Array.isArray(jsonObj.people)) {
      throw new Error('Invalid backup file: expected a Sacer JSON backup with a people array.');
    }

    const importMode = mode === 'merge' ? 'merge' : 'replace';
    const people = jsonObj.people
      .filter(function (p) { return p && typeof p === 'object'; })
      .map(normalizePerson);
    const reminders = Array.isArray(jsonObj.reminders)
      ? jsonObj.reminders.filter(function (r) { return r && typeof r === 'object'; }).map(normalizeReminder)
      : [];

    if (importMode === 'replace') {
      await backend.clear('people');
      await backend.clear('reminders');
    }

    await backend.putMany('people', people);
    await backend.putMany('reminders', reminders);

    return {
      peopleCount: people.length,
      remindersCount: reminders.length
    };
  }

  async function seedDemoData() {
    await ensureInit();
    const now = Date.now();
    const today = offsetLocalISO(0);

    const demoPeople = [
      normalizePerson({
        id: 'demo-meera',
        name: 'Meera',
        relation: 'Partner',
        category: 'Partner',
        birthday: offsetLocalISO(42, 2000),
        anniversary: offsetLocalISO(5, 2022),
        photo: 'data:image/jpeg;base64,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',
        bio: 'Warm, fiercely thoughtful, and turns ordinary Sunday mornings into something worth remembering.',
        memories: [
          {
            id: 'demo-mem-meera-1',
            text: 'Walked along Marine Drive after an unexpected downpour sharing one umbrella and roasted corn.',
            date: offsetLocalISO(-22),
            mood: 'Warm',
            photo: null
          },
          {
            id: 'demo-mem-meera-2',
            text: 'Left a tiny handwritten note tucked inside my laptop sleeve before my early flight.',
            date: offsetLocalISO(-64),
            mood: 'Milestone',
            photo: null
          }
        ],
        likes: [
          { id: 'demo-like-meera-1', text: 'Lavender & Cream' },
          { id: 'demo-like-meera-2', text: 'Pour-Over Coffee' },
          { id: 'demo-like-meera-3', text: 'Jazz Vinyls' }
        ],
        dislikes: [
          { id: 'demo-dislike-meera-1', text: 'Harsh overhead lights' },
          { id: 'demo-dislike-meera-2', text: 'Rushed goodbyes' }
        ],
        reactions: [
          {
            id: 'demo-react-meera-1',
            situation: 'Got caught in traffic and missed the dinner reservation',
            reaction: 'Smiled, spotted a quiet corner bakery instead, and made it the best evening of the month.',
            mood: 'Warm',
            date: offsetLocalISO(-15)
          }
        ],
        messages: [
          {
            id: 'demo-msg-meera-1',
            text: 'Save some energy for tonight — I picked up the pastries you like.',
            context: 'Afternoon check-in text',
            date: offsetLocalISO(-3)
          }
        ],
        numbers: [
          { id: 'demo-num-meera-1', label: 'Money to Give', value: '₹1,200', note: 'Split concert cab & snacks', isCounter: false },
          { id: 'demo-num-meera-2', label: 'Hoodie Size', value: 'S / Oversized M', note: 'Regular fit', isCounter: false },
          { id: 'demo-num-meera-3', label: 'Ring Size', value: '6', note: 'Left ring finger', isCounter: false },
          { id: 'demo-num-meera-4', label: 'Coffee Dates', value: '12', note: 'Favorite corner table', isCounter: true }
        ],
        gallery: [],
        notes: 'Prefers Lavender & Cream tones for gifts and stationery. Loves slow bookstore afternoons.',
        createdAt: now - 5000,
        updatedAt: now
      }),
      normalizePerson({
        id: 'demo-anmol',
        name: 'Anmol Sharma',
        relation: 'Best Friend',
        category: 'Friend',
        birthday: offsetLocalISO(3, 2001),
        anniversary: '',
        photo: 'data:image/jpeg;base64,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',
        bio: 'Calm under pressure, always shows up when it counts, and never forgets the small things.',
        memories: [
          {
            id: 'demo-mem-1',
            text: 'Drove out at midnight during heavy rain just to grab hot masala chai and talk through life.',
            date: offsetLocalISO(-28),
            mood: 'Warm',
            photo: null
          },
          {
            id: 'demo-mem-2',
            text: 'Found that hidden rooftop dosa stall and promised we would keep it our spot.',
            date: offsetLocalISO(-95),
            mood: 'Funny',
            photo: null
          }
        ],
        likes: [
          { id: 'demo-like-1', text: 'Masala Chai' },
          { id: 'demo-like-2', text: 'Late Night Drives' },
          { id: 'demo-like-3', text: 'Cricket' }
        ],
        dislikes: [
          { id: 'demo-dislike-1', text: 'Being rushed' },
          { id: 'demo-dislike-2', text: 'Fake small talk' }
        ],
        reactions: [
          {
            id: 'demo-react-1',
            situation: 'Trip plans got cancelled an hour before departure',
            reaction: 'Did not complain once — opened a map, picked a closer hill town, and saved the whole weekend.',
            mood: 'Calm',
            date: offsetLocalISO(-40)
          }
        ],
        messages: [
          {
            id: 'demo-msg-1',
            text: 'You do not have to solve the entire year tonight. Just take care of tomorrow morning.',
            context: 'Voice note after a rough work week',
            date: offsetLocalISO(-14)
          }
        ],
        numbers: [
          { id: 'demo-num-anmol-1', label: 'Owes Me', value: '₹850', note: 'Turf booking & cold drinks', isCounter: false },
          { id: 'demo-num-anmol-2', label: 'Specs Eye No.', value: '-1.25 / -1.50', note: 'L / R cylindrical', isCounter: false },
          { id: 'demo-num-1', label: 'FIFA Wins', value: '14', note: 'Close rematch next weekend', isCounter: true }
        ],
        gallery: [],
        notes: 'Prefers honest feedback over sugarcoating. Always orders extra ginger in tea.',
        createdAt: now - 4000,
        updatedAt: now - 500
      }),
      normalizePerson({
        id: 'demo-mom',
        name: 'Mom',
        relation: 'Mother',
        category: 'Family',
        birthday: offsetLocalISO(24, 1972),
        anniversary: offsetLocalISO(48, 1998),
        photo: 'data:image/jpeg;base64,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',
        bio: 'Remembers every detail about everyone she loves and keeps the whole house grounded.',
        memories: [
          {
            id: 'demo-mem-3',
            text: 'Spent Sunday afternoon repotting jasmine plants on the balcony while telling stories from college.',
            date: offsetLocalISO(-18),
            mood: 'Warm',
            photo: null
          }
        ],
        likes: [
          { id: 'demo-like-4', text: 'Adrak Chai' },
          { id: 'demo-like-5', text: 'Gardening' },
          { id: 'demo-like-6', text: 'Old Classics' }
        ],
        dislikes: [
          { id: 'demo-dislike-3', text: 'Skipping meals' },
          { id: 'demo-dislike-4', text: 'Cluttered counters' }
        ],
        reactions: [
          {
            id: 'demo-react-2',
            situation: 'Called her stressed before a big presentation',
            reaction: 'Listened quietly for ten minutes first, then reminded me to drink water and breathe.',
            mood: 'Supportive',
            date: offsetLocalISO(-21)
          }
        ],
        messages: [
          {
            id: 'demo-msg-2',
            text: 'Text me the second you reach home, no matter how late.',
            context: 'After every single visit',
            date: offsetLocalISO(-7)
          }
        ],
        numbers: [
          { id: 'demo-num-3', label: 'Reading Glasses', value: '+1.75', note: 'Round tortoise frame', isCounter: false },
          { id: 'demo-num-mom-2', label: 'Kurti Size', value: 'L', note: 'Cotton breathable fit', isCounter: false },
          { id: 'demo-num-mom-3', label: 'Calls This Month', value: '18', note: 'Evening check-ins', isCounter: true }
        ],
        gallery: [],
        notes: 'Loves fresh mogra flowers and mild cardamom tea.',
        createdAt: now - 3000,
        updatedAt: now - 1000
      }),
      normalizePerson({
        id: 'demo-priya',
        name: 'Priya',
        relation: 'Sister',
        category: 'Family',
        birthday: offsetLocalISO(11, 2004),
        anniversary: '',
        photo: 'data:image/jpeg;base64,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',
        bio: 'Sharp wit, endless book recommendations, and permanently borrows oversized hoodies.',
        memories: [
          {
            id: 'demo-mem-4',
            text: 'Stayed up baking a slightly lopsided chocolate cake for my birthday.',
            date: offsetLocalISO(-60),
            mood: 'Milestone',
            photo: null
          }
        ],
        likes: [
          { id: 'demo-like-7', text: 'Iced Matcha' },
          { id: 'demo-like-8', text: 'Sketchbooks' },
          { id: 'demo-like-9', text: 'Mystery Novels' }
        ],
        dislikes: [
          { id: 'demo-dislike-5', text: 'Book spoilers' },
          { id: 'demo-dislike-6', text: 'Early alarms' }
        ],
        reactions: [
          {
            id: 'demo-react-3',
            situation: 'Surprised her with concert tickets she thought were sold out',
            reaction: 'Froze for two seconds in disbelief and then hugged everyone in the room.',
            mood: 'Happy',
            date: offsetLocalISO(-33)
          }
        ],
        messages: [
          {
            id: 'demo-msg-3',
            text: 'If you are ordering food, you are legally required to get garlic bread too.',
            context: 'Friday evening text',
            date: offsetLocalISO(-5)
          }
        ],
        numbers: [
          { id: 'demo-num-priya-1', label: 'Money to Give', value: '₹400', note: 'Shared mom gift', isCounter: false },
          { id: 'demo-num-priya-2', label: 'Hoodie Size', value: 'L', note: 'Oversized fleece', isCounter: false },
          { id: 'demo-num-4', label: 'Borrowed Hoodies', value: '4', note: 'Unreturned this winter', isCounter: true }
        ],
        gallery: [],
        notes: 'Wants an instant film album next; always down for late-night garlic bread.',
        createdAt: now - 2000,
        updatedAt: now - 1500
      }),
      normalizePerson({
        id: 'demo-rohan',
        name: 'Rohan',
        relation: 'Product Lead',
        category: 'Work',
        birthday: offsetLocalISO(65, 1995),
        anniversary: '',
        photo: 'data:image/jpeg;base64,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',
        bio: 'Crisp communicator, shields the team from scope creep, and runs the tightest Friday demos.',
        memories: [
          {
            id: 'demo-mem-rohan-1',
            text: 'Stayed late with a whiteboard and black coffee to untangle the release blocker before launch day.',
            date: offsetLocalISO(-19),
            mood: 'Milestone',
            photo: null
          }
        ],
        likes: [
          { id: 'demo-like-rohan-1', text: 'Black Americano' },
          { id: 'demo-like-rohan-2', text: 'Clean Specs' },
          { id: 'demo-like-rohan-3', text: 'Cycling' }
        ],
        dislikes: [
          { id: 'demo-dislike-rohan-1', text: 'Meetings without agendas' },
          { id: 'demo-dislike-rohan-2', text: 'Last-minute scope creep' }
        ],
        reactions: [
          {
            id: 'demo-react-rohan-1',
            situation: 'Demo environment crashed five minutes before stakeholder review',
            reaction: 'Switched smoothly to the backup recording and kept the entire room calm.',
            mood: 'Calm',
            date: offsetLocalISO(-12)
          }
        ],
        messages: [
          {
            id: 'demo-msg-rohan-1',
            text: 'Ship the clean version today; we can polish the edge cases in next sprint.',
            context: 'Slack thread before v2 release',
            date: offsetLocalISO(-4)
          }
        ],
        numbers: [
          { id: 'demo-num-rohan-1', label: 'Owes Me', value: '₹620', note: 'Team lunch UPI split', isCounter: false },
          { id: 'demo-num-rohan-2', label: 'Desk Ext.', value: '#204', note: '4th floor bay', isCounter: false },
          { id: 'demo-num-rohan-3', label: 'Sprints Shipped', value: '9', note: 'Zero rollbacks', isCounter: true }
        ],
        gallery: [],
        notes: 'Prefers bulleted async updates over long calls. Coffee order: iced americano, no sugar.',
        createdAt: now - 1000,
        updatedAt: now - 2000
      })
    ];

    const demoReminders = [
      normalizeReminder({
        id: 'demo-rem-1',
        personId: 'demo-anmol',
        title: 'Pick up birthday gift for Anmol',
        date: offsetLocalISO(1),
        time: '18:00',
        repeat: 'none',
        note: 'Grab that matte ceramic mug and a handwritten card.',
        done: false,
        completedDates: [],
        lastNotifiedDate: '',
        createdAt: now - 500
      }),
      normalizeReminder({
        id: 'demo-rem-2',
        personId: 'demo-mom',
        title: 'Evening check-in call with Mom',
        date: today,
        time: '19:30',
        repeat: 'weekly',
        note: 'Ask how the balcony jasmine plants are doing.',
        done: false,
        completedDates: [],
        lastNotifiedDate: '',
        createdAt: now - 400
      }),
      normalizeReminder({
        id: 'demo-rem-3',
        personId: 'demo-meera',
        title: 'Book anniversary dinner for Meera',
        date: offsetLocalISO(2),
        time: '20:00',
        repeat: 'none',
        note: 'Corner table with warm lighting and Lavender & Cream bouquet.',
        done: false,
        completedDates: [],
        lastNotifiedDate: '',
        createdAt: now - 300
      })
    ];

    await backend.putMany('people', demoPeople);
    await backend.putMany('reminders', demoReminders);

    return {
      peopleCount: demoPeople.length,
      remindersCount: demoReminders.length
    };
  }

  async function clearAll() {
    await ensureInit();
    await backend.clear('people');
    await backend.clear('reminders');
  }

  Sacer.db = {
    init,
    normalizePerson,
    normalizeReminder,
    getAllPeople,
    getPerson,
    savePerson,
    deletePerson,
    getAllReminders,
    saveReminder,
    deleteReminder,
    getMeta,
    setMeta,
    getGroups,
    saveGroups,
    exportAll,
    importAll,
    seedDemoData,
    clearAll
  };
})(typeof window !== 'undefined' ? window : globalThis);
