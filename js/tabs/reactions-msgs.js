(function () {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.tabs = Sacer.tabs || {};

  const MOODS = [
    { key: 'Calm', fg: '#38bdf8', bg: 'rgba(56, 189, 248, 0.13)', border: 'rgba(56, 189, 248, 0.30)' },
    { key: 'Happy', fg: '#34d399', bg: 'rgba(52, 211, 153, 0.13)', border: 'rgba(52, 211, 153, 0.30)' },
    { key: 'Hurt', fg: '#f472b6', bg: 'rgba(244, 114, 182, 0.13)', border: 'rgba(244, 114, 182, 0.30)' },
    { key: 'Angry', fg: '#fb7185', bg: 'rgba(251, 113, 133, 0.14)', border: 'rgba(251, 113, 133, 0.32)' },
    { key: 'Silent', fg: '#a5b4fc', bg: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.28)' },
    { key: 'Surprised', fg: '#fbbf24', bg: 'rgba(251, 191, 36, 0.13)', border: 'rgba(251, 191, 36, 0.30)' },
    { key: 'Defensive', fg: '#fb923c', bg: 'rgba(251, 146, 60, 0.13)', border: 'rgba(251, 146, 60, 0.30)' },
    { key: 'Supportive', fg: '#c4b5fd', bg: 'rgba(157, 107, 255, 0.16)', border: 'rgba(183, 148, 255, 0.34)' }
  ];

  const MOOD_MAP = Object.fromEntries(MOODS.map((m) => [m.key, m]));

  // Transient per-person filter state so filters don't leak across profiles.
  const filterState = {
    personId: null,
    rxMood: 'All',
    rxQuery: '',
    msgQuery: ''
  };

  function resetFiltersIfPersonChanged(personId) {
    if (filterState.personId !== personId) {
      filterState.personId = personId;
      filterState.rxMood = 'All';
      filterState.rxQuery = '';
      filterState.msgQuery = '';
    }
  }

  function esc(str) {
    return Sacer.utils && typeof Sacer.utils.esc === 'function'
      ? Sacer.utils.esc(str)
      : String(str == null ? '' : str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
  }

  function getIcon(name) {
    if (typeof Sacer.icon === 'function') return Sacer.icon(name);
    const entry = Sacer.icons && Sacer.icons[name];
    return typeof entry === 'function' ? entry() : (entry || '');
  }

  function fmtDate(iso) {
    if (!iso) return '';
    return Sacer.utils && typeof Sacer.utils.fmtDate === 'function'
      ? Sacer.utils.fmtDate(iso)
      : iso;
  }

  function todayISO() {
    return Sacer.utils && typeof Sacer.utils.todayISO === 'function'
      ? Sacer.utils.todayISO()
      : new Date().toISOString().slice(0, 10);
  }

  function ensureStyles() {
    if (document.getElementById('sacer-rx-msg-styles')) return;
    const style = document.createElement('style');
    style.id = 'sacer-rx-msg-styles';
    style.textContent = `
      .rx-tab-wrap, .msg-tab-wrap {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .rx-add-btn {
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
      .rx-add-btn:hover {
        background: var(--accent-soft, rgba(157, 107, 255, 0.14));
        border-color: var(--accent, #9d6bff);
      }
      .rx-add-btn:active {
        transform: scale(0.98);
      }
      .rx-add-btn svg {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
      }
      .rx-filter-toolbar {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .rx-list, .msg-list {
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .rx-card {
        padding: 15px 16px 12px;
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .rx-section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 5px;
      }
      .rx-part-label {
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.09em;
        text-transform: uppercase;
        color: var(--muted, #8474a8);
      }
      .rx-part-label--reaction {
        color: var(--accent-bright, #b794ff);
        margin-bottom: 5px;
      }
      .rx-situation-text {
        font-size: 0.92rem;
        font-weight: 600;
        line-height: 1.48;
        color: var(--text, #f5f3ff);
        white-space: pre-wrap;
        word-break: break-word;
      }
      .rx-flow-connector {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .rx-divider {
        flex: 1;
        height: 1px;
        background: linear-gradient(90deg, var(--border-strong, rgba(196, 165, 255, 0.22)), var(--border, rgba(196, 165, 255, 0.06)));
      }
      .rx-flow-arrow {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        font-size: 0.7rem;
        font-weight: 700;
        color: var(--accent-bright, #b794ff);
        background: var(--accent-soft, rgba(157, 107, 255, 0.14));
        border: 1px solid var(--border, rgba(196, 165, 255, 0.18));
        flex-shrink: 0;
      }
      .rx-reaction-text {
        font-size: 0.9rem;
        line-height: 1.55;
        color: var(--text-sec, #c4b5fd);
        white-space: pre-wrap;
        word-break: break-word;
      }
      .rx-mood-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.02em;
        color: var(--mood-fg, var(--accent-bright, #b794ff));
        background: var(--mood-bg, rgba(157, 107, 255, 0.14));
        border: 1px solid var(--mood-border, rgba(196, 165, 255, 0.24));
        flex-shrink: 0;
      }
      .rx-mood-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
        opacity: 0.9;
      }
      .rx-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-top: 2px;
      }
      .rx-date {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 0.74rem;
        color: var(--muted, #8474a8);
      }
      .rx-date svg {
        width: 13px;
        height: 13px;
        opacity: 0.8;
      }
      .rx-actions {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: auto;
      }
      .rx-actions .icon-btn.danger:hover {
        color: var(--danger, #fb7185);
        border-color: rgba(251, 113, 133, 0.32);
        background: rgba(251, 113, 133, 0.1);
      }
      .rx-actions .icon-btn.copied {
        color: var(--success, #34d399);
        border-color: rgba(52, 211, 153, 0.35);
        background: rgba(52, 211, 153, 0.12);
      }
      .rx-mood-picker {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
      }
      .rx-mood-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid var(--border, rgba(196, 165, 255, 0.14));
        background: var(--glass-soft, rgba(255, 255, 255, 0.045));
        color: var(--text-sec, #c4b5fd);
        font: inherit;
        font-size: 0.8rem;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .rx-mood-pill.active {
        color: var(--mood-fg, #fff);
        background: var(--mood-bg, rgba(157, 107, 255, 0.2));
        border-color: var(--mood-border, var(--accent, #9d6bff));
        font-weight: 600;
      }
      .rx-sheet-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 16px;
      }
      .msg-card {
        padding: 15px 16px 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .msg-quote-block {
        margin: 0;
        position: relative;
        padding: 6px 8px 6px 14px;
        border-left: 3px solid var(--accent, #9d6bff);
        border-radius: 2px;
        background: linear-gradient(90deg, var(--accent-soft, rgba(157, 107, 255, 0.12)), transparent 85%);
      }
      .msg-quote-text {
        margin: 0;
        font-size: 0.95rem;
        line-height: 1.58;
        font-style: italic;
        color: var(--text, #f5f3ff);
        white-space: pre-wrap;
        word-break: break-word;
      }
      .msg-context {
        font-size: 0.79rem;
        line-height: 1.4;
        color: var(--text-sec, #c4b5fd);
        opacity: 0.84;
        padding-left: 2px;
      }
      .rx-empty-hint {
        text-align: center;
        padding: 28px 18px;
      }
    `;
    document.head.appendChild(style);
  }

  /** Sort newest date first, preserving array order for same-day entries. */
  function sortNewestFirst(items) {
    return (items || [])
      .map((item, idx) => ({ item: item || {}, idx }))
      .sort((a, b) => {
        const dateCmp = String(b.item.date || '').localeCompare(String(a.item.date || ''));
        if (dateCmp !== 0) return dateCmp;
        const tsCmp = (Number(b.item.createdAt) || 0) - (Number(a.item.createdAt) || 0);
        if (tsCmp !== 0) return tsCmp;
        return a.idx - b.idx;
      });
  }

  function findEntryIndex(list, id, fallbackIdx) {
    if (!Array.isArray(list)) return -1;
    if (id) {
      const idx = list.findIndex((entry) => entry && entry.id === id);
      if (idx !== -1) return idx;
    }
    if (Number.isInteger(fallbackIdx) && fallbackIdx >= 0 && fallbackIdx < list.length) {
      return fallbackIdx;
    }
    return -1;
  }

  function resolveEntryFromClick(e, list) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return null;
    const card = btn.closest('[data-entry-idx]');
    if (!card) return null;

    const idx = findEntryIndex(list, card.dataset.entryId || '', Number(card.dataset.entryIdx));
    if (idx === -1) return null;

    return { btn, action: btn.dataset.action, entry: list[idx], idx };
  }

  /** Fetch the latest person record before mutating to avoid clobbering parallel tab edits. */
  async function persistPerson(person, mutator) {
    let target = person;
    if (Sacer.db && typeof Sacer.db.getPerson === 'function' && person.id) {
      const latest = await Sacer.db.getPerson(person.id);
      if (latest) target = latest;
    }
    mutator(target);
    if (Sacer.db && typeof Sacer.db.savePerson === 'function') {
      target = await Sacer.db.savePerson(target);
    }
    person.reactions = target.reactions;
    person.messages = target.messages;
    return target;
  }

  async function reloadProfile(ctx) {
    if (ctx && typeof ctx.reload === 'function') {
      await ctx.reload();
    }
  }

  function renderSearchBarHtml(prefix, placeholder, value) {
    return `
      <div class="search-wrap">
        <span class="search-icon">${getIcon('search')}</span>
        <input
          type="search"
          id="${prefix}SearchInput"
          class="search-input"
          placeholder="${esc(placeholder)}"
          value="${esc(value)}"
          autocomplete="off"
        />
        <button
          type="button"
          class="search-clear"
          id="${prefix}SearchClear"
          aria-label="Clear search"
          ${value ? '' : 'hidden'}
        >${getIcon('close')}</button>
      </div>
    `;
  }

  function wireSearchBar(container, prefix, onQueryChange) {
    const input = container.querySelector(`#${prefix}SearchInput`);
    const clearBtn = container.querySelector(`#${prefix}SearchClear`);
    if (!input || !clearBtn) return;

    input.addEventListener('input', () => {
      clearBtn.hidden = !input.value;
      onQueryChange(input.value);
    });

    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.hidden = true;
      onQueryChange('');
      input.focus();
    });
  }

  function moodStyleAttr(mood) {
    const meta = MOOD_MAP[mood];
    if (!meta) return '';
    return `style="--mood-fg:${meta.fg};--mood-bg:${meta.bg};--mood-border:${meta.border};"`;
  }

  function renderMoodBadge(mood) {
    if (!mood) return '';
    return `<span class="rx-mood-badge" ${moodStyleAttr(mood)}><span class="rx-mood-dot"></span>${esc(mood)}</span>`;
  }

  // ─────────────────────────────────────────────────────────────
  // TAB 1: REACTIONS
  // ─────────────────────────────────────────────────────────────

  function openReactionSheet(person, ctx, existing, fallbackIdx) {
    const isEdit = Boolean(existing);
    let selectedMood = existing && existing.mood ? existing.mood : '';

    const moodPillsHtml = MOODS.map((m) => {
      const active = selectedMood === m.key ? 'active' : '';
      return `
        <button
          type="button"
          class="rx-mood-pill ${active}"
          data-mood="${esc(m.key)}"
          style="--mood-fg:${m.fg};--mood-bg:${m.bg};--mood-border:${m.border};"
        >
          <span class="rx-mood-dot"></span>
          <span>${esc(m.key)}</span>
        </button>`;
    }).join('');

    const defaultDate = (existing && existing.date) ? existing.date : todayISO();

    const html = `
      <form id="rxForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="rxSituation">Situation *</label>
          <textarea
            id="rxSituation"
            class="form-control"
            rows="2"
            placeholder="What happened / the instant or situation?"
            required
          >${esc(existing ? existing.situation : '')}</textarea>
        </div>

        <div class="form-field">
          <label class="form-label" for="rxReaction">Their Reaction *</label>
          <textarea
            id="rxReaction"
            class="form-control"
            rows="3"
            placeholder="How did they react or respond?"
            required
          >${esc(existing ? existing.reaction : '')}</textarea>
        </div>

        <div class="form-field">
          <label class="form-label">Tone / Mood</label>
          <div class="rx-mood-picker" id="rxMoodPicker">
            ${moodPillsHtml}
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="rxDate">Date</label>
          <input
            type="date"
            id="rxDate"
            class="form-control"
            value="${esc(defaultDate)}"
          />
        </div>

        <div class="rx-sheet-actions">
          <button type="button" class="btn btn-ghost" id="rxCancelBtn">Cancel</button>
          <button type="submit" class="btn btn-primary" id="rxSaveBtn">
            ${isEdit ? 'Save Changes' : 'Save Reaction'}
          </button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: isEdit ? 'Edit Reaction' : 'Log a Reaction',
      onReady: (bodyEl) => {
        const root = bodyEl || document;
        const form = root.querySelector('#rxForm');
        const sitEl = root.querySelector('#rxSituation');
        const reactEl = root.querySelector('#rxReaction');
        const dateEl = root.querySelector('#rxDate');
        const picker = root.querySelector('#rxMoodPicker');
        const cancelBtn = root.querySelector('#rxCancelBtn');
        const saveBtn = root.querySelector('#rxSaveBtn');

        picker.addEventListener('click', (e) => {
          const btn = e.target.closest('.rx-mood-pill');
          if (!btn) return;
          const moodKey = btn.dataset.mood || '';
          selectedMood = selectedMood === moodKey ? '' : moodKey;
          picker.querySelectorAll('.rx-mood-pill').forEach((p) => {
            p.classList.toggle('active', p.dataset.mood === selectedMood);
          });
        });

        cancelBtn.addEventListener('click', () => Sacer.ui.closeSheet());

        let saving = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (saving) return;

          const situation = sitEl.value.trim();
          const reaction = reactEl.value.trim();
          if (!situation) {
            Sacer.utils.toast('Describe the situation first');
            sitEl.focus();
            return;
          }
          if (!reaction) {
            Sacer.utils.toast('Describe how they reacted');
            reactEl.focus();
            return;
          }

          saving = true;
          saveBtn.disabled = true;

          const date = (dateEl.value || '').trim() || todayISO();

          try {
            await persistPerson(person, (target) => {
              target.reactions = Array.isArray(target.reactions) ? target.reactions : [];
              if (isEdit) {
                const idx = findEntryIndex(target.reactions, existing.id, fallbackIdx);
                const updated = {
                  ...existing,
                  id: existing.id || Sacer.utils.uid(),
                  situation,
                  reaction,
                  mood: selectedMood,
                  date
                };
                if (idx !== -1) {
                  target.reactions[idx] = updated;
                } else {
                  target.reactions.unshift(updated);
                }
              } else {
                target.reactions.unshift({
                  id: Sacer.utils.uid(),
                  situation,
                  reaction,
                  mood: selectedMood,
                  date
                });
              }
            });

            Sacer.ui.closeSheet();
            Sacer.utils.toast(isEdit ? 'Reaction updated' : 'Reaction logged');
            await reloadProfile(ctx);
          } catch (_) {
            saving = false;
            saveBtn.disabled = false;
            Sacer.utils.toast('Could not save reaction');
          }
        });
      }
    });
  }

  function renderReactionsList(person, listWrap, container, ctx) {
    const reactions = Array.isArray(person.reactions) ? person.reactions : [];

    if (reactions.length === 0) {
      listWrap.innerHTML = `
        <div class="empty-state rx-empty-hint">
          <div class="empty-icon">${getIcon('zap')}</div>
          <h3>No reactions logged yet</h3>
          <p>Remember how they react when things get real — quiet moments, tough talks, and surprises.</p>
        </div>
      `;
      return;
    }

    const q = filterState.rxQuery.trim().toLowerCase();
    const moodFilter = filterState.rxMood;

    const sorted = sortNewestFirst(reactions).filter(({ item }) => {
      if (moodFilter !== 'All' && item.mood !== moodFilter) return false;
      if (!q) return true;
      return (
        String(item.situation || '').toLowerCase().includes(q) ||
        String(item.reaction || '').toLowerCase().includes(q) ||
        String(item.mood || '').toLowerCase().includes(q)
      );
    });

    if (sorted.length === 0) {
      listWrap.innerHTML = `
        <div class="empty-state rx-empty-hint">
          <h3>No matching reactions</h3>
          <p>Try clearing the mood filter or search text.</p>
          <button type="button" class="btn btn-ghost btn-sm" id="rxResetFilterBtn" style="margin-top:10px">Reset Filter</button>
        </div>
      `;
      const resetBtn = listWrap.querySelector('#rxResetFilterBtn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          filterState.rxMood = 'All';
          filterState.rxQuery = '';
          Sacer.tabs.reactions.render(person, container, ctx);
        });
      }
      return;
    }

    listWrap.innerHTML = `<div class="rx-list">${sorted.map(({ item, idx }) => `
      <article class="glass-card entry-card rx-card" data-entry-id="${esc(item.id || '')}" data-entry-idx="${idx}">
        <div>
          <div class="rx-section-head">
            <span class="rx-part-label">Situation</span>
            ${renderMoodBadge(item.mood)}
          </div>
          <div class="rx-situation-text">${esc(item.situation)}</div>
        </div>

        <div class="rx-flow-connector" aria-hidden="true">
          <span class="rx-flow-arrow">&darr;</span>
          <div class="rx-divider"></div>
        </div>

        <div>
          <div class="rx-part-label rx-part-label--reaction">Their Reaction</div>
          <div class="rx-reaction-text">${esc(item.reaction)}</div>
        </div>

        <div class="entry-foot rx-foot">
          <span class="rx-date">
            ${item.date ? `${getIcon('calendar')}<span>${esc(fmtDate(item.date))}</span>` : ''}
          </span>
          <div class="rx-actions">
            <button type="button" class="icon-btn" data-action="edit" aria-label="Edit reaction" title="Edit">
              ${getIcon('edit')}
            </button>
            <button type="button" class="icon-btn danger" data-action="delete" aria-label="Delete reaction" title="Delete">
              ${getIcon('trash')}
            </button>
          </div>
        </div>
      </article>
    `).join('')}</div>`;
  }

  /** Render the Reactions tab (situation vs reaction hierarchy, mood badges, and optional >3 filter). */
  Sacer.tabs.reactions = {
    render(person, container, ctx) {
      ensureStyles();
      resetFiltersIfPersonChanged(person.id);

      const reactions = Array.isArray(person.reactions) ? person.reactions : [];
      const usedMoods = MOODS.filter((m) => reactions.some((r) => r && r.mood === m.key));

      if (filterState.rxMood !== 'All' && !usedMoods.some((m) => m.key === filterState.rxMood)) {
        filterState.rxMood = 'All';
      }

      const showFilterBar = reactions.length > 3;

      container.innerHTML = `
        <div class="rx-tab-wrap">
          <button type="button" class="rx-add-btn" id="rxAddBtn">
            ${getIcon('plus')}
            <span>Add Reaction</span>
          </button>

          ${showFilterBar ? `
            <div class="rx-filter-toolbar">
              ${renderSearchBarHtml('rx', 'Search situations or reactions...', filterState.rxQuery)}
              ${usedMoods.length > 0 ? `
                <div class="filter-pills no-scrollbar" id="rxMoodFilterPills">
                  <button type="button" class="pill ${filterState.rxMood === 'All' ? 'active' : ''}" data-mood="All">All (${reactions.length})</button>
                  ${usedMoods.map((m) => `
                    <button type="button" class="pill ${filterState.rxMood === m.key ? 'active' : ''}" data-mood="${esc(m.key)}">
                      ${esc(m.key)}
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div id="rxListWrap"></div>
        </div>
      `;

      const listWrap = container.querySelector('#rxListWrap');
      renderReactionsList(person, listWrap, container, ctx);

      container.querySelector('#rxAddBtn').addEventListener('click', () => {
        openReactionSheet(person, ctx, null, -1);
      });

      if (showFilterBar) {
        wireSearchBar(container, 'rx', (q) => {
          filterState.rxQuery = q;
          renderReactionsList(person, listWrap, container, ctx);
        });

        const pillsWrap = container.querySelector('#rxMoodFilterPills');
        if (pillsWrap) {
          pillsWrap.addEventListener('click', (e) => {
            const pill = e.target.closest('.pill');
            if (!pill) return;
            filterState.rxMood = pill.dataset.mood || 'All';
            pillsWrap.querySelectorAll('.pill').forEach((el) => {
              el.classList.toggle('active', el.dataset.mood === filterState.rxMood);
            });
            renderReactionsList(person, listWrap, container, ctx);
          });
        }
      }

      listWrap.addEventListener('click', async (e) => {
        const list = Array.isArray(person.reactions) ? person.reactions : [];
        const hit = resolveEntryFromClick(e, list);
        if (!hit) return;

        if (hit.action === 'edit') {
          openReactionSheet(person, ctx, hit.entry, hit.idx);
        } else if (hit.action === 'delete') {
          const ok = await Sacer.ui.confirmDialog({
            title: 'Delete Reaction?',
            message: 'Remove this logged reaction from their profile?',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            danger: true
          });
          if (!ok) return;

          await persistPerson(person, (target) => {
            target.reactions = Array.isArray(target.reactions) ? target.reactions : [];
            const targetIdx = findEntryIndex(target.reactions, hit.entry.id, hit.idx);
            if (targetIdx !== -1) target.reactions.splice(targetIdx, 1);
          });

          Sacer.utils.toast('Reaction removed');
          await reloadProfile(ctx);
        }
      });
    }
  };

  // ─────────────────────────────────────────────────────────────
  // TAB 2: MESSAGES & QUOTES
  // ─────────────────────────────────────────────────────────────

  function openMessageSheet(person, ctx, existing, fallbackIdx) {
    const isEdit = Boolean(existing);
    const defaultDate = (existing && existing.date) ? existing.date : todayISO();

    const html = `
      <form id="msgForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="msgText">Message or Quote *</label>
          <textarea
            id="msgText"
            class="form-control"
            rows="4"
            placeholder="What did they say or text?"
            required
          >${esc(existing ? existing.text : '')}</textarea>
        </div>

        <div class="form-field">
          <label class="form-label" for="msgContext">Context (optional)</label>
          <input
            type="text"
            id="msgContext"
            class="form-control"
            placeholder="Where / why did they say this? e.g. Late night call, Birthday text"
            value="${esc(existing && existing.context ? existing.context : '')}"
          />
        </div>

        <div class="form-field">
          <label class="form-label" for="msgDate">Date</label>
          <input
            type="date"
            id="msgDate"
            class="form-control"
            value="${esc(defaultDate)}"
          />
        </div>

        <div class="rx-sheet-actions">
          <button type="button" class="btn btn-ghost" id="msgCancelBtn">Cancel</button>
          <button type="submit" class="btn btn-primary" id="msgSaveBtn">
            ${isEdit ? 'Save Changes' : 'Save Quote'}
          </button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: isEdit ? 'Edit Message / Quote' : 'Save Message / Quote',
      onReady: (bodyEl) => {
        const root = bodyEl || document;
        const form = root.querySelector('#msgForm');
        const textEl = root.querySelector('#msgText');
        const contextEl = root.querySelector('#msgContext');
        const dateEl = root.querySelector('#msgDate');
        const cancelBtn = root.querySelector('#msgCancelBtn');
        const saveBtn = root.querySelector('#msgSaveBtn');

        cancelBtn.addEventListener('click', () => Sacer.ui.closeSheet());

        let saving = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (saving) return;

          const text = textEl.value.trim();
          if (!text) {
            Sacer.utils.toast('Write the message or quote first');
            textEl.focus();
            return;
          }

          saving = true;
          saveBtn.disabled = true;

          const context = contextEl.value.trim();
          const date = (dateEl.value || '').trim() || todayISO();

          try {
            await persistPerson(person, (target) => {
              target.messages = Array.isArray(target.messages) ? target.messages : [];
              if (isEdit) {
                const idx = findEntryIndex(target.messages, existing.id, fallbackIdx);
                const updated = {
                  ...existing,
                  id: existing.id || Sacer.utils.uid(),
                  text,
                  context,
                  date
                };
                if (idx !== -1) {
                  target.messages[idx] = updated;
                } else {
                  target.messages.unshift(updated);
                }
              } else {
                target.messages.unshift({
                  id: Sacer.utils.uid(),
                  text,
                  context,
                  date
                });
              }
            });

            Sacer.ui.closeSheet();
            Sacer.utils.toast(isEdit ? 'Quote updated' : 'Message saved');
            await reloadProfile(ctx);
          } catch (_) {
            saving = false;
            saveBtn.disabled = false;
            Sacer.utils.toast('Could not save message');
          }
        });
      }
    });
  }

  function renderMessagesList(person, listWrap, container, ctx) {
    const messages = Array.isArray(person.messages) ? person.messages : [];

    if (messages.length === 0) {
      listWrap.innerHTML = `
        <div class="empty-state rx-empty-hint">
          <div class="empty-icon">${getIcon('message')}</div>
          <h3>No saved messages yet</h3>
          <p>Save exact texts, inside jokes, voice-note quotes, and words worth keeping.</p>
        </div>
      `;
      return;
    }

    const q = filterState.msgQuery.trim().toLowerCase();
    const sorted = sortNewestFirst(messages).filter(({ item }) => {
      if (!q) return true;
      return (
        String(item.text || '').toLowerCase().includes(q) ||
        String(item.context || '').toLowerCase().includes(q)
      );
    });

    if (sorted.length === 0) {
      listWrap.innerHTML = `
        <div class="empty-state rx-empty-hint">
          <h3>No matching quotes</h3>
          <p>Try a different search keyword.</p>
          <button type="button" class="btn btn-ghost btn-sm" id="msgResetFilterBtn" style="margin-top:10px">Clear Search</button>
        </div>
      `;
      const resetBtn = listWrap.querySelector('#msgResetFilterBtn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          filterState.msgQuery = '';
          Sacer.tabs.messages.render(person, container, ctx);
        });
      }
      return;
    }

    listWrap.innerHTML = `<div class="msg-list">${sorted.map(({ item, idx }) => `
      <article class="glass-card entry-card msg-card" data-entry-id="${esc(item.id || '')}" data-entry-idx="${idx}">
        <blockquote class="msg-quote-block">
          <p class="msg-quote-text">&ldquo;${esc(item.text)}&rdquo;</p>
        </blockquote>

        ${item.context ? `<div class="msg-context">&mdash; ${esc(item.context)}</div>` : ''}

        <div class="entry-foot rx-foot">
          <span class="rx-date">
            ${item.date ? `${getIcon('calendar')}<span>${esc(fmtDate(item.date))}</span>` : ''}
          </span>
          <div class="rx-actions">
            <button type="button" class="icon-btn" data-action="copy" aria-label="Copy message" title="Copy">
              ${getIcon('copy')}
            </button>
            <button type="button" class="icon-btn" data-action="edit" aria-label="Edit message" title="Edit">
              ${getIcon('edit')}
            </button>
            <button type="button" class="icon-btn danger" data-action="delete" aria-label="Delete message" title="Delete">
              ${getIcon('trash')}
            </button>
          </div>
        </div>
      </article>
    `).join('')}</div>`;
  }

  /** Render the Messages & Quotes tab (styled quote cards with copy, edit, delete). */
  Sacer.tabs.messages = {
    render(person, container, ctx) {
      ensureStyles();
      resetFiltersIfPersonChanged(person.id);

      const messages = Array.isArray(person.messages) ? person.messages : [];
      const showSearch = messages.length > 3;

      container.innerHTML = `
        <div class="msg-tab-wrap">
          <button type="button" class="rx-add-btn" id="msgAddBtn">
            ${getIcon('plus')}
            <span>Save Quote</span>
          </button>

          ${showSearch ? renderSearchBarHtml('msg', 'Search quotes or context...', filterState.msgQuery) : ''}

          <div id="msgListWrap"></div>
        </div>
      `;

      const listWrap = container.querySelector('#msgListWrap');
      renderMessagesList(person, listWrap, container, ctx);

      container.querySelector('#msgAddBtn').addEventListener('click', () => {
        openMessageSheet(person, ctx, null, -1);
      });

      if (showSearch) {
        wireSearchBar(container, 'msg', (q) => {
          filterState.msgQuery = q;
          renderMessagesList(person, listWrap, container, ctx);
        });
      }

      listWrap.addEventListener('click', async (e) => {
        const list = Array.isArray(person.messages) ? person.messages : [];
        const hit = resolveEntryFromClick(e, list);
        if (!hit) return;

        if (hit.action === 'copy') {
          await Sacer.utils.copyText(hit.entry.text || '');
          hit.btn.classList.add('copied');
          hit.btn.innerHTML = getIcon('check');
          clearTimeout(hit.btn._copyTimer);
          hit.btn._copyTimer = setTimeout(() => {
            if (hit.btn.isConnected) {
              hit.btn.classList.remove('copied');
              hit.btn.innerHTML = getIcon('copy');
            }
          }, 1200);
        } else if (hit.action === 'edit') {
          openMessageSheet(person, ctx, hit.entry, hit.idx);
        } else if (hit.action === 'delete') {
          const ok = await Sacer.ui.confirmDialog({
            title: 'Delete Saved Quote?',
            message: 'Remove this message from their profile?',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            danger: true
          });
          if (!ok) return;

          await persistPerson(person, (target) => {
            target.messages = Array.isArray(target.messages) ? target.messages : [];
            const targetIdx = findEntryIndex(target.messages, hit.entry.id, hit.idx);
            if (targetIdx !== -1) target.messages.splice(targetIdx, 1);
          });

          Sacer.utils.toast('Message removed');
          await reloadProfile(ctx);
        }
      });
    }
  };
})();
