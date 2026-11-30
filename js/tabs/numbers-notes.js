(function () {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.tabs = Sacer.tabs || {};

  const saveQueues = new Map();

  function esc(str) {
    if (Sacer.utils && typeof Sacer.utils.esc === 'function') {
      return Sacer.utils.esc(str);
    }
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid() {
    if (Sacer.utils && typeof Sacer.utils.uid === 'function') {
      return Sacer.utils.uid();
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function toast(msg, duration) {
    if (Sacer.utils && typeof Sacer.utils.toast === 'function') {
      Sacer.utils.toast(msg, duration);
    }
  }

  function debounce(fn, ms) {
    if (Sacer.utils && typeof Sacer.utils.debounce === 'function') {
      return Sacer.utils.debounce(fn, ms);
    }
    let timer = null;
    function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        fn.apply(this, args);
      }, ms);
    }
    debounced.cancel = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };
    return debounced;
  }

  function getIcon(name, fallback = '') {
    const icons = Sacer.icons;
    if (icons && typeof icons[name] === 'function') return icons[name]();
    if (icons && typeof icons[name] === 'string') return icons[name];
    if (typeof Sacer.icon === 'function') return Sacer.icon(name);
    return fallback;
  }

  function ensureStyles() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById('sacer-nn-tab-styles')) return;

    const style = document.createElement('style');
    style.id = 'sacer-nn-tab-styles';
    style.textContent = `
      .nn-tab-wrap {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .nn-add-btn {
        width: 100%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 13px 16px;
        border-radius: var(--radius-sm, 12px);
        border: 1px dashed var(--border-strong, rgba(196, 165, 255, 0.28));
        background: var(--glass-soft, rgba(255, 255, 255, 0.045));
        color: var(--accent-bright, #b794ff);
        font: inherit;
        font-size: 0.9rem;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.18s ease, border-color 0.18s ease, transform 0.15s var(--spring, ease);
      }
      .nn-add-btn:hover {
        background: rgba(157, 107, 255, 0.11);
        border-color: var(--accent, #9d6bff);
      }
      .nn-add-btn:active {
        transform: scale(0.98);
      }
      .nn-add-btn svg {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
      }
      .nn-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .nn-counter-card {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 10px;
        padding: 14px 16px;
      }
      .nn-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .nn-card-title {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      .nn-counter-label {
        font-size: 0.88rem;
        font-weight: 600;
        color: var(--text-sec, #c4b5fd);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .nn-actions {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .nn-value-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .nn-counter-card .counter-val {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.02em;
        word-break: break-word;
      }
      .nn-value-row > .counter-val {
        text-align: left;
      }
      .nn-note {
        font-size: 0.8rem;
        line-height: 1.45;
        color: var(--muted, #8474a8);
        word-break: break-word;
      }
      .nn-toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 11px 13px;
        border-radius: var(--radius-sm, 12px);
        border: 1px solid var(--border, rgba(196, 165, 255, 0.14));
        background: var(--glass-soft, rgba(255, 255, 255, 0.045));
        cursor: pointer;
      }
      .nn-toggle-row input[type="checkbox"] {
        width: 18px;
        height: 18px;
        accent-color: var(--accent, #9d6bff);
        cursor: pointer;
        flex-shrink: 0;
      }
      .nn-notes-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .nn-notes-count {
        font-size: 0.78rem;
        color: var(--muted, #8474a8);
        font-variant-numeric: tabular-nums;
      }
      .save-status.error {
        color: var(--danger, #fb7185);
        border-color: rgba(251, 113, 133, 0.32);
        background: rgba(251, 113, 133, 0.12);
      }
      .nn-notes-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .nn-notes-hint {
        font-size: 0.76rem;
        color: var(--muted, #8474a8);
      }
      .nn-presets {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 12px;
      }
      .nn-preset-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 11px;
        border-radius: 999px;
        border: 1px solid var(--border, rgba(196, 165, 255, 0.14));
        background: var(--glass-soft, rgba(255, 255, 255, 0.045));
        color: var(--text-sec, #c4b5fd);
        font: inherit;
        font-size: 0.78rem;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.12s ease;
      }
      .nn-preset-chip:hover {
        border-color: var(--accent, #9d6bff);
        color: var(--text, #f5f3ff);
      }
      .nn-preset-chip.active {
        background: var(--accent-soft, rgba(157, 107, 255, 0.16));
        border-color: var(--accent, #9d6bff);
        color: var(--accent-bright, #b794ff);
      }
      .nn-preset-chip:active {
        transform: scale(0.96);
      }
      .nn-note-read-card {
        padding: 16px;
      }
      .nn-note-read-text {
        font-size: 0.94rem;
        line-height: 1.65;
        color: var(--text, #f5f3ff);
        white-space: pre-wrap;
        word-break: break-word;
      }
      .nn-notes-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
      }
    `;
    document.head.appendChild(style);
  }

  /** Serialize DB writes per person ID and merge only the owned field so concurrent tab edits are preserved. */
  function enqueueFieldSave(person, fieldName) {
    const key = person && person.id ? person.id : person;
    const prev = saveQueues.get(key) || Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(async () => {
        if (!Sacer.db || typeof Sacer.db.savePerson !== 'function') {
          throw new Error('Database is unavailable');
        }
        let target = person;
        if (person && person.id && typeof Sacer.db.getPerson === 'function') {
          const latest = await Sacer.db.getPerson(person.id);
          if (latest) {
            latest[fieldName] = person[fieldName];
            target = latest;
          }
        }
        const saved = await Sacer.db.savePerson(target);
        if (saved && typeof saved === 'object') {
          person.updatedAt = saved.updatedAt;
        }
        return saved;
      });
    saveQueues.set(key, next);
    return next;
  }

  async function refreshTabOrProfile(renderFn, person, container, ctx) {
    if (ctx && typeof ctx.reload === 'function') {
      await ctx.reload();
      return;
    }
    renderFn(person, container, ctx);
  }

  /* ─────────────────────────────────────────
     COUNTER PARSING & STEPPING
     ───────────────────────────────────────── */

  function parseCounterValue(raw) {
    const str = String(raw ?? '').trim();
    const match = str.match(/^([^0-9+-]*?)([+-]?\d+(?:\.\d+)?)([^0-9]*)$/);
    if (!match) return null;

    const numStr = match[2];
    const num = Number(numStr);
    if (!Number.isFinite(num)) return null;

    const dotIdx = numStr.indexOf('.');
    const decimals = dotIdx >= 0 ? numStr.length - dotIdx - 1 : 0;

    return {
      prefix: match[1],
      num,
      decimals,
      suffix: match[3]
    };
  }

  function stepCounterValue(raw, delta) {
    const parsed = parseCounterValue(raw);
    if (!parsed) return null;

    const factor = Math.pow(10, parsed.decimals);
    const nextNum = Math.round((parsed.num + delta) * factor) / factor;
    const formatted = parsed.decimals > 0
      ? nextNum.toFixed(parsed.decimals)
      : String(nextNum);

    return `${parsed.prefix}${formatted}${parsed.suffix}`;
  }

  function isSteppableCounter(item) {
    return Boolean(item && item.isCounter && parseCounterValue(item.value) !== null);
  }

  /* ─────────────────────────────────────────
     TAB: NUMBERS & COUNTERS
     ───────────────────────────────────────── */

  function renderNumberCard(item) {
    const steppable = isSteppableCounter(item);
    const valStr = String(item.value ?? '');

    return `
      <div class="glass-card counter-card nn-counter-card" data-number-id="${esc(item.id)}">
        <div class="nn-card-head">
          <div class="nn-card-title">
            <span class="counter-label nn-counter-label">${esc(item.label)}</span>
            ${steppable ? '<span class="entry-badge">Counter</span>' : ''}
          </div>
          <div class="nn-actions">
            <button type="button" class="icon-btn" data-action="copy" aria-label="Copy ${esc(item.label)}" title="Copy value">
              ${getIcon('copy', 'Copy')}
            </button>
            <button type="button" class="icon-btn" data-action="edit" aria-label="Edit ${esc(item.label)}" title="Edit">
              ${getIcon('edit', 'Edit')}
            </button>
            <button type="button" class="icon-btn danger" data-action="delete" aria-label="Delete ${esc(item.label)}" title="Delete">
              ${getIcon('trash', 'Del')}
            </button>
          </div>
        </div>
        <div class="nn-value-row">
          ${steppable ? `
            <div class="counter-controls">
              <button type="button" class="counter-btn" data-action="dec" aria-label="Decrease ${esc(item.label)}" title="Decrease">
                ${getIcon('minus', '−')}
              </button>
              <span class="counter-val" data-counter-val>${esc(valStr)}</span>
              <button type="button" class="counter-btn" data-action="inc" aria-label="Increase ${esc(item.label)}" title="Increase">
                ${getIcon('plus', '+')}
              </button>
            </div>
          ` : `
            <div class="counter-val" data-counter-val>${esc(valStr)}</div>
          `}
        </div>
        ${item.note ? `<div class="nn-note">${esc(item.note)}</div>` : ''}
      </div>
    `;
  }

  const NUMBER_PRESETS = [
    { id: 'money-to-give', title: 'Money to Give', label: 'Money to Give', value: '₹0', note: 'Amount to pay back', isCounter: false },
    { id: 'owes-me', title: 'Owes Me', label: 'Owes Me', value: '₹0', note: 'Amount they owe me', isCounter: false },
    { id: 'hoodie-size', title: 'Hoodie Size', label: 'Hoodie Size', value: 'L', note: 'Preferred fit', isCounter: false },
    { id: 'specs-eye-no', title: 'Specs Eye No.', label: 'Specs Eye No.', value: '-1.5', note: 'L / R power', isCounter: false },
    { id: 'live-counter', title: 'Live Counter', label: 'Hangouts', value: '0', note: 'Tap − / + to track', isCounter: true }
  ];

  function openNumberSheet(person, container, ctx, existingItem = null) {
    if (!Sacer.ui || typeof Sacer.ui.openSheet !== 'function') return;

    const isEdit = Boolean(existingItem);
    const initialLabel = existingItem ? existingItem.label : '';
    const initialCounter = existingItem ? Boolean(existingItem.isCounter) : false;
    const initialValue = existingItem ? String(existingItem.value ?? '') : '';
    const initialNote = existingItem ? (existingItem.note || '') : '';

    const presetsHtml = !isEdit ? `
      <div class="form-field">
        <span class="form-label">Quick Presets</span>
        <div class="nn-presets" id="numPresets">
          ${NUMBER_PRESETS.map((p) => `
            <button type="button" class="nn-preset-chip" data-preset-id="${esc(p.id)}">${esc(p.title)}</button>
          `).join('')}
        </div>
      </div>
    ` : '';

    const html = `
      <form id="numberEntryForm" novalidate>
        ${presetsHtml}
        <div class="form-field">
          <label class="form-label" for="numLabelInput">Label</label>
          <input
            id="numLabelInput"
            class="form-control"
            type="text"
            maxlength="80"
            placeholder="e.g. Chess wins, Owed ₹, Door code"
            value="${esc(initialLabel)}"
            required
          />
        </div>

        <div class="form-field">
          <label class="nn-toggle-row" for="numIsCounterInput">
            <span style="display:flex;flex-direction:column;gap:2px;">
              <span style="font-weight:600;font-size:0.9rem;color:var(--text, #f5f3ff);">Live +/- counter?</span>
              <span style="font-size:0.78rem;color:var(--muted, #8474a8);">Great for game scores, streaks, or hangouts</span>
            </span>
            <input
              id="numIsCounterInput"
              type="checkbox"
              ${initialCounter ? 'checked' : ''}
            />
          </label>
        </div>

        <div class="form-field">
          <label class="form-label" for="numValueInput">Value</label>
          <input
            id="numValueInput"
            class="form-control"
            type="text"
            maxlength="80"
            placeholder="${initialCounter ? 'e.g. 0, 7, ₹500' : 'e.g. 7, ₹500, 42-38'}"
            value="${esc(initialValue)}"
            required
          />
        </div>

        <div class="form-field">
          <label class="form-label" for="numNoteInput">Note (optional)</label>
          <input
            id="numNoteInput"
            class="form-control"
            type="text"
            maxlength="160"
            placeholder="e.g. He leads by 2, Gate keypad"
            value="${esc(initialNote)}"
          />
        </div>

        <div class="row-2" style="margin-top:16px;">
          <button type="button" class="btn btn-ghost" id="numCancelBtn">Cancel</button>
          <button type="submit" class="btn btn-primary" id="numSaveBtn">${isEdit ? 'Save Changes' : 'Add Number'}</button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: isEdit ? 'Edit Number' : 'Add Number / Score',
      onReady(sheetBody) {
        const form = sheetBody.querySelector('#numberEntryForm');
        const labelInput = sheetBody.querySelector('#numLabelInput');
        const counterInput = sheetBody.querySelector('#numIsCounterInput');
        const valueInput = sheetBody.querySelector('#numValueInput');
        const noteInput = sheetBody.querySelector('#numNoteInput');
        const cancelBtn = sheetBody.querySelector('#numCancelBtn');
        const presetsWrap = sheetBody.querySelector('#numPresets');

        const syncCounterPlaceholder = () => {
          if (counterInput.checked) {
            if (!valueInput.value.trim()) {
              valueInput.value = '0';
            }
            valueInput.placeholder = 'e.g. 0, 7, ₹500';
          } else {
            valueInput.placeholder = 'e.g. 7, ₹500, 42-38';
          }
        };

        counterInput?.addEventListener('change', syncCounterPlaceholder);

        presetsWrap?.addEventListener('click', (e) => {
          const chip = e.target.closest('[data-preset-id]');
          if (!chip) return;
          const preset = NUMBER_PRESETS.find((p) => p.id === chip.dataset.presetId);
          if (!preset) return;

          presetsWrap.querySelectorAll('.nn-preset-chip').forEach((el) => {
            el.classList.toggle('active', el === chip);
          });

          labelInput.value = preset.label;
          valueInput.value = preset.value;
          noteInput.value = preset.note;
          counterInput.checked = Boolean(preset.isCounter);
          syncCounterPlaceholder();
          valueInput.focus();
          valueInput.select?.();
        });

        cancelBtn?.addEventListener('click', () => Sacer.ui.closeSheet());

        form?.addEventListener('submit', async (e) => {
          e.preventDefault();

          const label = labelInput.value.trim();
          if (!label) {
            toast('Enter a label first');
            labelInput.focus();
            return;
          }

          const isCounter = Boolean(counterInput.checked);
          let value = valueInput.value.trim();

          if (isCounter && !value) {
            value = '0';
          }
          if (!value) {
            toast('Enter a value');
            valueInput.focus();
            return;
          }
          if (isCounter && parseCounterValue(value) === null) {
            toast('Live counters need a number (e.g. 0, 7, ₹500)');
            valueInput.focus();
            return;
          }

          const note = noteInput.value.trim();
          if (!Array.isArray(person.numbers)) {
            person.numbers = [];
          }

          if (isEdit && existingItem) {
            existingItem.label = label;
            existingItem.value = value;
            existingItem.isCounter = isCounter;
            existingItem.note = note;
            existingItem.updatedAt = Date.now();
          } else {
            person.numbers.unshift({
              id: uid(),
              label,
              value,
              isCounter,
              note,
              updatedAt: Date.now()
            });
          }

          try {
            await enqueueFieldSave(person, 'numbers');
            Sacer.ui.closeSheet();
            toast(isEdit ? 'Updated ✓' : 'Saved ✓');
            await refreshTabOrProfile(Sacer.tabs.numbers.render, person, container, ctx);
          } catch (err) {
            console.error('Failed to save number entry:', err);
            toast('Could not save entry');
          }
        });
      }
    });
  }

  function renderNumbers(person, container, ctx) {
    if (!person || !container) return;
    ensureStyles();

    if (!Array.isArray(person.numbers)) {
      person.numbers = [];
    }
    person.numbers.forEach((item) => {
      if (item && !item.id) item.id = uid();
    });

    const wrap = document.createElement('div');
    wrap.className = 'nn-tab-wrap numbers-tab-wrap';

    const listHtml = person.numbers.length === 0
      ? `
        <div class="empty-state">
          <div class="empty-icon">${getIcon('hash', '#')}</div>
          <p class="empty-title">No numbers stored yet</p>
          <p class="empty-sub">Track game scores, shared amounts, streaks, or important codes.</p>
        </div>
      `
      : `<div class="nn-list">${person.numbers.map(renderNumberCard).join('')}</div>`;

    wrap.innerHTML = `
      <button type="button" class="nn-add-btn" data-action="add-number">
        ${getIcon('plus', '+')}
        <span>Add Number / Score</span>
      </button>
      ${listHtml}
    `;

    container.innerHTML = '';
    container.appendChild(wrap);

    wrap.addEventListener('click', async (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;

      const action = actionBtn.dataset.action;

      if (action === 'add-number') {
        openNumberSheet(person, container, ctx, null);
        return;
      }

      const card = actionBtn.closest('[data-number-id]');
      if (!card) return;

      const id = card.dataset.numberId;
      const item = person.numbers.find((n) => n && n.id === id);
      if (!item) return;

      if (action === 'inc' || action === 'dec') {
        const delta = action === 'inc' ? 1 : -1;
        const nextValue = stepCounterValue(item.value, delta);
        if (nextValue === null) return;

        item.value = nextValue;
        item.updatedAt = Date.now();

        const valEl = card.querySelector('[data-counter-val]');
        if (valEl) {
          valEl.textContent = nextValue;
          if (typeof valEl.animate === 'function') {
            valEl.animate(
              [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
              { duration: 160, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
            );
          }
        }

        enqueueFieldSave(person, 'numbers').catch((err) => {
          console.error('Failed to persist counter update:', err);
          toast('Could not save counter');
        });
        return;
      }

      if (action === 'copy') {
        const valText = String(item.value ?? '');
        let copied = false;
        if (Sacer.utils && typeof Sacer.utils.copyText === 'function') {
          copied = await Sacer.utils.copyText(valText);
        } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          try {
            await navigator.clipboard.writeText(valText);
            copied = true;
            toast('Copied to clipboard');
          } catch (_) {
            copied = false;
          }
        }

        if (copied) {
          clearTimeout(actionBtn._copyTimer);
          actionBtn.innerHTML = getIcon('check', '✓');
          actionBtn.classList?.add?.('copied');
          actionBtn._copyTimer = setTimeout(() => {
            if (actionBtn.isConnected) {
              actionBtn.innerHTML = getIcon('copy', 'Copy');
              actionBtn.classList?.remove?.('copied');
            }
          }, 1200);
        }
        return;
      }

      if (action === 'edit') {
        openNumberSheet(person, container, ctx, item);
        return;
      }

      if (action === 'delete') {
        const confirmed = Sacer.ui && typeof Sacer.ui.confirmDialog === 'function'
          ? await Sacer.ui.confirmDialog({
              title: 'Delete number?',
              message: `Remove "${item.label}"?`,
              confirmText: 'Delete',
              danger: true
            })
          : false;

        if (!confirmed) return;

        person.numbers = person.numbers.filter((n) => n && n.id !== id);
        try {
          await enqueueFieldSave(person, 'numbers');
          toast('Removed');
          await refreshTabOrProfile(Sacer.tabs.numbers.render, person, container, ctx);
        } catch (err) {
          console.error('Failed to delete number:', err);
          toast('Could not delete entry');
        }
      }
    });
  }

  /* ─────────────────────────────────────────
     TAB: FREE NOTES (READ-FIRST UX)
     ───────────────────────────────────────── */

  function renderNotes(person, container) {
    if (!person || !container) return;
    ensureStyles();

    const wrap = document.createElement('div');
    wrap.className = 'nn-tab-wrap notes-tab-wrap';
    container.innerHTML = '';
    container.appendChild(wrap);

    let isEditing = false;

    const renderState = () => {
      const savedNotes = typeof person.notes === 'string' ? person.notes : '';
      const hasNotes = savedNotes.trim().length > 0;

      if (!isEditing) {
        if (hasNotes) {
          wrap.innerHTML = `
            <div class="nn-notes-topbar">
              <span class="nn-notes-count">${savedNotes.length === 1 ? '1 char' : `${savedNotes.length} chars`}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-action="edit-notes">
                ${getIcon('edit', 'Edit')}
                <span>Edit Note</span>
              </button>
            </div>
            <div class="glass-card nn-note-read-card">
              <div class="nn-note-read-text">${esc(savedNotes)}</div>
            </div>
          `;
        } else {
          wrap.innerHTML = `
            <div class="empty-state">
              <div class="empty-icon">${getIcon('note', '📝')}</div>
              <p class="empty-title">No notes yet</p>
              <p class="empty-sub">Jot down thoughts, small details to remember, promises, or gift ideas.</p>
              <button type="button" class="btn btn-primary btn-sm" data-action="edit-notes" style="margin-top:12px;">
                ${getIcon('plus', '+')}
                <span>+ Add Note</span>
              </button>
            </div>
          `;
        }

        wrap.querySelector('[data-action="edit-notes"]')?.addEventListener('click', () => {
          isEditing = true;
          renderState();
        });
        return;
      }

      wrap.innerHTML = `
        <div class="nn-notes-topbar">
          <span class="nn-notes-count" data-notes-count></span>
          <span class="nn-notes-hint">Editing note</span>
        </div>
        <textarea
          class="notes-editor"
          data-notes-editor
          rows="10"
          placeholder="Write anything here — thoughts, small details to remember, promises, feelings…"
          aria-label="Notes for ${esc(person.name || 'person')}"
        ></textarea>
        <div class="nn-notes-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="cancel-notes">
            <span>Cancel</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" data-action="save-notes">
            ${getIcon('check', '✓')}
            <span>Save</span>
          </button>
        </div>
      `;

      const textarea = wrap.querySelector('[data-notes-editor]');
      const countEl = wrap.querySelector('[data-notes-count]');
      const cancelBtn = wrap.querySelector('[data-action="cancel-notes"]');
      const saveBtn = wrap.querySelector('[data-action="save-notes"]');

      textarea.value = savedNotes;

      const updateCount = () => {
        const len = textarea.value.length;
        countEl.textContent = len === 1 ? '1 char' : `${len} chars`;
      };
      updateCount();

      textarea.addEventListener('input', updateCount);

      cancelBtn.addEventListener('click', () => {
        isEditing = false;
        renderState();
      });

      saveBtn.addEventListener('click', async () => {
        const nextText = textarea.value;
        saveBtn.disabled = true;
        cancelBtn.disabled = true;
        person.notes = nextText;

        try {
          await enqueueFieldSave(person, 'notes');
          toast('Note saved ✓');
          isEditing = false;
          renderState();
        } catch (err) {
          console.error('Failed to save notes:', err);
          person.notes = savedNotes;
          saveBtn.disabled = false;
          cancelBtn.disabled = false;
          toast('Could not save note');
        }
      });

      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    };

    renderState();
  }

  Sacer.tabs.numbers = { render: renderNumbers };
  Sacer.tabs.notes = { render: renderNotes };
})();
