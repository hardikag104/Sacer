/* ==========================================================================
   Sacer — Circle Home View & Add/Edit Person Sheet
   ========================================================================== */
(() => {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.views = Sacer.views || {};

  const DEFAULT_GROUPS = ['Friend', 'Family', 'Partner', 'Work', 'Other'];

  let searchQuery = '';
  let activeCategory = 'All';
  let cachedPeople = [];
  let cachedReminders = [];
  let cachedUpcoming = [];
  let cachedGroups = [...DEFAULT_GROUPS];
  let isEditingGroups = false;
  let currentContainer = null;
  let renderSeq = 0;

  function esc(str) {
    return Sacer.utils && typeof Sacer.utils.esc === 'function'
      ? Sacer.utils.esc(str)
      : String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
  }

  function icon(name, cls = '') {
    if (typeof Sacer.icon === 'function') return Sacer.icon(name, cls);
    const raw = Sacer.icons && Sacer.icons[name];
    return typeof raw === 'function' ? raw() : (raw || '');
  }

  function isSafeImgSrc(src) {
    if (typeof src !== 'string') return false;
    const trimmed = src.trim();
    return (
      /^data:image\/(?!svg\+xml)[a-z0-9.+-]+;base64,/i.test(trimmed) ||
      /^(blob:|\.?\/)/i.test(trimmed)
    );
  }

  function formatUrgencyText(daysLeft) {
    if (daysLeft < 0) {
      const overdue = Math.abs(daysLeft);
      return overdue === 1 ? '1d overdue' : `${overdue}d overdue`;
    }
    if (daysLeft === 0) return 'Today';
    if (daysLeft === 1) return 'Tomorrow';
    return `in ${daysLeft} days`;
  }

  function getPersonNameForBanner(item) {
    if (item.personName) return item.personName;
    if (item.personId) {
      const found = cachedPeople.find((p) => p.id === item.personId);
      if (found && found.name) return found.name;
    }
    return '';
  }

  function formatBannerItem(item) {
    const iconName =
      item.kind === 'birthday' ? 'cake' :
      item.kind === 'anniversary' ? 'ring' : 'bell';
    const timing = formatUrgencyText(item.daysLeft);
    const personName = getPersonNameForBanner(item);

    let headline = '';
    if (item.kind === 'birthday') {
      headline = personName ? `Birthday Soon · ${personName}` : 'Birthday Soon';
    } else if (item.kind === 'anniversary') {
      headline = personName ? `Anniversary Soon · ${personName}` : 'Anniversary Soon';
    } else {
      headline = String(item.title || 'Upcoming Reminder');
    }

    headline = headline.replace(/\bPartner\b/gi, '').replace(/\s{2,}/g, ' ').trim();
    return { iconName, headline, timing };
  }

  function getCardBadge(person) {
    const urgentFromUpcoming = cachedUpcoming.filter(
      (item) => !item.done && item.personId === person.id && item.daysLeft <= 7
    );

    let best = null;
    if (urgentFromUpcoming.length > 0) {
      urgentFromUpcoming.sort((a, b) => a.daysLeft - b.daysLeft);
      best = urgentFromUpcoming[0];
    } else if (Sacer.utils && typeof Sacer.utils.daysUntilAnnual === 'function') {
      const bDays = Sacer.utils.daysUntilAnnual(person.birthday);
      const aDays = Sacer.utils.daysUntilAnnual(person.anniversary);
      if (bDays !== null && bDays <= 7) {
        best = { kind: 'birthday', daysLeft: bDays };
      }
      if (aDays !== null && aDays <= 7 && (!best || aDays < best.daysLeft)) {
        best = { kind: 'anniversary', daysLeft: aDays };
      }
    }

    if (!best) return '';

    const iconName =
      best.kind === 'birthday' ? 'cake' :
      best.kind === 'anniversary' ? 'ring' : 'bell';
    const label =
      best.daysLeft < 0 ? 'Due' :
      best.daysLeft === 0 ? 'Today' : `${best.daysLeft}d`;

    return `<span class="bday-pill">${icon(iconName)}${esc(label)}</span>`;
  }

  async function loadGroups() {
    try {
      if (Sacer.db && typeof Sacer.db.getGroups === 'function') {
        const groups = await Sacer.db.getGroups();
        if (Array.isArray(groups)) {
          cachedGroups = Array.from(new Set(groups.map((g) => String(g || '').trim()).filter(Boolean)));
          return cachedGroups;
        }
      } else if (Sacer.db && typeof Sacer.db.getMeta === 'function') {
        const groups = await Sacer.db.getMeta('groups', null);
        if (Array.isArray(groups)) {
          cachedGroups = Array.from(new Set(groups.map((g) => String(g || '').trim()).filter(Boolean)));
          return cachedGroups;
        }
      }
    } catch (_err) {
      // fallback to defaults below
    }
    cachedGroups = [...DEFAULT_GROUPS];
    return cachedGroups;
  }

  async function persistGroups(groups) {
    const cleaned = Array.from(
      new Set((Array.isArray(groups) ? groups : []).map((g) => String(g || '').trim()).filter(Boolean))
    );
    cachedGroups = cleaned;
    if (Sacer.db && typeof Sacer.db.saveGroups === 'function') {
      await Sacer.db.saveGroups(cleaned);
    } else if (Sacer.db && typeof Sacer.db.setMeta === 'function') {
      await Sacer.db.setMeta('groups', cleaned);
    }
    return cachedGroups;
  }

  function getFilteredPeople() {
    const q = searchQuery.trim().toLowerCase();
    return cachedPeople.filter((p) => {
      const cat = p.category || 'Friend';
      if (activeCategory !== 'All' && cat !== activeCategory) return false;
      if (!q) return true;
      const hay = [p.name, p.relation, cat, p.bio]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  function buildAvatarMarkup(name, photo) {
    if (isSafeImgSrc(photo)) {
      return `<img class="avatar-img" src="${esc(photo)}" alt="${esc(name)}" loading="lazy" />`;
    }
    const initials = Sacer.utils?.initials ? Sacer.utils.initials(name) : (name || '?').slice(0, 2).toUpperCase();
    const gradient = Sacer.utils?.avatarGradient
      ? Sacer.utils.avatarGradient(name)
      : 'linear-gradient(135deg, #9d6bff, #e879f9)';
    return `<div class="avatar-initials" style="background:${esc(gradient)}">${esc(initials)}</div>`;
  }

  function renderGrid() {
    if (!currentContainer) return;
    const gridWrap = currentContainer.querySelector('#circleGridWrap');
    if (!gridWrap) return;

    if (cachedPeople.length === 0) {
      gridWrap.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${icon('circle')}</div>
          <h3>Your circle is quiet</h3>
          <p>Save memories, likes, reactions, important numbers, and quiet notes for the people who matter — 100% offline.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" id="circleEmptyAddBtn">
              ${icon('plus')}
              <span>Add Someone</span>
            </button>
            <button type="button" class="btn btn-ghost" id="circleLoadSampleBtn">
              ${icon('sparkles')}
              <span>Load Sample Circle</span>
            </button>
          </div>
        </div>
      `;

      const addBtn = gridWrap.querySelector('#circleEmptyAddBtn');
      const sampleBtn = gridWrap.querySelector('#circleLoadSampleBtn');

      if (addBtn) {
        addBtn.addEventListener('click', () => openAddPerson());
      }
      if (sampleBtn) {
        sampleBtn.addEventListener('click', async () => {
          sampleBtn.disabled = true;
          try {
            if (typeof Sacer.db?.seedDemoData === 'function') {
              await Sacer.db.seedDemoData();
              await Sacer.ui?.refreshActiveView?.();
              Sacer.utils?.toast?.('Sample circle loaded');
            }
          } catch (_err) {
            sampleBtn.disabled = false;
            Sacer.utils?.toast?.('Could not load sample circle');
          }
        });
      }
      return;
    }

    const filtered = getFilteredPeople();
    if (filtered.length === 0) {
      gridWrap.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${icon('search')}</div>
          <h3>No match for your filter</h3>
          <p>${searchQuery.trim()
            ? `No one matched "${esc(searchQuery.trim())}"${activeCategory !== 'All' ? ` in ${esc(activeCategory)}` : ''}.`
            : `No one in ${esc(activeCategory)} yet.`}</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-ghost" id="circleResetFilterBtn">
              Reset Filters
            </button>
          </div>
        </div>
      `;

      const resetBtn = gridWrap.querySelector('#circleResetFilterBtn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          searchQuery = '';
          activeCategory = 'All';
          const input = currentContainer.querySelector('#circleSearchInput');
          const clearBtn = currentContainer.querySelector('#circleSearchClear');
          if (input) input.value = '';
          if (clearBtn) clearBtn.hidden = true;
          renderPillsBar(currentContainer);
          renderGrid();
        });
      }
      return;
    }

    gridWrap.innerHTML = `
      <div class="bento-grid">
        ${filtered.map((p) => {
          const badge = getCardBadge(p) || `<span class="bday-pill">${esc(p.category || 'Friend')}</span>`;
          const subtitle = p.relation || p.category || 'Friend';
          return `
            <div class="person-card" role="button" tabindex="0" data-person-id="${esc(p.id)}">
              <div class="person-card-top">
                <div class="avatar-ring">
                  ${buildAvatarMarkup(p.name, p.photo)}
                </div>
                ${badge}
              </div>
              <div class="person-card-info">
                <div class="person-name">${esc(p.name)}</div>
                <div class="person-relation">${esc(subtitle)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    const bento = gridWrap.querySelector('.bento-grid');
    if (bento) {
      bento.addEventListener('click', (e) => {
        const card = e.target.closest('.person-card[data-person-id]');
        if (!card) return;
        Sacer.views.profile?.open?.(card.dataset.personId);
      });
      bento.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const card = e.target.closest('.person-card[data-person-id]');
        if (!card) return;
        e.preventDefault();
        Sacer.views.profile?.open?.(card.dataset.personId);
      });
    }
  }

  function renderUpcomingBannerHtml() {
    if (!cachedUpcoming.length) return '';
    const top = cachedUpcoming[0];
    const { iconName, headline, timing } = formatBannerItem(top);
    const person = top.personId ? cachedPeople.find((p) => p.id === top.personId) : null;
    const eyebrow =
      top.kind === 'birthday' ? 'Birthday Soon' :
      top.kind === 'anniversary' ? 'Anniversary Soon' : 'Upcoming Reminder';
    const latestMem = person && Array.isArray(person.memories) && person.memories[0]?.text
      ? `"${person.memories[0].text}"`
      : (person?.bio || headline);

    return `
      <div class="reminder-banner" id="circleUpcomingBanner" role="button" tabindex="0"
           data-person-id="${esc(top.personId || '')}">
        <div class="spotlight-head">
          <span class="spotlight-eyebrow">${esc(eyebrow)}</span>
          <span class="spotlight-when">${esc(timing)}</span>
        </div>
        <div class="spotlight-body">
          ${person
            ? `<div class="spotlight-avatar">${buildAvatarMarkup(person.name, person.photo)}</div>`
            : `<div class="reminder-banner-icon">${icon(iconName)}</div>`}
          <div class="spotlight-info">
            <div class="spotlight-name">${esc(person ? person.name : headline)}</div>
            <div class="spotlight-quote">${esc(latestMem)}</div>
          </div>
          <span class="reminder-banner-arrow">${icon('chevronRight')}</span>
        </div>
      </div>
    `;
  }

  function buildFilterPillsHtml() {
    const allActive = activeCategory === 'All';
    const allPill = `
      <button
        type="button"
        class="pill${allActive ? ' active' : ''}"
        data-category="All"
        aria-pressed="${allActive ? 'true' : 'false'}"
      >All</button>
    `;

    const groupPills = cachedGroups.map((cat) => {
      if (isEditingGroups) {
        return `
          <button
            type="button"
            class="pill"
            data-remove-group="${esc(cat)}"
            aria-label="Remove group ${esc(cat)}"
          >${esc(cat)} ×</button>
        `;
      }
      const active = cat === activeCategory;
      return `
        <button
          type="button"
          class="pill${active ? ' active' : ''}"
          data-category="${esc(cat)}"
          aria-pressed="${active ? 'true' : 'false'}"
        >${esc(cat)}</button>
      `;
    }).join('');

    const addPill = `
      <button
        type="button"
        class="pill"
        id="circleAddGroupPill"
        data-action="add-group"
        aria-label="Add custom group"
      >+ Group</button>
    `;

    const editPill = `
      <button
        type="button"
        class="pill${isEditingGroups ? ' active' : ''}"
        id="circleEditGroupsPill"
        data-action="edit-groups"
        aria-pressed="${isEditingGroups ? 'true' : 'false'}"
      >${isEditingGroups ? 'Done' : 'Edit'}</button>
    `;

    return `${allPill}${groupPills}${addPill}${editPill}`;
  }

  function renderPillsBar(container = currentContainer) {
    if (!container) return;
    const pillsBar = container.querySelector('.filter-pills');
    if (pillsBar) {
      pillsBar.innerHTML = buildFilterPillsHtml();
    }
  }

  function openAddGroupSheet() {
    if (!Sacer.ui || typeof Sacer.ui.openSheet !== 'function') return;

    const html = `
      <form id="addGroupForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="newGroupNameInput">Group Name *</label>
          <input
            type="text"
            id="newGroupNameInput"
            class="form-control"
            placeholder="e.g. College, Gym, Neighbors"
            maxlength="30"
            required
          />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn btn-ghost" id="addGroupCancelBtn">Cancel</button>
          <button type="submit" class="btn btn-primary" id="addGroupSaveBtn">
            ${icon('plus')}
            <span>Add Group</span>
          </button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: 'New Group',
      onReady: (bodyEl) => {
        const form = bodyEl.querySelector('#addGroupForm');
        const input = bodyEl.querySelector('#newGroupNameInput');
        const cancelBtn = bodyEl.querySelector('#addGroupCancelBtn');
        const saveBtn = bodyEl.querySelector('#addGroupSaveBtn');

        cancelBtn?.addEventListener('click', () => Sacer.ui.closeSheet());

        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = (input?.value || '').trim();
          if (!name) {
            Sacer.utils?.toast?.('Please enter a group name');
            input?.focus();
            return;
          }
          const lower = name.toLowerCase();
          if (lower === 'all' || cachedGroups.some((g) => g.toLowerCase() === lower)) {
            Sacer.utils?.toast?.('That group already exists');
            input?.focus();
            return;
          }

          if (saveBtn) saveBtn.disabled = true;
          try {
            await persistGroups([...cachedGroups, name]);
            Sacer.ui.closeSheet();
            renderPillsBar(currentContainer);
            Sacer.utils?.toast?.(`Group "${name}" added`);
          } catch (_err) {
            if (saveBtn) saveBtn.disabled = false;
            Sacer.utils?.toast?.('Could not save group');
          }
        });

        requestAnimationFrame(() => input?.focus());
      },
    });
  }

  async function render(container) {
    if (!container) return;
    currentContainer = container;
    const seq = ++renderSeq;

    const [people, reminders, groups] = await Promise.all([
      Sacer.db.getAllPeople(),
      Sacer.db.getAllReminders(),
      loadGroups(),
    ]);

    if (seq !== renderSeq) return;

    cachedPeople = Array.isArray(people) ? people : [];
    cachedReminders = Array.isArray(reminders) ? reminders : [];
    if (activeCategory !== 'All' && !groups.includes(activeCategory)) {
      activeCategory = 'All';
    }
    cachedUpcoming =
      Sacer.views.reminders && typeof Sacer.views.reminders.getUpcomingItems === 'function'
        ? Sacer.views.reminders.getUpcomingItems(cachedPeople, cachedReminders, 14) || []
        : [];

    if (cachedPeople.length === 0) {
      searchQuery = '';
      activeCategory = 'All';
      isEditingGroups = false;
    }

    const controlsHtml = cachedPeople.length > 0
      ? `
        <div class="circle-controls">
          <div class="search-wrap">
            <span class="search-icon" aria-hidden="true">${icon('search')}</span>
            <input
              type="search"
              id="circleSearchInput"
              class="search-input"
              placeholder="Search people, relations..."
              value="${esc(searchQuery)}"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
              aria-label="Search your circle"
            />
            <button
              type="button"
              id="circleSearchClear"
              class="search-clear"
              aria-label="Clear search"
              ${searchQuery ? '' : 'hidden'}
            >${icon('close')}</button>
          </div>

          <div class="filter-pills no-scrollbar" role="tablist" aria-label="Filter by category">
            ${buildFilterPillsHtml()}
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      ${renderUpcomingBannerHtml()}
      ${controlsHtml}
      <div id="circleGridWrap"></div>
    `;

    // Wire upcoming banner
    const banner = container.querySelector('#circleUpcomingBanner');
    if (banner) {
      const openBannerTarget = () => {
        const personId = banner.dataset.personId;
        if (personId) {
          Sacer.views.profile?.open?.(personId);
        } else {
          Sacer.ui?.navigate?.('reminders');
        }
      };
      banner.addEventListener('click', (e) => {
        if (e.target.closest('#circleBannerMoreBtn')) {
          e.stopPropagation();
          Sacer.ui?.navigate?.('reminders');
          return;
        }
        openBannerTarget();
      });
      banner.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        openBannerTarget();
      });
    }

    // Wire live search WITHOUT re-rendering the input
    const searchInput = container.querySelector('#circleSearchInput');
    const clearBtn = container.querySelector('#circleSearchClear');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value;
        if (clearBtn) clearBtn.hidden = !searchQuery;
        renderGrid();
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && searchInput.value) {
          e.stopPropagation();
          searchQuery = '';
          searchInput.value = '';
          if (clearBtn) clearBtn.hidden = true;
          renderGrid();
        }
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        searchQuery = '';
        if (searchInput) {
          searchInput.value = '';
          searchInput.focus();
        }
        clearBtn.hidden = true;
        renderGrid();
      });
    }

    // Wire category pills & group management (updates #circleGridWrap / pills only)
    const pillsBar = container.querySelector('.filter-pills');
    if (pillsBar) {
      pillsBar.addEventListener('click', async (e) => {
        const addBtn = e.target.closest('[data-action="add-group"]');
        if (addBtn) {
          openAddGroupSheet();
          return;
        }

        const editBtn = e.target.closest('[data-action="edit-groups"]');
        if (editBtn) {
          isEditingGroups = !isEditingGroups;
          renderPillsBar(container);
          return;
        }

        const removePill = e.target.closest('.pill[data-remove-group]');
        if (removePill) {
          const groupName = removePill.dataset.removeGroup;
          if (!groupName) return;
          const confirmed = await Sacer.ui.confirmDialog({
            title: 'Remove Group',
            message: `Remove "${groupName}" from groups? People in this group will keep their profile.`,
            confirmText: 'Remove',
            danger: true,
          });
          if (!confirmed) return;
          try {
            const nextGroups = cachedGroups.filter((g) => g !== groupName);
            await persistGroups(nextGroups);
            if (activeCategory === groupName) {
              activeCategory = 'All';
            }
            renderPillsBar(container);
            renderGrid();
            Sacer.utils?.toast?.(`Removed "${groupName}"`);
          } catch (_err) {
            Sacer.utils?.toast?.('Could not remove group');
          }
          return;
        }

        const pill = e.target.closest('.pill[data-category]');
        if (!pill) return;
        const nextCat = pill.dataset.category || 'All';
        if (nextCat === activeCategory) return;
        activeCategory = nextCat;
        renderPillsBar(container);
        renderGrid();
      });
    }

    renderGrid();
  }

  async function openAddPerson(existingPerson = null, opts = {}) {
    await loadGroups();
    const isEdit = Boolean(existingPerson && existingPerson.id);
    const title = isEdit ? 'Edit Profile' : 'Add to Circle';

    const baseGroups = cachedGroups.length > 0 ? [...cachedGroups] : [...DEFAULT_GROUPS];
    const existingCat = isEdit && existingPerson.category ? String(existingPerson.category).trim() : '';
    const groupOptions = existingCat && !baseGroups.includes(existingCat)
      ? [...baseGroups, existingCat]
      : baseGroups;

    let currentPhoto = isEdit && isSafeImgSrc(existingPerson.photo) ? existingPerson.photo : '';
    const initialName = isEdit ? (existingPerson.name || '') : '';
    const initialCat = existingCat || (groupOptions.includes('Friend') ? 'Friend' : groupOptions[0] || 'Friend');

    const html = `
      <form id="personForm" novalidate>
        <div class="avatar-picker-wrap">
          <div
            class="avatar-ring avatar-picker-preview"
            id="personPhotoPreview"
            role="button"
            tabindex="0"
            aria-label="Choose profile photo"
            style="cursor:pointer;"
          >
            ${buildAvatarMarkup(initialName || '?', currentPhoto)}
          </div>
          <input type="file" id="personPhotoInput" accept="image/*" hidden style="display:none;" />
          <div class="avatar-picker-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="personPhotoPickBtn">
              ${icon('camera')}
              <span id="personPhotoPickLabel">${currentPhoto ? 'Change Photo' : 'Add Photo'}</span>
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              id="personPhotoRemoveBtn"
              ${currentPhoto ? '' : 'hidden style="display:none;"'}
            >
              ${icon('trash')}
              <span>Remove</span>
            </button>
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="personNameInput">Name *</label>
          <input
            type="text"
            id="personNameInput"
            class="form-control"
            placeholder="e.g. Anmol Sharma"
            maxlength="80"
            value="${esc(initialName)}"
            required
          />
        </div>

        <div class="row-2">
          <div class="form-field">
            <label class="form-label" for="personRelationInput">Relation</label>
            <input
              type="text"
              id="personRelationInput"
              class="form-control"
              placeholder="e.g. Best Friend, Mom"
              maxlength="60"
              value="${esc(isEdit ? (existingPerson.relation || '') : '')}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="personCategoryInput">Category</label>
            <select id="personCategoryInput" class="form-control">
              ${groupOptions.map((cat) => `
                <option value="${esc(cat)}"${cat === initialCat ? ' selected' : ''}>${esc(cat)}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="row-2">
          <div class="form-field">
            <label class="form-label" for="personBirthdayInput">Birthday</label>
            <input
              type="date"
              id="personBirthdayInput"
              class="form-control"
              value="${esc(isEdit ? (existingPerson.birthday || '') : '')}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="personAnniversaryInput">Anniversary</label>
            <input
              type="date"
              id="personAnniversaryInput"
              class="form-control"
              value="${esc(isEdit ? (existingPerson.anniversary || '') : '')}"
            />
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="personPhoneInput">Phone Number</label>
          <input
            type="tel"
            id="personPhoneInput"
            class="form-control"
            placeholder="e.g. +91 98765 43210"
            maxlength="20"
            value="${esc(isEdit ? (existingPerson.phone || '') : '')}"
          />
        </div>

        <div class="form-field">
          <label class="form-label" for="personBioInput">About / First impression</label>
          <textarea
            id="personBioInput"
            class="form-control"
            rows="3"
            placeholder="How you met, what stands out about them..."
          >${esc(isEdit ? (existingPerson.bio || '') : '')}</textarea>
        </div>

        <div class="sheet-actions">
          <button type="button" class="btn btn-ghost" id="personCancelBtn">Cancel</button>
          <button type="submit" class="btn btn-primary" id="personSaveBtn">
            ${icon('check')}
            <span>${isEdit ? 'Save Changes' : 'Add to Circle'}</span>
          </button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title,
      onReady: (bodyEl) => {
        const form = bodyEl.querySelector('#personForm');
        const preview = bodyEl.querySelector('#personPhotoPreview');
        const fileInput = bodyEl.querySelector('#personPhotoInput');
        const pickBtn = bodyEl.querySelector('#personPhotoPickBtn');
        const pickLabel = bodyEl.querySelector('#personPhotoPickLabel');
        const removeBtn = bodyEl.querySelector('#personPhotoRemoveBtn');
        const nameInput = bodyEl.querySelector('#personNameInput');
        const relationInput = bodyEl.querySelector('#personRelationInput');
        const categoryInput = bodyEl.querySelector('#personCategoryInput');
        const birthdayInput = bodyEl.querySelector('#personBirthdayInput');
        const anniversaryInput = bodyEl.querySelector('#personAnniversaryInput');
        const bioInput = bodyEl.querySelector('#personBioInput');
        const phoneInput = bodyEl.querySelector('#personPhoneInput');
        const cancelBtn = bodyEl.querySelector('#personCancelBtn');
        const saveBtn = bodyEl.querySelector('#personSaveBtn');

        const refreshPreview = () => {
          const liveName = nameInput.value.trim() || '?';
          preview.innerHTML = buildAvatarMarkup(liveName, currentPhoto);
          if (pickLabel) {
            pickLabel.textContent = currentPhoto ? 'Change Photo' : 'Add Photo';
          }
          if (removeBtn) {
            removeBtn.hidden = !currentPhoto;
            removeBtn.style.display = currentPhoto ? '' : 'none';
          }
        };

        const openPicker = () => fileInput?.click();

        preview?.addEventListener('click', openPicker);
        preview?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPicker();
          }
        });
        pickBtn?.addEventListener('click', openPicker);

        removeBtn?.addEventListener('click', () => {
          currentPhoto = '';
          refreshPreview();
        });

        fileInput?.addEventListener('change', async () => {
          const file = fileInput.files && fileInput.files[0];
          fileInput.value = '';
          if (!file) return;
          try {
            if (pickBtn) pickBtn.disabled = true;
            const dataUrl = await Sacer.utils.compressImage(file, 720, 0.82);
            currentPhoto = dataUrl;
            refreshPreview();
          } catch (err) {
            Sacer.utils?.toast?.(err?.message || 'Could not process image');
          } finally {
            if (pickBtn) pickBtn.disabled = false;
          }
        });

        nameInput?.addEventListener('input', () => {
          if (!currentPhoto) refreshPreview();
        });

        cancelBtn?.addEventListener('click', () => Sacer.ui.closeSheet());

        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = nameInput.value.trim();
          if (!name) {
            Sacer.utils?.toast?.('Please enter their name');
            nameInput.focus();
            return;
          }

          if (saveBtn) saveBtn.disabled = true;
          try {
            const base = isEdit
              ? { ...existingPerson }
              : {
                  id: Sacer.utils.uid(),
                  createdAt: Date.now(),
                  memories: [],
                  likes: [],
                  dislikes: [],
                  reactions: [],
                  messages: [],
                  numbers: [],
                  gallery: [],
                  notes: '',
                };

            const personToSave = {
              ...base,
              name,
              relation: relationInput.value.trim(),
              category: groupOptions.includes(categoryInput.value) ? categoryInput.value : (categoryInput.value || initialCat),
              birthday: birthdayInput.value || '',
              anniversary: anniversaryInput.value || '',
              bio: bioInput.value.trim(),
              photo: currentPhoto || null,
              phone: phoneInput ? phoneInput.value.trim() : (existingPerson?.phone || ''),
            };

            const saved = await Sacer.db.savePerson(personToSave);
            // If phone number entered and new person, offer vCard download
            if (!isEdit && saved.phone) {
              try {
                const vcf = Sacer.utils.generateVCard(saved);
                Sacer.utils.downloadFile(`${saved.name}.vcf`, vcf, 'text/vcard;charset=utf-8');
              } catch (_) {}
            }
            if (!isEdit) {
              if (searchQuery) searchQuery = '';
              if (activeCategory !== 'All' && saved.category !== activeCategory) {
                activeCategory = 'All';
              }
            }

            Sacer.ui.closeSheet();
            await Sacer.ui?.updateReminderBadge?.();

            if (typeof opts?.onSaved === 'function') {
              await opts.onSaved(saved);
            } else if (
              isEdit &&
              document.getElementById('profileOverlay')?.classList.contains('open')
            ) {
              await Sacer.views.profile?.refresh?.();
            }

            await Sacer.ui?.refreshActiveView?.();
            Sacer.utils?.toast?.(isEdit ? 'Profile updated' : `${saved.name} added to Circle`);
          } catch (_err) {
            if (saveBtn) saveBtn.disabled = false;
            Sacer.utils?.toast?.('Could not save person');
          }
        });

        if (!isEdit && nameInput) {
          requestAnimationFrame(() => nameInput.focus());
        }
      },
    });
  }

  Sacer.views.circle = {
    render,
    openAddPerson,
  };
})();
