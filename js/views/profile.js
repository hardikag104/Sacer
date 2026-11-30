/* ==========================================================================
   Sacer — Person Profile Overlay & Wrapped 7-Tab Shell
   ========================================================================== */
(() => {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.views = Sacer.views || {};

  const TABS = [
    { id: 'memories',  label: 'Memories',  icon: 'sparkles' },
    { id: 'likes',     label: 'Likes',     icon: 'heart'    },
    { id: 'reactions', label: 'Reactions', icon: 'zap'      },
    { id: 'messages',  label: 'Messages',  icon: 'message'  },
    { id: 'numbers',   label: 'Numbers',   icon: 'hash'     },
    { id: 'gallery',   label: 'Photos',    icon: 'image'    },
    { id: 'notes',     label: 'Notes',     icon: 'note'     }
  ];

  const VALID_TABS = new Set(TABS.map((t) => t.id));

  let currentId = null;
  let currentPerson = null;
  let activeTab = 'memories';
  let openSequence = 0;
  let closeClearTimer = null;
  let circleSyncTimer = null;
  let escBound = false;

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

  function icon(name, size = 20, cls = '') {
    if (typeof Sacer.icon === 'function') {
      return Sacer.icon(name, size, cls);
    }
    const entry = Sacer.icons && Sacer.icons[name];
    if (typeof entry === 'function') return entry(size);
    if (typeof entry === 'string') {
      return size && size !== 20
        ? entry.replace(/width="[^"]*"/, `width="${size}"`).replace(/height="[^"]*"/, `height="${size}"`)
        : entry;
    }
    return '';
  }

  function isSafeImgSrc(src) {
    if (typeof src !== 'string') return false;
    const trimmed = src.trim();
    if (/^data:image\/(?!svg\+xml)[a-z0-9.+-]+;base64,/i.test(trimmed)) return true;
    return /^(blob:|\.?\/)/i.test(trimmed);
  }

  function getOverlay() {
    return document.getElementById('profileOverlay');
  }

  function ensureScopedStyles() {
    if (document.getElementById('sacer-profile-styles')) return;
    const style = document.createElement('style');
    style.id = 'sacer-profile-styles';
    style.textContent = `
      .pf-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .pf-back-btn {
        padding: 7px 13px 7px 10px;
        font-weight: 600;
        color: var(--text, #f5f3ff);
      }

      .pf-avatar-shell {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 2px;
      }

      .profile-hero .profile-avatar-lg {
        border-radius: 28px;
        padding: 3px;
      }

      .profile-hero .profile-avatar-lg img,
      .profile-hero .profile-avatar-lg .avatar-img,
      .profile-hero .profile-avatar-lg .avatar-initials {
        border-radius: 25px;
      }

      .profile-avatar-lg[aria-busy="true"] {
        opacity: 0.65;
        pointer-events: none;
      }

      .pf-avatar-cam {
        position: absolute;
        right: -3px;
        bottom: -3px;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: var(--glass-strong, rgba(30, 20, 58, 0.92));
        border: 1.5px solid var(--border-strong, rgba(196, 165, 255, 0.34));
        color: var(--text, #f5f3ff);
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        box-shadow: 0 4px 12px rgba(4, 2, 12, 0.35);
      }

      .pf-name {
        font-size: 1.32rem;
        font-weight: 750;
        letter-spacing: -0.01em;
        line-height: 1.25;
        color: var(--text, #f5f3ff);
        max-width: 100%;
        word-break: break-word;
      }

      .pf-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 11px;
        border-radius: 999px;
        font-size: 0.76rem;
        font-weight: 600;
        line-height: 1.25;
        border: 1px solid var(--border, rgba(196, 165, 255, 0.14));
        background: var(--glass-soft, rgba(255, 255, 255, 0.045));
        color: var(--text-sec, #c4b5fd);
      }

      .pf-badge-rel {
        background: rgba(157, 107, 255, 0.16);
        border-color: rgba(183, 148, 255, 0.28);
        color: var(--text, #f5f3ff);
      }

      .pf-badge-cat {
        color: var(--text-sec, #c4b5fd);
      }

      .pf-dates {
        margin-top: 2px;
      }

      .pf-badge-date {
        color: var(--text-sec, #c4b5fd);
      }

      .pf-badge-date.is-soon {
        background: rgba(232, 121, 249, 0.14);
        border-color: rgba(232, 121, 249, 0.34);
        color: var(--text, #f5d0fe);
      }

      .pf-badge-date.is-today {
        background: linear-gradient(135deg, var(--accent, #9d6bff), var(--pink, #e879f9));
        border-color: transparent;
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(232, 121, 249, 0.22);
      }

      .pf-phone-bar {
        display: inline-flex;
        align-items: stretch;
        max-width: 100%;
        margin-top: 4px;
        border-radius: 999px;
        background: var(--glass-soft, rgba(255, 255, 255, 0.05));
        border: 1px solid var(--border-strong, rgba(196, 165, 255, 0.28));
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 6px 18px rgba(4, 2, 12, 0.16);
        overflow: hidden;
      }

      .pf-phone-action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 15px;
        font-family: inherit;
        font-size: 0.8rem;
        font-weight: 650;
        line-height: 1.2;
        color: var(--text, #f5f3ff);
        background: transparent;
        border: none;
        text-decoration: none;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.18s ease, color 0.18s ease, transform 0.15s ease;
      }

      .pf-phone-call {
        color: var(--accent-bright, #b794ff);
      }

      .pf-phone-action:hover {
        background: rgba(157, 107, 255, 0.14);
      }

      .pf-phone-action:active {
        transform: scale(0.97);
      }

      .pf-phone-divider {
        width: 1px;
        align-self: stretch;
        background: var(--border, rgba(196, 165, 255, 0.2));
      }

      .pf-bio-card {
        padding: 13px 15px;
        margin-bottom: 14px;
      }

      .pf-bio-label {
        font-size: 0.68rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--accent-bright, #b794ff);
        margin-bottom: 5px;
      }

      .pf-bio-text {
        white-space: pre-wrap;
        word-break: break-word;
      }

      .pf-tab-grid {
        overflow: visible;
        max-width: 100%;
      }

      .pf-tab-pill {
        white-space: nowrap;
      }

      .pf-tab-count {
        opacity: 0.78;
        font-weight: 600;
      }

      .pf-tab-pill.active .pf-tab-count {
        opacity: 0.92;
      }

      @media (max-width: 460px) {
        .pf-tab-grid {
          gap: 4px;
          padding: 6px 5px;
        }
        .pf-tab-grid .pf-tab-pill {
          padding: 5px 7px;
          font-size: 0.7rem;
          gap: 3px;
        }
      }

      .pf-tab-enter {
        animation: pfTabFadeIn 0.2s var(--spring, ease);
      }

      @keyframes pfTabFadeIn {
        from {
          opacity: 0;
          transform: translateY(5px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .profile-avatar-lg:focus-visible,
      .pf-tab-pill:focus-visible,
      .pf-back-btn:focus-visible,
      .pf-phone-action:focus-visible {
        outline: 2px solid var(--accent-bright, #b794ff);
        outline-offset: 2px;
      }
    `;
    document.head.appendChild(style);
  }

  function flushActiveNotesBlur(overlay) {
    if (!overlay) return;
    const active = document.activeElement;
    if (active && overlay.contains(active) && active.matches('[data-notes-editor]')) {
      active.blur();
    }
  }

  function bindGlobalEsc() {
    if (escBound) return;
    escBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const overlay = getOverlay();
      if (!overlay || !overlay.classList.contains('open')) return;

      // Never dismiss the profile underneath an active dialog, lightbox, or bottom sheet
      if (document.getElementById('dialogBackdrop')?.classList.contains('open')) return;
      if (document.getElementById('lightbox')?.classList.contains('open')) return;
      if (document.getElementById('bottomSheet')?.classList.contains('open')) return;

      e.preventDefault();
      close();
    });
  }

  function buildAvatarMarkup(person) {
    if (isSafeImgSrc(person.photo)) {
      return `<img class="avatar-img" src="${esc(person.photo)}" alt="${esc(person.name)}" />`;
    }
    const initials = Sacer.utils?.initials
      ? Sacer.utils.initials(person.name)
      : (person.name || '?').slice(0, 2).toUpperCase();
    const gradient = Sacer.utils?.avatarGradient
      ? Sacer.utils.avatarGradient(person.name)
      : 'linear-gradient(135deg, #9d6bff, #e879f9)';
    return `<div class="avatar-initials" style="background:${esc(gradient)}">${esc(initials)}</div>`;
  }

  function buildCountdownPill(isoDate, iconName, labelPrefix) {
    if (!isoDate) return '';
    const days = Sacer.utils?.daysUntilAnnual ? Sacer.utils.daysUntilAnnual(isoDate) : null;
    const md = Sacer.utils?.fmtMonthDay ? Sacer.utils.fmtMonthDay(isoDate) : '';
    const full = Sacer.utils?.fmtDate ? Sacer.utils.fmtDate(isoDate) : isoDate;

    if (days === null) {
      if (!full) return '';
      return `
        <span class="pf-badge pf-badge-date" title="${esc(labelPrefix)}: ${esc(full)}">
          ${icon(iconName, 13)}
          <span>${esc(full)}</span>
        </span>
      `;
    }

    let stateCls = '';
    let text = '';
    if (days === 0) {
      stateCls = ' is-today';
      text = md ? `${md} · Today!` : 'Today!';
    } else if (days === 1) {
      stateCls = ' is-soon';
      text = md ? `${md} · Tomorrow` : 'Tomorrow';
    } else {
      if (days <= 7) stateCls = ' is-soon';
      text = md ? `${md} · in ${days}d` : `in ${days}d`;
    }

    return `
      <span class="pf-badge pf-badge-date${stateCls}" title="${esc(labelPrefix)}: ${esc(full || md)}">
        ${icon(iconName, 13)}
        <span>${esc(text)}</span>
      </span>
    `;
  }

  function renderHeroHtml(person) {
    const relation = (person.relation || '').trim();
    const category = (person.category || 'Friend').trim();
    const bdayPill = buildCountdownPill(person.birthday, 'cake', 'Birthday');
    const annivPill = buildCountdownPill(person.anniversary, 'ring', 'Anniversary');
    const bioText = (person.bio || '').trim();

    return `
      <input type="file" id="pfPhotoInput" accept="image/*" hidden />

      <div class="profile-hero">
        <div class="pf-avatar-shell">
          <div
            class="profile-avatar-lg"
            id="pfAvatarBtn"
            role="button"
            tabindex="0"
            aria-label="Tap to change profile photo"
            title="Tap to update photo"
          >
            ${buildAvatarMarkup(person)}
          </div>
          <span class="pf-avatar-cam" aria-hidden="true">${icon('camera', 14)}</span>
        </div>

        <h2 class="pf-name">${esc(person.name)}</h2>

        <div class="profile-badges">
          ${relation ? `<span class="pf-badge pf-badge-rel">${esc(relation)}</span>` : ''}
          <span class="pf-badge pf-badge-cat">${esc(category)}</span>
        </div>

        ${(bdayPill || annivPill) ? `
          <div class="profile-badges pf-dates">
            ${bdayPill}
            ${annivPill}
          </div>
        ` : ''}

        ${person.phone ? `
          <div class="pf-phone-bar" role="group" aria-label="Contact actions">
            <a
              href="tel:${esc(person.phone)}"
              class="pf-phone-action pf-phone-call"
              title="Call ${esc(person.phone)}"
              aria-label="Call ${esc(person.name)} at ${esc(person.phone)}"
            >
              ${icon('phone', 14)}
              <span>Call</span>
            </a>
            <span class="pf-phone-divider" aria-hidden="true"></span>
            <button
              type="button"
              class="pf-phone-action pf-phone-save"
              id="pfVcardBtn"
              aria-label="Save ${esc(person.name)} to contacts"
            >
              ${icon('download', 14)}
              <span>Save Contact</span>
            </button>
          </div>
        ` : ''}
      </div>

      ${bioText ? `
        <div class="glass-card pf-bio-card">
          <div class="pf-bio-label">About</div>
          <p class="profile-bio pf-bio-text">${esc(bioText)}</p>
        </div>
      ` : ''}
    `;
  }

  function getTabCount(person, tabId) {
    if (!person) return null;
    switch (tabId) {
      case 'memories':
        return Array.isArray(person.memories) ? person.memories.length : 0;
      case 'likes':
        return (Array.isArray(person.likes) ? person.likes.length : 0)
          + (Array.isArray(person.dislikes) ? person.dislikes.length : 0);
      case 'reactions':
        return Array.isArray(person.reactions) ? person.reactions.length : 0;
      case 'messages':
        return Array.isArray(person.messages) ? person.messages.length : 0;
      case 'numbers':
        return Array.isArray(person.numbers) ? person.numbers.length : 0;
      case 'gallery':
        return Array.isArray(person.gallery) ? person.gallery.length : 0;
      case 'notes':
      default:
        return null;
    }
  }

  function renderTabGridHtml(selectedTab, person = currentPerson) {
    return TABS.map((tab) => {
      const isActive = tab.id === selectedTab;
      const count = getTabCount(person, tab.id);
      const countHtml = count !== null && count > 0
        ? ` <span class="pf-tab-count">(${count})</span>`
        : '';
      return `
        <button
          type="button"
          class="pill pf-tab-pill${isActive ? ' active' : ''}"
          data-profile-tab="${esc(tab.id)}"
          role="tab"
          aria-selected="${isActive ? 'true' : 'false'}"
        >
          ${icon(tab.icon, 12)}
          <span>${esc(tab.label)}${countHtml}</span>
        </button>
      `;
    }).join('');
  }

  function wireHeroEvents(heroWrap) {
    if (!heroWrap) return;
    const avatarBtn = heroWrap.querySelector('#pfAvatarBtn');
    const photoInput = heroWrap.querySelector('#pfPhotoInput');
    const vcardBtn = heroWrap.querySelector('#pfVcardBtn');

    if (vcardBtn && currentPerson && currentPerson.phone) {
      vcardBtn.addEventListener('click', () => {
        try {
          const vcf = Sacer.utils.generateVCard(currentPerson);
          const safeName = (currentPerson.name || 'contact').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'contact';
          Sacer.utils.downloadFile(`${safeName}.vcf`, vcf, 'text/vcard;charset=utf-8');
          Sacer.utils.toast('Contact file downloaded — tap it to save to Contacts');
        } catch (_) {
          Sacer.utils.toast('Could not generate contact file');
        }
      });
    }

    if (!avatarBtn || !photoInput) return;

    const triggerPick = () => {
      flushActiveNotesBlur(getOverlay());
      photoInput.click();
    };

    avatarBtn.addEventListener('click', triggerPick);
    avatarBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerPick();
      }
    });

    photoInput.addEventListener('change', async () => {
      const file = photoInput.files && photoInput.files[0];
      photoInput.value = '';
      if (!file || !currentId) return;

      const targetId = currentId;
      avatarBtn.setAttribute('aria-busy', 'true');

      try {
        const dataUrl = await Sacer.utils.compressImage(file, 720, 0.84);
        const latest = (await Sacer.db.getPerson(targetId)) || currentPerson;
        if (!latest || currentId !== targetId) return;

        const updated = await Sacer.db.savePerson({
          ...latest,
          photo: dataUrl
        });
        if (currentId !== targetId) return;

        currentPerson = updated;
        heroWrap.innerHTML = renderHeroHtml(currentPerson);
        wireHeroEvents(heroWrap);

        Sacer.utils?.toast?.('Photo updated');
        Sacer.ui?.refreshActiveView?.();
      } catch (err) {
        Sacer.utils?.toast?.(err?.message || 'Could not update photo');
      } finally {
        const liveBtn = heroWrap.querySelector('#pfAvatarBtn');
        liveBtn?.removeAttribute('aria-busy');
      }
    });
  }

  function renderActiveTabContent(animate = false) {
    const overlay = getOverlay();
    const tabBodyEl = overlay?.querySelector('#profileTabBody');
    if (!tabBodyEl || !currentPerson) return;

    if (animate) {
      tabBodyEl.classList.remove('pf-tab-enter');
      void tabBodyEl.offsetWidth;
      tabBodyEl.classList.add('pf-tab-enter');
    } else {
      tabBodyEl.classList.remove('pf-tab-enter');
    }

    const tabModule = Sacer.tabs && Sacer.tabs[activeTab];
    if (tabModule && typeof tabModule.render === 'function') {
      tabModule.render(currentPerson, tabBodyEl, {
        reload: () => refresh()
      });
    } else {
      tabBodyEl.innerHTML = `
        <div class="empty-state">
          <h3>Section unavailable</h3>
          <p>Could not load ${esc(activeTab)} right now.</p>
        </div>
      `;
    }
  }

  function updateTabPills(overlay) {
    const grid = overlay?.querySelector('#profileTabGrid');
    if (!grid) return;
    grid.innerHTML = renderTabGridHtml(activeTab, currentPerson);
  }

  function wireShellEvents(overlay) {
    overlay.querySelector('#pfBackBtn')?.addEventListener('click', () => close());

    overlay.querySelector('#pfRemindBtn')?.addEventListener('click', () => {
      if (!currentPerson) return;
      Sacer.views?.reminders?.openAddReminder?.(currentPerson.id);
    });

    overlay.querySelector('#pfEditBtn')?.addEventListener('click', () => {
      if (!currentPerson) return;
      flushActiveNotesBlur(overlay);
      Sacer.views?.circle?.openAddPerson?.(currentPerson, {
        onSaved: () => refresh()
      });
    });

    overlay.querySelector('#pfDeleteBtn')?.addEventListener('click', async () => {
      if (!currentPerson) return;
      const personToDelete = currentPerson;
      const firstName = (personToDelete.name || 'this person').split(/\s+/)[0];

      const confirmed = await Sacer.ui.confirmDialog({
        title: `Remove ${personToDelete.name}?`,
        message: `Everything saved for ${firstName} — memories, reactions, photos, and linked reminders — will be permanently removed.`,
        confirmText: 'Remove',
        cancelText: 'Cancel',
        danger: true
      });
      if (!confirmed) return;

      try {
        await Sacer.db.deletePerson(personToDelete.id);
        close();
        Sacer.utils?.toast?.(`${personToDelete.name} removed from Circle`);
        await Sacer.ui?.refreshActiveView?.();
      } catch (err) {
        Sacer.utils?.toast?.('Could not remove person');
      }
    });

    const tabGrid = overlay.querySelector('#profileTabGrid');
    tabGrid?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-profile-tab]');
      if (!btn) return;
      const nextTab = btn.dataset.profileTab;
      if (!nextTab || !VALID_TABS.has(nextTab) || nextTab === activeTab) return;

      flushActiveNotesBlur(overlay);
      activeTab = nextTab;
      updateTabPills(overlay);
      renderActiveTabContent(true);
    });
  }

  function renderProfileShell(overlay) {
    overlay.innerHTML = `
      <div class="profile-topbar" id="profileTopbar">
        <button type="button" class="pill pf-back-btn" id="pfBackBtn" aria-label="Back to Circle">
          ${icon('back', 16)}
          <span>Circle</span>
        </button>

        <div class="pf-actions">
          <button type="button" class="icon-btn" id="pfRemindBtn" title="Add reminder" aria-label="Add reminder">
            ${icon('bell')}
          </button>
          <button type="button" class="icon-btn" id="pfEditBtn" title="Edit profile" aria-label="Edit profile">
            ${icon('edit')}
          </button>
          <button type="button" class="icon-btn danger" id="pfDeleteBtn" title="Remove from Circle" aria-label="Remove from Circle">
            ${icon('trash')}
          </button>
        </div>
      </div>

      <section id="profileHeroWrap">
        ${renderHeroHtml(currentPerson)}
      </section>

      <nav class="tab-grid pf-tab-grid no-scrollbar" id="profileTabGrid" role="tablist" aria-label="Profile sections">
        ${renderTabGridHtml(activeTab)}
      </nav>

      <section id="profileTabBody" class="profile-tab-body" role="tabpanel"></section>
    `;

    wireShellEvents(overlay);
    wireHeroEvents(overlay.querySelector('#profileHeroWrap'));
    renderActiveTabContent(false);
  }

  async function open(personId, tabName = 'memories') {
    const overlay = getOverlay();
    if (!overlay || !personId) return;

    ensureScopedStyles();
    bindGlobalEsc();

    clearTimeout(closeClearTimer);
    clearTimeout(circleSyncTimer);

    const seq = ++openSequence;
    let person = null;
    try {
      person = await Sacer.db.getPerson(personId);
    } catch (_) {
      person = null;
    }

    if (seq !== openSequence) return;
    if (!person) {
      Sacer.utils?.toast?.('Person not found');
      return;
    }

    currentId = person.id;
    currentPerson = person;
    activeTab = VALID_TABS.has(tabName) ? tabName : 'memories';

    const wasAlreadyOpen = overlay.classList.contains('open');
    renderProfileShell(overlay);

    overlay.scrollTop = 0;
    overlay.setAttribute('aria-hidden', 'false');
    document.documentElement.style.overflow = 'hidden';

    if (!wasAlreadyOpen) {
      requestAnimationFrame(() => {
        if (seq !== openSequence) return;
        overlay.classList.add('open');
      });
    }
  }

  function close() {
    const overlay = getOverlay();
    openSequence += 1;
    clearTimeout(closeClearTimer);
    clearTimeout(circleSyncTimer);

    if (!overlay) {
      currentId = null;
      currentPerson = null;
      document.documentElement.style.overflow = '';
      return;
    }

    const wasOpen = overlay.classList.contains('open');
    flushActiveNotesBlur(overlay);

    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.documentElement.style.overflow = '';

    currentId = null;
    currentPerson = null;

    if (wasOpen) {
      closeClearTimer = setTimeout(() => {
        if (!overlay.classList.contains('open')) {
          overlay.innerHTML = '';
        }
      }, 360);

      // Gently sync Circle meta counts (e.g. after inline Notes or Numbers counter edits)
      circleSyncTimer = setTimeout(() => {
        if (!overlay.classList.contains('open') && Sacer.ui?.currentView === 'circle') {
          Sacer.ui?.refreshActiveView?.();
        }
      }, 120);
    }
  }

  async function refresh() {
    const overlay = getOverlay();
    if (!overlay || !currentId) return;

    const targetId = currentId;
    const prevScroll = overlay.scrollTop;

    let person = null;
    try {
      person = await Sacer.db.getPerson(targetId);
    } catch (_) {
      person = null;
    }

    if (currentId !== targetId) return;
    if (!person) {
      close();
      await Sacer.ui?.refreshActiveView?.();
      return;
    }

    currentPerson = person;

    const heroWrap = overlay.querySelector('#profileHeroWrap');
    if (heroWrap) {
      heroWrap.innerHTML = renderHeroHtml(currentPerson);
      wireHeroEvents(heroWrap);
    }

    updateTabPills(overlay);
    renderActiveTabContent(false);
    overlay.scrollTop = prevScroll;

    if (typeof Sacer.ui?.refreshActiveView === 'function') {
      Sacer.ui.refreshActiveView();
    } else {
      Sacer.ui?.updateReminderBadge?.();
    }
  }

  Sacer.views.profile = {
    open,
    close,
    refresh
  };
})();
