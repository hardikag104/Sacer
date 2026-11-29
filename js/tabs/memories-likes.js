(function () {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.tabs = Sacer.tabs || {};

  const MEMORY_MOODS = ['Warm', 'Funny', 'Deep', 'Milestone', 'Lesson', 'Random'];

  const MOOD_STYLES = {
    Warm: 'background: rgba(251, 191, 36, 0.14); color: #fcd34d; border-color: rgba(251, 191, 36, 0.30);',
    Funny: 'background: rgba(250, 204, 21, 0.14); color: #fde047; border-color: rgba(250, 204, 21, 0.28);',
    Deep: 'background: rgba(157, 107, 255, 0.18); color: #c4b5fd; border-color: rgba(157, 107, 255, 0.35);',
    Milestone: 'background: rgba(232, 121, 249, 0.16); color: #f0abfc; border-color: rgba(232, 121, 249, 0.34);',
    Lesson: 'background: rgba(52, 211, 153, 0.14); color: #6ee7b7; border-color: rgba(52, 211, 153, 0.30);',
    Random: 'background: rgba(148, 163, 184, 0.14); color: #cbd5e1; border-color: rgba(148, 163, 184, 0.28);'
  };

  let lastLikesPersonId = null;
  let likesMode = 'like';
  let refocusLikesInput = false;

  function esc(str) {
    if (Sacer.utils && typeof Sacer.utils.esc === 'function') {
      return Sacer.utils.esc(str);
    }
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function nl2brEsc(str) {
    return esc(str).replace(/\r?\n/g, '<br>');
  }

  function icon(name, size) {
    if (typeof Sacer.icon === 'function') {
      return size ? Sacer.icon(name, size) : Sacer.icon(name);
    }
    const entry = Sacer.icons && Sacer.icons[name];
    if (typeof entry === 'function') return entry(size);
    if (typeof entry === 'string') {
      return size
        ? entry.replace(/width="[^"]*"/, 'width="' + size + '"').replace(/height="[^"]*"/, 'height="' + size + '"')
        : entry;
    }
    return '';
  }

  function safeImageSrc(src) {
    if (typeof src !== 'string') return '';
    const trimmed = src.trim();
    if (/^data:image\/(?!svg\+xml)[a-z0-9.+-]+;base64,/i.test(trimmed)) return trimmed;
    if (/^(blob:|\.\/|\/)/i.test(trimmed)) return trimmed;
    return '';
  }

  function todayISO() {
    if (Sacer.utils && typeof Sacer.utils.todayISO === 'function') {
      return Sacer.utils.todayISO();
    }
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fmtDate(iso) {
    if (!iso) return '';
    return Sacer.utils && typeof Sacer.utils.fmtDate === 'function' ? Sacer.utils.fmtDate(iso) : iso;
  }

  function uid() {
    return Sacer.utils && typeof Sacer.utils.uid === 'function'
      ? Sacer.utils.uid()
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function toast(msg) {
    if (Sacer.utils && typeof Sacer.utils.toast === 'function') {
      Sacer.utils.toast(msg);
    }
  }

  function ensureArrays(person) {
    if (!Array.isArray(person.memories)) person.memories = [];
    if (!Array.isArray(person.likes)) person.likes = [];
    if (!Array.isArray(person.dislikes)) person.dislikes = [];
    if (!Array.isArray(person.gallery)) person.gallery = [];
  }

  function firstNameOf(person) {
    return (person && person.name ? person.name : 'them').trim().split(/\s+/)[0] || 'them';
  }

  // Tie-break preserves array order (a.origIdx - b.origIdx) because new items are unshifted at index 0.
  function sortNewestByDate(items) {
    return items
      .map(function (item, idx) {
        return { item: item, origIdx: idx };
      })
      .sort(function (a, b) {
        const da = (a.item && a.item.date) || '';
        const db = (b.item && b.item.date) || '';
        if (da !== db) return db.localeCompare(da);
        return a.origIdx - b.origIdx;
      });
  }

  function findItemIndex(arr, id, fallbackIdx) {
    if (!Array.isArray(arr)) return -1;
    if (id) {
      const idx = arr.findIndex(function (item) {
        return item && typeof item === 'object' && item.id === id;
      });
      if (idx !== -1) return idx;
    }
    return fallbackIdx >= 0 && fallbackIdx < arr.length ? fallbackIdx : -1;
  }

  async function saveAndReload(person, ctx, fallbackRender, container, message) {
    await Sacer.db.savePerson(person);
    if (message) toast(message);
    if (ctx && typeof ctx.reload === 'function') {
      await ctx.reload();
    } else if (typeof fallbackRender === 'function' && container) {
      fallbackRender(person, container, ctx);
    }
  }

  function injectScopedStyles() {
    if (document.getElementById('sacer-ml-tab-styles')) return;
    const style = document.createElement('style');
    style.id = 'sacer-ml-tab-styles';
    style.textContent = `
      .ml-dashed-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 13px 16px;
        border-radius: var(--radius-sm, 12px);
        border: 1.5px dashed var(--border-strong, rgba(196, 165, 255, 0.28));
        background: var(--glass-soft, rgba(255, 255, 255, 0.045));
        color: var(--accent-bright, #b794ff);
        font: inherit;
        font-size: 0.92rem;
        font-weight: 600;
        cursor: pointer;
        margin-bottom: 14px;
        transition: transform 0.16s var(--spring, ease), border-color 0.18s ease, background 0.18s ease;
      }
      .ml-dashed-btn:hover { border-color: var(--accent, #9d6bff); background: rgba(157, 107, 255, 0.10); }
      .ml-dashed-btn:active { transform: scale(0.98); }
      .ml-dashed-btn:disabled { opacity: 0.6; cursor: wait; }

      .ml-mem-photo {
        display: block;
        width: 100%;
        max-height: 230px;
        object-fit: cover;
        border-radius: var(--radius-sm, 12px);
        margin-top: 10px;
        border: 1px solid var(--border, rgba(196, 165, 255, 0.14));
        cursor: zoom-in;
      }
      .ml-mood-grid { display: flex; flex-wrap: wrap; gap: 8px; }
      .ml-photo-preview-wrap {
        position: relative;
        margin-top: 8px;
        border-radius: var(--radius-sm, 12px);
        overflow: hidden;
        border: 1px solid var(--border, rgba(196, 165, 255, 0.14));
        background: rgba(0, 0, 0, 0.24);
      }
      .ml-photo-preview-wrap img { display: block; width: 100%; max-height: 200px; object-fit: cover; }
      .ml-photo-actions { display: flex; gap: 8px; margin-top: 8px; }
      .ml-head-actions { display: flex; align-items: center; gap: 4px; margin-left: auto; }
      .ml-date-chip { display: inline-flex; align-items: center; gap: 5px; font-size: 0.78rem; color: var(--muted, #8474a8); }

      .ml-likes-bar { padding: 12px; margin-bottom: 16px; }
      .ml-toggle-pill {
        display: inline-flex;
        padding: 3px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid var(--border, rgba(196, 165, 255, 0.14));
        gap: 3px;
      }
      .ml-seg-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 13px;
        border-radius: 999px;
        border: none;
        background: transparent;
        color: var(--muted, #8474a8);
        font: inherit;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.18s ease, color 0.18s ease;
      }
      .ml-seg-btn.active[data-mode="like"],
      .ml-seg-btn.active[data-kind="likes"] {
        background: rgba(52, 211, 153, 0.18);
        color: var(--success, #34d399);
      }
      .ml-seg-btn.active[data-mode="dislike"],
      .ml-seg-btn.active[data-kind="dislikes"] {
        background: rgba(251, 113, 133, 0.18);
        color: var(--danger, #fb7185);
      }
      .ml-likes-input-row { display: flex; gap: 8px; margin-top: 10px; }
      .ml-likes-input-row .form-control { flex: 1; min-width: 0; }
      .ml-section-head {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 0.78rem;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-sec, #c4b5fd);
        margin: 14px 0 8px;
      }
      .ml-section-count {
        font-size: 0.72rem;
        padding: 1px 7px;
        border-radius: 999px;
        background: var(--glass-soft, rgba(255, 255, 255, 0.06));
        color: var(--muted, #8474a8);
      }
      .ml-muted-hint { font-size: 0.84rem; color: var(--muted, #8474a8); padding: 6px 2px 10px; }

      .ml-tile-actions { position: absolute; top: 6px; right: 6px; display: flex; gap: 5px; z-index: 2; }
      .ml-tile-btn {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(8, 6, 18, 0.68);
        backdrop-filter: blur(8px);
        color: #f5f3ff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: transform 0.14s ease, background 0.14s ease;
      }
      .ml-tile-btn:active { transform: scale(0.92); }
      .ml-tile-btn.danger:hover { background: rgba(251, 113, 133, 0.82); }
      .ml-tile-caption {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        padding: 16px 7px 6px;
        background: linear-gradient(to top, rgba(8, 6, 18, 0.86), rgba(8, 6, 18, 0));
        color: #f5f3ff;
        font-size: 0.72rem;
        line-height: 1.25;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        pointer-events: none;
      }
    `;
    document.head.appendChild(style);
  }

  // ═══════════════════════════════════════════
  // 1. MEMORIES TAB
  // ═══════════════════════════════════════════

  function openMemorySheet(person, existing, origIdx, ctx, container) {
    const isEdit = Boolean(existing);
    let selectedMood = (existing && existing.mood) || '';
    let photoData = existing && existing.photo ? safeImageSrc(existing.photo) : '';
    const initialDate = (existing && existing.date) || todayISO();
    const initialText = (existing && existing.text) || '';

    const moodButtonsHtml = MEMORY_MOODS.map(function (mood) {
      const active = selectedMood === mood ? ' active' : '';
      return '<button type="button" class="pill' + active + '" data-mood="' + esc(mood) + '">' + esc(mood) + '</button>';
    }).join('');

    const html = `
      <form id="memForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="memTextInput">Memory *</label>
          <textarea id="memTextInput" class="form-control" rows="4" placeholder="What happened? What made this moment worth keeping?">${esc(initialText)}</textarea>
        </div>

        <div class="form-field">
          <label class="form-label" for="memDateInput">Date</label>
          <input type="date" id="memDateInput" class="form-control" value="${esc(initialDate)}" />
        </div>

        <div class="form-field">
          <label class="form-label">Mood (optional)</label>
          <div class="ml-mood-grid" id="memMoodPills">${moodButtonsHtml}</div>
        </div>

        <div class="form-field">
          <label class="form-label">Photo (optional)</label>
          <input type="file" id="memPhotoInput" accept="image/*" style="display:none" />
          <div id="memPhotoPreviewBox"></div>
          <div class="ml-photo-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="memChoosePhotoBtn">
              ${icon('image', 16)} <span id="memChoosePhotoLabel">${photoData ? 'Change Photo' : 'Attach Photo'}</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="memRemovePhotoBtn" ${photoData ? '' : 'hidden'}>
              ${icon('trash', 15)} Remove
            </button>
          </div>
        </div>

        <div class="row-2" style="margin-top: 18px;">
          <button type="button" class="btn btn-ghost" id="memCancelBtn">Cancel</button>
          <button type="submit" class="btn btn-primary" id="memSaveBtn">${isEdit ? 'Save Changes' : 'Save Memory'}</button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: isEdit ? 'Edit Memory' : 'Log a Memory',
      onReady: function (bodyEl) {
        const form = bodyEl.querySelector('#memForm');
        const textInput = bodyEl.querySelector('#memTextInput');
        const dateInput = bodyEl.querySelector('#memDateInput');
        const moodWrap = bodyEl.querySelector('#memMoodPills');
        const photoInput = bodyEl.querySelector('#memPhotoInput');
        const previewBox = bodyEl.querySelector('#memPhotoPreviewBox');
        const chooseBtn = bodyEl.querySelector('#memChoosePhotoBtn');
        const chooseLabel = bodyEl.querySelector('#memChoosePhotoLabel');
        const removeBtn = bodyEl.querySelector('#memRemovePhotoBtn');
        const cancelBtn = bodyEl.querySelector('#memCancelBtn');
        const saveBtn = bodyEl.querySelector('#memSaveBtn');

        let saving = false;
        let compressing = false;

        function renderPhotoPreview() {
          const valid = safeImageSrc(photoData);
          if (valid) {
            previewBox.innerHTML = '<div class="ml-photo-preview-wrap"><img src="' + esc(valid) + '" alt="Memory photo preview" /></div>';
            chooseLabel.textContent = 'Change Photo';
            removeBtn.hidden = false;
          } else {
            previewBox.innerHTML = '';
            chooseLabel.textContent = 'Attach Photo';
            removeBtn.hidden = true;
          }
        }

        renderPhotoPreview();

        moodWrap.addEventListener('click', function (e) {
          const btn = e.target.closest('[data-mood]');
          if (!btn) return;
          const val = btn.getAttribute('data-mood');
          selectedMood = selectedMood === val ? '' : val;
          moodWrap.querySelectorAll('[data-mood]').forEach(function (p) {
            p.classList.toggle('active', p.getAttribute('data-mood') === selectedMood);
          });
        });

        chooseBtn.addEventListener('click', function () {
          if (!compressing) photoInput.click();
        });

        removeBtn.addEventListener('click', function () {
          photoData = '';
          photoInput.value = '';
          renderPhotoPreview();
        });

        photoInput.addEventListener('change', async function () {
          const file = photoInput.files && photoInput.files[0];
          if (!file) return;
          compressing = true;
          chooseBtn.disabled = true;
          chooseLabel.textContent = 'Processing...';
          try {
            const compressed = await Sacer.utils.compressImage(file, 900, 0.82);
            photoData = safeImageSrc(compressed);
          } catch (err) {
            toast((err && err.message) || 'Could not process image');
          } finally {
            compressing = false;
            chooseBtn.disabled = false;
            photoInput.value = '';
            renderPhotoPreview();
          }
        });

        cancelBtn.addEventListener('click', function () {
          Sacer.ui.closeSheet();
        });

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          if (saving || compressing) return;
          const text = textInput.value.trim();
          if (!text) {
            toast('Write something about this memory first');
            textInput.focus();
            return;
          }

          saving = true;
          saveBtn.disabled = true;
          try {
            ensureArrays(person);
            const entry = {
              id: (existing && existing.id) || uid(),
              text: text,
              date: dateInput.value || todayISO(),
              mood: selectedMood,
              photo: photoData || null
            };
            if (isEdit) {
              const targetIdx = findItemIndex(person.memories, existing.id, origIdx);
              if (targetIdx !== -1) {
                person.memories[targetIdx] = entry;
              } else {
                person.memories.unshift(entry);
              }
            } else {
              person.memories.unshift(entry);
            }

            Sacer.ui.closeSheet();
            await saveAndReload(person, ctx, Sacer.tabs.memories.render, container, isEdit ? 'Memory updated' : 'Memory saved');
          } catch (_err) {
            toast('Could not save memory');
            saving = false;
            saveBtn.disabled = false;
          }
        });

        if (!isEdit) {
          setTimeout(function () {
            if (textInput) textInput.focus();
          }, 120);
        }
      }
    });
  }

  Sacer.tabs.memories = {
    render: function (person, container, ctx) {
      injectScopedStyles();
      ensureArrays(person);

      const sorted = sortNewestByDate(person.memories);
      const firstName = firstNameOf(person);

      const listHtml = sorted.length === 0
        ? `
          <div class="empty-state">
            <div class="empty-icon">${icon('sparkles', 24)}</div>
            <div class="empty-title">No memories with ${esc(firstName)} yet</div>
            <p class="empty-sub">Capture small moments, inside jokes, or milestones before they fade.</p>
          </div>
        `
        : sorted.map(function (entry) {
            const m = entry.item || {};
            const memId = m.id || '';
            const mood = m.mood || '';
            const moodStyle = MOOD_STYLES[mood] || '';
            const moodBadge = mood
              ? '<span class="entry-badge" style="' + moodStyle + '">' + esc(mood) + '</span>'
              : '<span class="ml-date-chip">' + icon('calendar', 14) + ' ' + esc(fmtDate(m.date) || 'Undated') + '</span>';
            const photoUrl = safeImageSrc(m.photo);
            const photoHtml = photoUrl
              ? '<img class="ml-mem-photo" src="' + esc(photoUrl) + '" alt="Memory photo" data-mem-lightbox="1" data-mem-id="' + esc(memId) + '" data-mem-idx="' + entry.origIdx + '" loading="lazy" />'
              : '';
            const footHtml = mood
              ? '<div class="entry-foot"><span class="ml-date-chip">' + icon('calendar', 13) + ' ' + esc(fmtDate(m.date) || 'Undated') + '</span></div>'
              : '';

            return `
              <article class="entry-card" data-mem-id="${esc(memId)}" data-mem-idx="${entry.origIdx}">
                <div class="entry-head">
                  ${moodBadge}
                  <div class="ml-head-actions">
                    <button type="button" class="icon-btn" data-mem-edit="1" data-mem-id="${esc(memId)}" data-mem-idx="${entry.origIdx}" aria-label="Edit memory">${icon('edit', 16)}</button>
                    <button type="button" class="icon-btn danger" data-mem-del="1" data-mem-id="${esc(memId)}" data-mem-idx="${entry.origIdx}" aria-label="Delete memory">${icon('trash', 16)}</button>
                  </div>
                </div>
                <div class="entry-body">${nl2brEsc(m.text || '')}${photoHtml}</div>
                ${footHtml}
              </article>
            `;
          }).join('');

      container.innerHTML = `
        <div class="ml-tab-root">
          <button type="button" class="ml-dashed-btn" id="memAddBtn">
            ${icon('plus', 18)} <span>Log Memory</span>
          </button>
          <div id="memoriesList">${listHtml}</div>
        </div>
      `;

      const root = container.querySelector('.ml-tab-root');
      const addBtn = root.querySelector('#memAddBtn');

      addBtn.addEventListener('click', function () {
        openMemorySheet(person, null, -1, ctx, container);
      });

      root.addEventListener('click', async function (e) {
        const photoEl = e.target.closest('[data-mem-lightbox]');
        if (photoEl) {
          const idx = findItemIndex(person.memories, photoEl.getAttribute('data-mem-id'), Number(photoEl.getAttribute('data-mem-idx')));
          if (idx !== -1) {
            const mem = person.memories[idx];
            if (mem && mem.photo && Sacer.ui && typeof Sacer.ui.openLightbox === 'function') {
              Sacer.ui.openLightbox(mem.photo, mem.text || '');
            }
          }
          return;
        }

        const editBtn = e.target.closest('[data-mem-edit]');
        if (editBtn) {
          const idx = findItemIndex(person.memories, editBtn.getAttribute('data-mem-id'), Number(editBtn.getAttribute('data-mem-idx')));
          if (idx !== -1) {
            openMemorySheet(person, person.memories[idx], idx, ctx, container);
          }
          return;
        }

        const delBtn = e.target.closest('[data-mem-del]');
        if (delBtn) {
          const idx = findItemIndex(person.memories, delBtn.getAttribute('data-mem-id'), Number(delBtn.getAttribute('data-mem-idx')));
          if (idx === -1) return;
          const ok = await Sacer.ui.confirmDialog({
            title: 'Delete memory?',
            message: 'This memory will be permanently removed.',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            danger: true
          });
          if (!ok) return;
          person.memories.splice(idx, 1);
          await saveAndReload(person, ctx, Sacer.tabs.memories.render, container, 'Memory deleted');
        }
      });
    }
  };

  // ═══════════════════════════════════════════
  // 2. LIKES & DISLIKES TAB
  // ═══════════════════════════════════════════

  function getTagText(item) {
    if (typeof item === 'string') return item;
    return item && typeof item.text === 'string' ? item.text : '';
  }

  function hasDuplicateTag(arr, text, ignoreIdx) {
    const needle = text.toLowerCase();
    return arr.some(function (it, idx) {
      return idx !== ignoreIdx && getTagText(it).toLowerCase() === needle;
    });
  }

  function openEditTagSheet(person, kind, index, item, ctx, container) {
    const currentText = getTagText(item);
    let editKind = kind;

    const html = `
      <form id="editTagForm" novalidate>
        <div class="form-field">
          <label class="form-label">Category</label>
          <div class="ml-toggle-pill" id="editTagKindToggle">
            <button type="button" class="ml-seg-btn${editKind === 'likes' ? ' active' : ''}" data-kind="likes">
              ${icon('thumbUp', 15)} Like
            </button>
            <button type="button" class="ml-seg-btn${editKind === 'dislikes' ? ' active' : ''}" data-kind="dislikes">
              ${icon('thumbDown', 15)} Dislike
            </button>
          </div>
        </div>
        <div class="form-field">
          <label class="form-label" for="editTagInput">Item</label>
          <input type="text" id="editTagInput" class="form-control" value="${esc(currentText)}" />
        </div>
        <div class="row-2" style="margin-top: 16px;">
          <button type="button" class="btn btn-ghost" id="editTagCancel">Cancel</button>
          <button type="submit" class="btn btn-primary" id="editTagSave">Save</button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: 'Edit Preference',
      onReady: function (bodyEl) {
        const form = bodyEl.querySelector('#editTagForm');
        const input = bodyEl.querySelector('#editTagInput');
        const toggle = bodyEl.querySelector('#editTagKindToggle');
        const cancelBtn = bodyEl.querySelector('#editTagCancel');

        toggle.addEventListener('click', function (e) {
          const btn = e.target.closest('[data-kind]');
          if (!btn) return;
          editKind = btn.getAttribute('data-kind');
          toggle.querySelectorAll('[data-kind]').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-kind') === editKind);
          });
        });

        cancelBtn.addEventListener('click', function () {
          Sacer.ui.closeSheet();
        });

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          const nextText = input.value.trim();
          if (!nextText) {
            toast('Enter a value first');
            input.focus();
            return;
          }

          ensureArrays(person);
          const srcArr = person[kind];
          const itemId = item && typeof item === 'object' ? item.id : '';
          const realIdx = findItemIndex(srcArr, itemId, index);
          if (realIdx === -1) {
            Sacer.ui.closeSheet();
            return;
          }

          const destArr = person[editKind];
          const ignoreIdx = editKind === kind ? realIdx : -1;
          if (hasDuplicateTag(destArr, nextText, ignoreIdx)) {
            toast('Already in ' + (editKind === 'dislikes' ? 'Dislikes' : 'Likes'));
            input.select();
            return;
          }

          const updatedObj = { id: itemId || uid(), text: nextText };
          if (editKind === kind) {
            srcArr[realIdx] = updatedObj;
          } else {
            srcArr.splice(realIdx, 1);
            destArr.push(updatedObj);
          }

          Sacer.ui.closeSheet();
          await saveAndReload(person, ctx, Sacer.tabs.likes.render, container, 'Updated');
        });

        setTimeout(function () {
          input.focus();
          input.select();
        }, 120);
      }
    });
  }

  function renderChipList(items, kind) {
    return items.map(function (item, idx) {
      const text = getTagText(item);
      const id = item && typeof item === 'object' && item.id ? item.id : '';
      const chipCls = kind === 'dislikes' ? 'dislike' : 'like';
      return `
        <span class="tag-chip ${chipCls}" data-edit-kind="${kind}" data-idx="${idx}" data-id="${esc(id)}" title="Tap to edit">
          <span>${esc(text)}</span>
          <button type="button" class="tag-remove" data-del-kind="${kind}" data-idx="${idx}" data-id="${esc(id)}" aria-label="Remove ${esc(text)}">
            ${icon('close', 13)}
          </button>
        </span>
      `;
    }).join('');
  }

  Sacer.tabs.likes = {
    render: function (person, container, ctx) {
      injectScopedStyles();
      ensureArrays(person);

      if (person.id !== lastLikesPersonId) {
        lastLikesPersonId = person.id || null;
        likesMode = 'like';
        refocusLikesInput = false;
      }

      const hasLikes = person.likes.length > 0;
      const hasDislikes = person.dislikes.length > 0;
      const bothEmpty = !hasLikes && !hasDislikes;
      const firstName = firstNameOf(person);

      const sectionsHtml = bothEmpty
        ? `
          <div class="empty-state">
            <div class="empty-icon">${icon('heart', 24)}</div>
            <div class="empty-title">No likes or dislikes yet</div>
            <p class="empty-sub">Note ${esc(firstName)}'s favorite foods, music, habits, or pet peeves above.</p>
          </div>
        `
        : `
          <section>
            <div class="ml-section-head">
              ${icon('thumbUp', 15)}
              <span>Likes</span>
              <span class="ml-section-count">${person.likes.length}</span>
            </div>
            ${hasLikes
              ? '<div class="tag-list">' + renderChipList(person.likes, 'likes') + '</div>'
              : '<div class="ml-muted-hint">No likes added yet.</div>'}
          </section>

          <section style="margin-top: 16px;">
            <div class="ml-section-head">
              ${icon('thumbDown', 15)}
              <span>Dislikes</span>
              <span class="ml-section-count">${person.dislikes.length}</span>
            </div>
            ${hasDislikes
              ? '<div class="tag-list">' + renderChipList(person.dislikes, 'dislikes') + '</div>'
              : '<div class="ml-muted-hint">No dislikes added yet.</div>'}
          </section>
        `;

      container.innerHTML = `
        <div class="ml-tab-root">
          <div class="glass-card ml-likes-bar">
            <div class="ml-toggle-pill" id="likesModeToggle">
              <button type="button" class="ml-seg-btn${likesMode === 'like' ? ' active' : ''}" data-mode="like">
                ${icon('thumbUp', 15)} Like
              </button>
              <button type="button" class="ml-seg-btn${likesMode === 'dislike' ? ' active' : ''}" data-mode="dislike">
                ${icon('thumbDown', 15)} Dislike
              </button>
            </div>
            <form class="ml-likes-input-row" id="likesQuickForm" novalidate>
              <input type="text" id="likesQuickInput" class="form-control" placeholder="e.g. Biryani, Cricket, Quiet mornings..." autocomplete="off" />
              <button type="submit" class="btn btn-primary btn-sm" id="likesQuickAddBtn">Add</button>
            </form>
          </div>
          ${sectionsHtml}
        </div>
      `;

      const root = container.querySelector('.ml-tab-root');
      const modeToggle = root.querySelector('#likesModeToggle');
      const quickForm = root.querySelector('#likesQuickForm');
      const quickInput = root.querySelector('#likesQuickInput');
      const quickAddBtn = root.querySelector('#likesQuickAddBtn');

      if (refocusLikesInput && quickInput) {
        refocusLikesInput = false;
        quickInput.focus();
      }

      modeToggle.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-mode]');
        if (!btn) return;
        likesMode = btn.getAttribute('data-mode') === 'dislike' ? 'dislike' : 'like';
        modeToggle.querySelectorAll('[data-mode]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-mode') === likesMode);
        });
        quickInput.focus();
      });

      let adding = false;
      quickForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (adding) return;
        const val = quickInput.value.trim();
        if (!val) {
          toast('Type something to add first');
          quickInput.focus();
          return;
        }

        const targetKey = likesMode === 'dislike' ? 'dislikes' : 'likes';
        if (hasDuplicateTag(person[targetKey], val, -1)) {
          toast('Already in ' + (targetKey === 'dislikes' ? 'Dislikes' : 'Likes'));
          quickInput.select();
          return;
        }

        adding = true;
        quickAddBtn.disabled = true;
        try {
          person[targetKey].push({ id: uid(), text: val });
          refocusLikesInput = true;
          await saveAndReload(
            person,
            ctx,
            Sacer.tabs.likes.render,
            container,
            'Added to ' + (targetKey === 'dislikes' ? 'Dislikes' : 'Likes')
          );
        } catch (_err) {
          adding = false;
          quickAddBtn.disabled = false;
          toast('Could not save');
        }
      });

      root.addEventListener('click', async function (e) {
        const removeBtn = e.target.closest('[data-del-kind]');
        if (removeBtn) {
          e.stopPropagation();
          const kind = removeBtn.getAttribute('data-del-kind');
          const arr = person[kind];
          const realIdx = findItemIndex(arr, removeBtn.getAttribute('data-id'), Number(removeBtn.getAttribute('data-idx')));
          if (realIdx === -1) return;
          const removedLabel = getTagText(arr[realIdx]);
          arr.splice(realIdx, 1);
          await saveAndReload(person, ctx, Sacer.tabs.likes.render, container, 'Removed "' + removedLabel + '"');
          return;
        }

        const chip = e.target.closest('[data-edit-kind]');
        if (chip) {
          const kind = chip.getAttribute('data-edit-kind');
          const arr = person[kind];
          const realIdx = findItemIndex(arr, chip.getAttribute('data-id'), Number(chip.getAttribute('data-idx')));
          if (realIdx === -1) return;
          openEditTagSheet(person, kind, realIdx, arr[realIdx], ctx, container);
        }
      });
    }
  };

  // ═══════════════════════════════════════════
  // 3. GALLERY / PHOTOS TAB
  // ═══════════════════════════════════════════

  function openPhotoDetailsSheet(person, item, origIdx, ctx, container) {
    const safeSrc = safeImageSrc(item.dataUrl);
    const html = `
      <form id="galEditForm" novalidate>
        ${safeSrc ? '<div class="ml-photo-preview-wrap" style="margin-top:0;margin-bottom:14px;cursor:zoom-in;" id="galSheetImgWrap"><img src="' + esc(safeSrc) + '" alt="' + esc(item.caption || 'Photo') + '" /></div>' : ''}

        <div class="form-field">
          <label class="form-label" for="galCaptionInput">Caption</label>
          <input type="text" id="galCaptionInput" class="form-control" value="${esc(item.caption || '')}" placeholder="Where was this taken? What's the story?" />
        </div>

        <div class="form-field">
          <label class="form-label" for="galDateInput">Date</label>
          <input type="date" id="galDateInput" class="form-control" value="${esc(item.date || todayISO())}" />
        </div>

        <div class="row-2" style="margin-top: 16px;">
          <button type="button" class="btn btn-danger" id="galDeleteBtn">${icon('trash', 16)} Delete</button>
          <button type="submit" class="btn btn-primary" id="galSaveBtn">Save Caption</button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: 'Photo Details',
      onReady: function (bodyEl) {
        const form = bodyEl.querySelector('#galEditForm');
        const captionInput = bodyEl.querySelector('#galCaptionInput');
        const dateInput = bodyEl.querySelector('#galDateInput');
        const deleteBtn = bodyEl.querySelector('#galDeleteBtn');
        const imgWrap = bodyEl.querySelector('#galSheetImgWrap');

        if (imgWrap) {
          imgWrap.addEventListener('click', function () {
            if (Sacer.ui && typeof Sacer.ui.openLightbox === 'function') {
              Sacer.ui.openLightbox(item.dataUrl, captionInput.value.trim() || item.caption || '');
            }
          });
        }

        deleteBtn.addEventListener('click', async function () {
          const ok = await Sacer.ui.confirmDialog({
            title: 'Delete photo?',
            message: 'This photo will be removed from their gallery.',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            danger: true
          });
          if (!ok) return;
          ensureArrays(person);
          const idx = findItemIndex(person.gallery, item.id, origIdx);
          if (idx !== -1) person.gallery.splice(idx, 1);
          Sacer.ui.closeSheet();
          await saveAndReload(person, ctx, Sacer.tabs.gallery.render, container, 'Photo deleted');
        });

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          ensureArrays(person);
          const idx = findItemIndex(person.gallery, item.id, origIdx);
          if (idx !== -1) {
            person.gallery[idx] = {
              id: item.id || uid(),
              dataUrl: item.dataUrl,
              caption: captionInput.value.trim(),
              date: dateInput.value || todayISO()
            };
          }
          Sacer.ui.closeSheet();
          await saveAndReload(person, ctx, Sacer.tabs.gallery.render, container, 'Photo updated');
        });

        setTimeout(function () {
          if (captionInput) captionInput.focus();
        }, 120);
      }
    });
  }

  Sacer.tabs.gallery = {
    render: function (person, container, ctx) {
      injectScopedStyles();
      ensureArrays(person);

      const sorted = sortNewestByDate(person.gallery);
      const firstName = firstNameOf(person);

      const gridHtml = sorted.length === 0
        ? `
          <div class="empty-state">
            <div class="empty-icon">${icon('image', 24)}</div>
            <div class="empty-title">No photos of ${esc(firstName)} yet</div>
            <p class="empty-sub">Store favorite pictures, screenshots, or moments together offline.</p>
          </div>
        `
        : `
          <div class="gallery-grid">
            ${sorted.map(function (entry) {
              const item = entry.item || {};
              const safeSrc = safeImageSrc(item.dataUrl);
              if (!safeSrc) return '';
              const itemId = item.id || '';
              return `
                <div class="gallery-tile" data-gal-open="1" data-gal-id="${esc(itemId)}" data-gal-idx="${entry.origIdx}">
                  <img src="${esc(safeSrc)}" alt="${esc(item.caption || 'Saved photo')}" loading="lazy" />
                  <div class="ml-tile-actions">
                    <button type="button" class="ml-tile-btn" data-gal-edit="1" data-gal-id="${esc(itemId)}" data-gal-idx="${entry.origIdx}" aria-label="Edit photo caption">
                      ${icon('edit', 13)}
                    </button>
                    <button type="button" class="ml-tile-btn danger" data-gal-del="1" data-gal-id="${esc(itemId)}" data-gal-idx="${entry.origIdx}" aria-label="Delete photo">
                      ${icon('trash', 13)}
                    </button>
                  </div>
                  ${item.caption ? '<div class="ml-tile-caption">' + esc(item.caption) + '</div>' : ''}
                </div>
              `;
            }).join('')}
          </div>
        `;

      container.innerHTML = `
        <div class="ml-tab-root">
          <input type="file" id="galleryFileInput" accept="image/*" multiple style="display:none" />
          <button type="button" class="ml-dashed-btn" id="galleryAddBtn">
            ${icon('camera', 18)} <span id="galleryAddLabel">+ Add Photo(s)</span>
          </button>
          ${gridHtml}
        </div>
      `;

      const root = container.querySelector('.ml-tab-root');
      const fileInput = root.querySelector('#galleryFileInput');
      const addBtn = root.querySelector('#galleryAddBtn');
      const addLabel = root.querySelector('#galleryAddLabel');

      addBtn.addEventListener('click', function () {
        if (!addBtn.disabled) fileInput.click();
      });

      fileInput.addEventListener('change', async function () {
        const files = Array.prototype.slice.call(fileInput.files || []);
        if (files.length === 0) return;

        addBtn.disabled = true;
        addLabel.textContent = files.length > 1
          ? 'Adding ' + files.length + ' photos...'
          : 'Adding photo...';

        const newItems = [];
        let failedCount = 0;
        const today = todayISO();

        for (let i = 0; i < files.length; i += 1) {
          try {
            const dataUrl = await Sacer.utils.compressImage(files[i], 900, 0.82);
            const safeUrl = safeImageSrc(dataUrl);
            if (!safeUrl) {
              failedCount += 1;
              continue;
            }
            newItems.push({
              id: uid(),
              dataUrl: safeUrl,
              caption: '',
              date: today
            });
          } catch (_err) {
            failedCount += 1;
          }
        }

        fileInput.value = '';
        addBtn.disabled = false;
        addLabel.textContent = '+ Add Photo(s)';

        if (newItems.length > 0) {
          person.gallery.unshift.apply(person.gallery, newItems);
          const msg = newItems.length === 1 ? 'Photo added' : newItems.length + ' photos added';
          await saveAndReload(
            person,
            ctx,
            Sacer.tabs.gallery.render,
            container,
            failedCount > 0 ? msg + ' (' + failedCount + ' skipped)' : msg
          );
        } else if (failedCount > 0) {
          toast('Could not add selected image(s)');
        }
      });

      root.addEventListener('click', async function (e) {
        const editBtn = e.target.closest('[data-gal-edit]');
        if (editBtn) {
          e.stopPropagation();
          const idx = findItemIndex(person.gallery, editBtn.getAttribute('data-gal-id'), Number(editBtn.getAttribute('data-gal-idx')));
          if (idx !== -1) {
            openPhotoDetailsSheet(person, person.gallery[idx], idx, ctx, container);
          }
          return;
        }

        const delBtn = e.target.closest('[data-gal-del]');
        if (delBtn) {
          e.stopPropagation();
          const idx = findItemIndex(person.gallery, delBtn.getAttribute('data-gal-id'), Number(delBtn.getAttribute('data-gal-idx')));
          if (idx === -1) return;
          const ok = await Sacer.ui.confirmDialog({
            title: 'Delete photo?',
            message: 'This photo will be removed from their gallery.',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            danger: true
          });
          if (!ok) return;
          person.gallery.splice(idx, 1);
          await saveAndReload(person, ctx, Sacer.tabs.gallery.render, container, 'Photo deleted');
          return;
        }

        const tile = e.target.closest('[data-gal-open]');
        if (tile) {
          const idx = findItemIndex(person.gallery, tile.getAttribute('data-gal-id'), Number(tile.getAttribute('data-gal-idx')));
          if (idx !== -1) {
            const item = person.gallery[idx];
            if (item && item.dataUrl && Sacer.ui && typeof Sacer.ui.openLightbox === 'function') {
              Sacer.ui.openLightbox(item.dataUrl, item.caption || '');
            }
          }
        }
      });
    }
  };
})();
