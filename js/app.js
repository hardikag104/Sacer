(function () {
  'use strict';

  window.Sacer = window.Sacer || {};

  const VALID_VIEWS = new Set(['circle', 'reminders', 'settings']);

  let deferredInstallPrompt = null;
  let activeSheetOnClose = null;
  let sheetCloseTimer = null;
  let sheetGeneration = 0;
  let activeDialogResolver = null;
  let lightboxClearTimer = null;
  let navSequence = 0;
  let urgentCountCache = 0;

  function getIcon(name) {
    const icons = window.Sacer && window.Sacer.icons;
    if (icons && typeof icons[name] === 'function') return icons[name]();
    if (icons && typeof icons[name] === 'string') return icons[name];
    if (typeof window.Sacer?.icon === 'function') return window.Sacer.icon(name);
    return '';
  }

  function escapeHtml(str) {
    if (window.Sacer?.utils?.esc) return window.Sacer.utils.esc(str);
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function el(id) {
    return document.getElementById(id);
  }

  function syncBodyLock() {
    const sheetOpen = el('bottomSheet')?.classList.contains('open');
    const dialogOpen = el('dialogBackdrop')?.classList.contains('open');
    const lightboxOpen = el('lightbox')?.classList.contains('open');
    document.body.style.overflow = (sheetOpen || dialogOpen || lightboxOpen) ? 'hidden' : '';
  }

  /* ─────────────────────────────────────────
     PWA INSTALL & SERVICE WORKER
     ───────────────────────────────────────── */

  const pwa = {
    canInstall() {
      return Boolean(deferredInstallPrompt);
    },

    isStandalone() {
      return Boolean(
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator.standalone === true
      );
    },

    isIOS() {
      return (
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      );
    },

    async promptInstall() {
      if (!deferredInstallPrompt) return 'unavailable';
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        syncTopbarAction();
        if (ui.currentView === 'settings') {
          ui.refreshActiveView();
        }
        return choice?.outcome || 'dismissed';
      } catch (err) {
        syncTopbarAction();
        return 'dismissed';
      }
    },

    async registerSW() {
      if (!window.location || !window.location.protocol.startsWith('http')) return null;
      if (!('serviceWorker' in navigator)) return null;
      try {
        const reg = await navigator.serviceWorker.register('./sw.js');
        return reg;
      } catch (_) {
        return null;
      }
    }
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncTopbarAction();
    if (ui.currentView === 'settings') {
      ui.refreshActiveView();
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    syncTopbarAction();
    if (ui.currentView === 'settings') {
      ui.refreshActiveView();
    }
    window.Sacer?.utils?.toast?.('Sacer installed on your device');
  });

  /* ─────────────────────────────────────────
     TOPBAR & FAB SYNC
     ───────────────────────────────────────── */

  async function updateTopbarSubtitle(viewName) {
    const sub = el('topbarSub');
    if (!sub) return;

    if (viewName === 'circle') {
      try {
        const people = await window.Sacer?.db?.getAllPeople?.();
        const count = Array.isArray(people) ? people.length : 0;
        sub.textContent = count === 0
          ? 'Your private circle'
          : count === 1
            ? '1 person in your circle'
            : `${count} people in your circle`;
      } catch (_) {
        sub.textContent = 'Your private circle';
      }
    } else if (viewName === 'reminders') {
      sub.textContent = urgentCountCache > 0
        ? `${urgentCountCache} upcoming soon`
        : 'Birthdays & gentle nudges';
    } else if (viewName === 'settings') {
      sub.textContent = 'Backup, install & preferences';
    }
  }

  function syncTopbarAction(urgentCount = urgentCountCache) {
    const btn = el('topbarActionBtn');
    if (!btn) return;

    if (pwa.canInstall() && !pwa.isStandalone()) {
      btn.innerHTML = `${getIcon('download')}<span>Install</span>`;
      btn.setAttribute('aria-label', 'Install Sacer app');
      btn.hidden = false;
      btn.style.display = '';
      btn.onclick = () => pwa.promptInstall();
      return;
    }

    if (urgentCount > 0 && ui.currentView !== 'reminders') {
      btn.innerHTML = `${getIcon('bell')}<span>${urgentCount} due</span>`;
      btn.setAttribute('aria-label', `${urgentCount} reminders due soon`);
      btn.hidden = false;
      btn.style.display = '';
      btn.onclick = () => ui.navigate('reminders');
      return;
    }

    btn.hidden = true;
    btn.style.display = 'none';
    btn.onclick = null;
  }

  function syncFab(viewName) {
    const fab = el('mainFab');
    if (!fab) return;

    if (viewName === 'settings') {
      fab.hidden = true;
      fab.style.display = 'none';
      fab.onclick = null;
      return;
    }

    fab.innerHTML = getIcon('plus');
    fab.hidden = false;
    fab.style.display = '';

    if (viewName === 'reminders') {
      fab.setAttribute('aria-label', 'Add reminder');
      fab.onclick = () => window.Sacer?.views?.reminders?.openAddReminder?.();
    } else {
      fab.setAttribute('aria-label', 'Add person');
      fab.onclick = () => window.Sacer?.views?.circle?.openAddPerson?.();
    }
  }

  function syncNavTabs(viewName) {
    const nav = el('bottomNav');
    if (!nav) return;
    nav.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle('active', active);
      if (active) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  /* ─────────────────────────────────────────
     UI CONTROLLER
     ───────────────────────────────────────── */

  const ui = {
    currentView: 'circle',

    async navigate(viewName) {
      const target = VALID_VIEWS.has(viewName) ? viewName : 'circle';
      const seq = ++navSequence;

      ui.currentView = target;
      syncNavTabs(target);
      syncFab(target);

      const overlay = el('profileOverlay');
      if (overlay?.classList.contains('open')) {
        window.Sacer?.views?.profile?.close?.();
      }

      const mainView = el('mainView');
      if (mainView) {
        mainView.dataset.view = target;
        const viewMod = window.Sacer?.views?.[target];
        if (viewMod && typeof viewMod.render === 'function') {
          await viewMod.render(mainView);
        }
      }

      if (seq !== navSequence) return;
      await updateTopbarSubtitle(target);
      syncTopbarAction();
      window.scrollTo?.({ top: 0, behavior: 'auto' });
    },

    async refreshActiveView() {
      const seq = ++navSequence;
      const target = VALID_VIEWS.has(ui.currentView) ? ui.currentView : 'circle';

      syncNavTabs(target);
      syncFab(target);

      const mainView = el('mainView');
      const viewMod = window.Sacer?.views?.[target];
      if (mainView && viewMod && typeof viewMod.render === 'function') {
        await viewMod.render(mainView);
      }

      if (seq !== navSequence) return;
      await ui.updateReminderBadge();
      await updateTopbarSubtitle(target);
    },

    async updateReminderBadge() {
      const badge = el('remNavBadge');
      let count = 0;

      try {
        const people = (await window.Sacer?.db?.getAllPeople?.()) || [];
        const reminders = (await window.Sacer?.db?.getAllReminders?.()) || [];
        if (typeof window.Sacer?.views?.reminders?.getUrgentCount === 'function') {
          count = Number(window.Sacer.views.reminders.getUrgentCount(people, reminders)) || 0;
        }
      } catch (_) {
        count = 0;
      }

      urgentCountCache = count;

      if (badge) {
        if (count > 0) {
          badge.textContent = count > 99 ? '99+' : String(count);
          badge.hidden = false;
          badge.style.display = '';
        } else {
          badge.textContent = '0';
          badge.hidden = true;
          badge.style.display = 'none';
        }
      }

      syncTopbarAction(count);
      if (ui.currentView === 'reminders') {
        updateTopbarSubtitle('reminders');
      }
      return count;
    },

    openSheet(html, { title = '', onReady = null, onClose = null } = {}) {
      const sheet = el('bottomSheet');
      const backdrop = el('sheetBackdrop');
      const titleEl = el('sheetTitle');
      const bodyEl = el('sheetBody');
      if (!sheet || !backdrop || !bodyEl) return;

      clearTimeout(sheetCloseTimer);
      sheetGeneration += 1;

      if (typeof activeSheetOnClose === 'function') {
        const prevClose = activeSheetOnClose;
        activeSheetOnClose = null;
        try { prevClose(); } catch (_) {}
      }

      activeSheetOnClose = typeof onClose === 'function' ? onClose : null;

      if (titleEl) titleEl.textContent = title || '';
      bodyEl.innerHTML = html || '';
      bodyEl.scrollTop = 0;

      sheet.style.transition = '';
      sheet.style.transform = '';
      backdrop.style.transition = '';
      backdrop.style.opacity = '';

      sheet.setAttribute('aria-hidden', 'false');
      backdrop.setAttribute('aria-hidden', 'false');

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          backdrop.classList.add('open');
          sheet.classList.add('open');
          syncBodyLock();
        });
      });

      if (typeof onReady === 'function') {
        onReady(bodyEl);
      }
    },

    closeSheet() {
      const sheet = el('bottomSheet');
      const backdrop = el('sheetBackdrop');
      const bodyEl = el('sheetBody');
      if (!sheet || !backdrop) return;

      const isOpen = sheet.classList.contains('open') || backdrop.classList.contains('open');
      if (!isOpen && !activeSheetOnClose) return;

      const gen = ++sheetGeneration;
      const onClose = activeSheetOnClose;
      activeSheetOnClose = null;

      sheet.style.transition = '';
      sheet.style.transform = '';
      backdrop.style.transition = '';
      backdrop.style.opacity = '';

      sheet.classList.remove('open');
      backdrop.classList.remove('open');
      sheet.setAttribute('aria-hidden', 'true');
      backdrop.setAttribute('aria-hidden', 'true');
      syncBodyLock();

      clearTimeout(sheetCloseTimer);
      sheetCloseTimer = setTimeout(() => {
        if (!sheet.classList.contains('open') && gen === sheetGeneration && bodyEl) {
          bodyEl.innerHTML = '';
        }
      }, 320);

      if (typeof onClose === 'function') {
        try { onClose(); } catch (_) {}
      }
    },

    confirmDialog({
      title = 'Confirm',
      message = '',
      confirmText = 'Confirm',
      cancelText = 'Cancel',
      danger = false
    } = {}) {
      const backdrop = el('dialogBackdrop');
      const card = el('dialogCard');
      if (!backdrop || !card) {
        return Promise.resolve(false);
      }

      if (typeof activeDialogResolver === 'function') {
        const prev = activeDialogResolver;
        activeDialogResolver = null;
        prev(false);
      }

      return new Promise((resolve) => {
        let settled = false;

        const finish = (result) => {
          if (settled) return;
          settled = true;
          if (activeDialogResolver === finish) {
            activeDialogResolver = null;
          }
          backdrop.classList.remove('open');
          backdrop.setAttribute('aria-hidden', 'true');
          syncBodyLock();
          resolve(Boolean(result));
        };

        activeDialogResolver = finish;

        card.innerHTML = `
          <h3 class="dialog-title">${escapeHtml(title)}</h3>
          ${message ? `<p class="dialog-msg" style="white-space: pre-line;">${escapeHtml(message)}</p>` : ''}
          <div class="dialog-actions">
            <button type="button" class="btn btn-ghost" data-dialog-cancel>${escapeHtml(cancelText)}</button>
            <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-dialog-confirm>${escapeHtml(confirmText)}</button>
          </div>
        `;

        const cancelBtn = card.querySelector('[data-dialog-cancel]');
        const confirmBtn = card.querySelector('[data-dialog-confirm]');

        cancelBtn?.addEventListener('click', () => finish(false));
        confirmBtn?.addEventListener('click', () => finish(true));

        backdrop.setAttribute('aria-hidden', 'false');
        requestAnimationFrame(() => {
          backdrop.classList.add('open');
          syncBodyLock();
          if (danger) {
            cancelBtn?.focus?.();
          } else {
            confirmBtn?.focus?.();
          }
        });
      });
    },

    openLightbox(src, caption = '') {
      const box = el('lightbox');
      const img = el('lightboxImg');
      const cap = el('lightboxCaption');
      if (!box || !img || !src) return;

      clearTimeout(lightboxClearTimer);
      img.src = src;
      img.alt = caption || 'Photo preview';

      if (cap) {
        cap.textContent = caption || '';
        cap.hidden = !caption;
      }

      box.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => {
        box.classList.add('open');
        syncBodyLock();
      });
    },

    closeLightbox() {
      const box = el('lightbox');
      const img = el('lightboxImg');
      const cap = el('lightboxCaption');
      if (!box || !box.classList.contains('open')) return;

      box.classList.remove('open');
      box.setAttribute('aria-hidden', 'true');
      syncBodyLock();

      clearTimeout(lightboxClearTimer);
      lightboxClearTimer = setTimeout(() => {
        if (!box.classList.contains('open')) {
          if (img) img.removeAttribute('src');
          if (cap) {
            cap.textContent = '';
            cap.hidden = true;
          }
        }
      }, 260);
    },

    syncTopbarAction
  };

  window.Sacer.ui = ui;
  window.Sacer.pwa = pwa;

  /* ─────────────────────────────────────────
     SHEET DRAG-TO-DISMISS GESTURE
     ───────────────────────────────────────── */

  function setupSheetInteractions() {
    const sheet = el('bottomSheet');
    const backdrop = el('sheetBackdrop');
    const handleArea = el('sheetHandleArea');
    const closeBtn = el('sheetCloseBtn');

    if (closeBtn) {
      closeBtn.innerHTML = getIcon('close');
      closeBtn.addEventListener('click', () => ui.closeSheet());
    }

    backdrop?.addEventListener('click', () => ui.closeSheet());

    if (!sheet || !handleArea) return;
    handleArea.style.touchAction = 'none';

    let dragging = false;
    let activePointerId = null;
    let startY = 0;
    let startTime = 0;
    let currentOffset = 0;

    const onStart = (clientY, pointerId = null) => {
      if (!sheet.classList.contains('open')) return;
      dragging = true;
      activePointerId = pointerId;
      startY = clientY;
      startTime = Date.now();
      currentOffset = 0;
      sheet.style.transition = 'none';
      if (backdrop) backdrop.style.transition = 'none';
    };

    const onMove = (clientY) => {
      if (!dragging) return;
      const rawDelta = clientY - startY;
      const offset = rawDelta < 0
        ? Math.max(-18, rawDelta * 0.16)
        : rawDelta;
      currentOffset = offset;
      sheet.style.transform = `translateY(${offset}px)`;

      if (backdrop && offset > 0) {
        const height = sheet.offsetHeight || 400;
        const progress = Math.min(1, offset / height);
        backdrop.style.opacity = String(Math.max(0.08, 1 - progress * 0.92));
      }
    };

    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      activePointerId = null;

      const height = sheet.offsetHeight || 400;
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = currentOffset / elapsed;
      const shouldClose = currentOffset > height * 0.25 || (currentOffset > 48 && velocity > 0.55);

      sheet.style.transition = '';
      if (backdrop) backdrop.style.transition = '';

      if (shouldClose) {
        requestAnimationFrame(() => {
          sheet.style.transform = '';
          if (backdrop) backdrop.style.opacity = '';
          ui.closeSheet();
        });
      } else {
        sheet.style.transform = '';
        if (backdrop) backdrop.style.opacity = '';
      }
    };

    if ('PointerEvent' in window) {
      handleArea.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        onStart(e.clientY, e.pointerId);
        try { handleArea.setPointerCapture?.(e.pointerId); } catch (_) {}
      });

      handleArea.addEventListener('pointermove', (e) => {
        if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
        onMove(e.clientY);
      });

      const endPointer = (e) => {
        if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
        try { handleArea.releasePointerCapture?.(e.pointerId); } catch (_) {}
        onEnd();
      };

      handleArea.addEventListener('pointerup', endPointer);
      handleArea.addEventListener('pointercancel', endPointer);
    } else {
      handleArea.addEventListener('touchstart', (e) => {
        if (!e.touches.length) return;
        onStart(e.touches[0].clientY);
      }, { passive: true });

      handleArea.addEventListener('touchmove', (e) => {
        if (!dragging || !e.touches.length) return;
        onMove(e.touches[0].clientY);
      }, { passive: true });

      handleArea.addEventListener('touchend', onEnd);
      handleArea.addEventListener('touchcancel', onEnd);
    }
  }

  /* ─────────────────────────────────────────
     GLOBAL LISTENERS & BOOTSTRAP
     ───────────────────────────────────────── */

  function setupGlobalListeners() {
    el('bottomNav')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-btn[data-view]');
      if (!btn) return;
      const view = btn.dataset.view;
      if (view) ui.navigate(view);
    });

    el('dialogBackdrop')?.addEventListener('click', (e) => {
      if (e.target === el('dialogBackdrop') && typeof activeDialogResolver === 'function') {
        activeDialogResolver(false);
      }
    });

    el('lightboxClose')?.addEventListener('click', () => ui.closeLightbox());
    el('lightbox')?.addEventListener('click', (e) => {
      const img = el('lightboxImg');
      if (e.target !== img) {
        ui.closeLightbox();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;

      if (el('dialogBackdrop')?.classList.contains('open') && typeof activeDialogResolver === 'function') {
        e.preventDefault();
        activeDialogResolver(false);
        return;
      }
      if (el('lightbox')?.classList.contains('open')) {
        e.preventDefault();
        ui.closeLightbox();
        return;
      }
      if (el('bottomSheet')?.classList.contains('open')) {
        e.preventDefault();
        ui.closeSheet();
        return;
      }
      if (el('profileOverlay')?.classList.contains('open')) {
        e.preventDefault();
        window.Sacer?.views?.profile?.close?.();
      }
    });

    if (window.location?.protocol?.startsWith('http') && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        const msg = event.data;
        if (msg?.type !== 'SACER_NOTIFICATION_CLICK') return;
        const data = msg.data || {};
        if (data.personId && window.Sacer?.views?.profile?.open) {
          window.Sacer.views.profile.open(data.personId);
        } else if (data.view) {
          ui.navigate(data.view);
        }
      });
    }
  }

  function hydrateChromeIcons() {
    document.querySelectorAll('[data-nav-icon]').forEach((node) => {
      const iconName = node.getAttribute('data-nav-icon');
      if (iconName) {
        node.innerHTML = getIcon(iconName);
      }
    });

    const lightboxClose = el('lightboxClose');
    if (lightboxClose) {
      lightboxClose.innerHTML = getIcon('close');
    }

    const fab = el('mainFab');
    if (fab) {
      fab.innerHTML = getIcon('plus');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    hydrateChromeIcons();
    setupSheetInteractions();
    setupGlobalListeners();

    pwa.registerSW();

    try {
      await window.Sacer?.db?.init?.();
    } catch (err) {
      window.Sacer?.utils?.toast?.('Could not open local storage');
    }

    await ui.navigate('circle');
    await ui.updateReminderBadge();

    setTimeout(() => {
      try {
        window.Sacer?.views?.reminders?.checkAndNotify?.();
      } catch (_) {}
    }, 900);
  });
})();
