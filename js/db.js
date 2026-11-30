(function (global) {
  'use strict';

  const Sacer = (global.Sacer = global.Sacer || {});

  const DB_NAME = 'SacerDB';
  const DB_VERSION = 1;
  const STORES = ['people', 'reminders', 'meta'];
  const FALLBACK_STORAGE_KEY = 'sacerDB_fallback';
  const LEGACY_STORAGE_KEY = 'sacerData';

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
        id: 'demo-anmol',
        name: 'Anmol Sharma',
        relation: 'Best Friend',
        category: 'Friend',
        birthday: offsetLocalISO(3, 2001),
        anniversary: '',
        photo: null,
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
          { id: 'demo-num-1', label: 'FIFA Wins', value: '14', note: 'Close rematch next weekend', isCounter: true },
          { id: 'demo-num-2', label: 'Hoodie Size', value: 'M', note: 'Prefers relaxed fit', isCounter: false }
        ],
        gallery: [],
        notes: 'Prefers honest feedback over sugarcoating. Always orders extra ginger in tea.',
        createdAt: now - 3000,
        updatedAt: now
      }),
      normalizePerson({
        id: 'demo-mom',
        name: 'Mom',
        relation: 'Mother',
        category: 'Family',
        birthday: offsetLocalISO(24, 1972),
        anniversary: offsetLocalISO(48, 1998),
        photo: null,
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
          { id: 'demo-num-3', label: 'Reading Glasses', value: '+1.75', note: 'Round tortoise frame', isCounter: false }
        ],
        gallery: [],
        notes: 'Loves fresh mogra flowers and mild cardamom tea.',
        createdAt: now - 2000,
        updatedAt: now - 1000
      }),
      normalizePerson({
        id: 'demo-priya',
        name: 'Priya',
        relation: 'Sister',
        category: 'Family',
        birthday: offsetLocalISO(11, 2004),
        anniversary: '',
        photo: null,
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
          { id: 'demo-num-4', label: 'Coffees She Owes Me', value: '3', note: 'Lost trivia bets', isCounter: true }
        ],
        gallery: [],
        notes: 'Favorite color is soft lavender; wants an instant film album next.',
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
    exportAll,
    importAll,
    seedDemoData,
    clearAll
  };
})(typeof window !== 'undefined' ? window : globalThis);
