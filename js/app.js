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
        const hadController = Boolean(navigator.serviceWorker.controller);
        let refreshing = false;
        if (hadController) {
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (refreshing) return;
            refreshing = true;
            window.location.reload();
          });
        }
        const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
        reg.update().catch(() => {});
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

    applyTheme(mode, hue) {
      const safeMode = mode === 'light' ? 'light' : 'dark';
      const parsedHue = Number(hue);
      const safeHue = Number.isFinite(parsedHue)
        ? Math.max(0, Math.min(360, Math.round(parsedHue)))
        : 262;

      const isLight = safeMode === 'light';
      document.documentElement?.classList?.toggle('theme-light', isLight);
      document.body?.classList?.toggle('theme-light', isLight);
      document.documentElement?.style?.setProperty('--sacer-hue', String(safeHue));

      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', isLight ? '#f6f4fb' : '#080612');
      }

      return { mode: safeMode, hue: safeHue };
    },

    syncTopbarAction
  };

  window.Sacer.ui = ui;
  window.Sacer.pwa = pwa;
  window._sacerShowPinSetup = () => showLockScreen('setup');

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

  /* ─────────────────────────────────────────
     PIN LOCK & AUTO-BACKUP
     ───────────────────────────────────────── */

  const PIN_KEY = 'sacer_pin_hash';
  const PIN_SET_KEY = 'sacer_pin_set';
  const LAST_UNLOCK_KEY = 'sacer_last_unlock_ts';
  const BACKUP_DATE_KEY = 'sacer_last_backup_date';
  const AUTO_LOCK_MS = 5 * 60 * 1000; // 5 minutes idle
  const UNLOCK_GRACE_MS = 60 * 1000; // 1 minute grace after unlock/close
  let pinLockTimer = null;
  let pinUnlocked = false;
  let lastUnlockWrite = 0;

  function recordUnlockActivity(force = false) {
    const now = Date.now();
    if (!force && now - lastUnlockWrite < 5000) return;
    lastUnlockWrite = now;
    try {
      localStorage.setItem(LAST_UNLOCK_KEY, String(now));
    } catch (_) {}
  }

  function isWithinUnlockGrace() {
    try {
      const ts = Number(localStorage.getItem(LAST_UNLOCK_KEY) || 0);
      return ts > 0 && (Date.now() - ts) < UNLOCK_GRACE_MS;
    } catch (_) {
      return false;
    }
  }

  async function sha256(str) {
    const buf = new TextEncoder().encode(str);
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function isPinSet() {
    return localStorage.getItem(PIN_SET_KEY) === '1';
  }

  async function verifyPin(pin) {
    const stored = localStorage.getItem(PIN_KEY);
    if (!stored) return false;
    const hash = await sha256(pin);
    return hash === stored;
  }

  async function savePin(pin) {
    const hash = await sha256(pin);
    localStorage.setItem(PIN_KEY, hash);
    localStorage.setItem(PIN_SET_KEY, '1');
  }

  function clearPin() {
    localStorage.removeItem(PIN_KEY);
    localStorage.removeItem(PIN_SET_KEY);
    localStorage.removeItem(LAST_UNLOCK_KEY);
  }

  function showLockScreen(mode = 'unlock') {
    const screen = el('pinLockScreen');
    if (!screen) return;
    screen.style.display = 'flex';
    screen.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    const subtitle = el('pinLockSubtitle');
    if (subtitle) subtitle.textContent = mode === 'setup' ? 'Set a 4-digit PIN' : 'Enter your PIN';

    let enteredPin = '';
    let confirmPin = '';
    let stage = mode === 'setup' ? 'enter' : 'verify'; // 'enter' | 'confirm' | 'verify'

    const updateDots = () => {
      for (let i = 0; i < 4; i++) {
        const dot = el(`pd${i}`);
        if (dot) dot.classList.toggle('filled', i < enteredPin.length);
      }
    };

    const showError = (msg) => {
      const errEl = el('pinError');
      if (errEl) errEl.textContent = msg;
      const dots = el('pinDots');
      if (dots) {
        dots.classList.remove('shake');
        void dots.offsetWidth;
        dots.classList.add('shake');
      }
    };

    const clearError = () => {
      const errEl = el('pinError');
      if (errEl) errEl.textContent = '';
    };

    updateDots();
    clearError();

    const handleDigit = async (d) => {
      if (enteredPin.length >= 4) return;
      enteredPin += d;
      updateDots();
      clearError();

      if (enteredPin.length === 4) {
        await new Promise(r => setTimeout(r, 120));

        if (stage === 'verify') {
          const ok = await verifyPin(enteredPin);
          if (ok) {
            hideLockScreen();
            startAutoLockTimer();
            await runPostUnlock();
          } else {
            showError('Incorrect PIN. Try again.');
            enteredPin = '';
            updateDots();
          }
        } else if (stage === 'enter') {
          confirmPin = enteredPin;
          enteredPin = '';
          stage = 'confirm';
          if (subtitle) subtitle.textContent = 'Confirm your PIN';
          updateDots();
        } else if (stage === 'confirm') {
          if (enteredPin === confirmPin) {
            await savePin(enteredPin);
            hideLockScreen();
            startAutoLockTimer();
            window.Sacer?.utils?.toast?.('PIN set — Sacer is now protected 🔒');
            await runPostUnlock();
          } else {
            showError('PINs do not match. Try again.');
            enteredPin = '';
            confirmPin = '';
            stage = 'enter';
            if (subtitle) subtitle.textContent = 'Set a 4-digit PIN';
            updateDots();
          }
        }
      }
    };

    const handleDel = () => {
      if (enteredPin.length > 0) {
        enteredPin = enteredPin.slice(0, -1);
        updateDots();
        clearError();
      }
    };

    // Wire pad
    screen.querySelectorAll('.pin-key[data-digit]').forEach(btn => {
      btn.onclick = () => handleDigit(btn.dataset.digit);
    });
    const delBtn = el('pinDelBtn');
    if (delBtn) delBtn.onclick = handleDel;

    const forgotBtn = el('pinForgotBtn');
    if (forgotBtn) {
      if (mode === 'unlock') {
        forgotBtn.style.visibility = 'visible';
        forgotBtn.onclick = async () => {
          const ok = await ui.confirmDialog({
            title: 'Forgot PIN?',
            message: 'You can reset your PIN, and your existing Circle data will stay intact.\n\nSet a new PIN next time you open Sacer.',
            confirmText: 'Reset PIN',
            cancelText: 'Cancel',
            danger: false
          });
          if (ok) {
            clearPin();
            hideLockScreen();
            window.Sacer?.utils?.toast?.('PIN reset — set a new one on next open');
            await runPostUnlock();
          }
        };
      } else {
        forgotBtn.style.visibility = 'hidden';
        forgotBtn.onclick = null;
      }
    }
  }

  function hideLockScreen() {
    const screen = el('pinLockScreen');
    if (!screen) return;
    screen.style.display = 'none';
    screen.setAttribute('aria-hidden', 'true');
    syncBodyLock();
    pinUnlocked = true;
    recordUnlockActivity(true);
  }

  function startAutoLockTimer() {
    clearTimeout(pinLockTimer);
    pinLockTimer = setTimeout(() => {
      if (isPinSet()) {
        pinUnlocked = false;
        showLockScreen('unlock');
      }
    }, AUTO_LOCK_MS);
  }

  // Reset auto-lock timer & grace timestamp on any user interaction
  ['touchstart', 'mousedown', 'keydown', 'scroll', 'click'].forEach(evt => {
    document.addEventListener(evt, () => {
      if (pinUnlocked && isPinSet()) {
        startAutoLockTimer();
        recordUnlockActivity(false);
      }
    }, { passive: true });
  });

  // Record timestamp when leaving/closing; only re-lock if past the 1-min grace period
  window.addEventListener('pagehide', () => {
    if (pinUnlocked && isPinSet()) {
      recordUnlockActivity(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(pinLockTimer);
      if (pinUnlocked && isPinSet()) {
        recordUnlockActivity(true);
      }
    } else if (isPinSet()) {
      if (pinUnlocked && isWithinUnlockGrace()) {
        startAutoLockTimer();
      } else if (isWithinUnlockGrace()) {
        hideLockScreen();
        startAutoLockTimer();
      } else {
        pinUnlocked = false;
        showLockScreen('unlock');
      }
    }
  });

  async function runPostUnlock() {
    await ui.navigate('circle');
    await ui.updateReminderBadge();
    await checkDailyAutoBackup();
  }

  async function initPinLock() {
    if (!isPinSet()) {
      showLockScreen('setup');
    } else if (isWithinUnlockGrace()) {
      hideLockScreen();
      startAutoLockTimer();
      await runPostUnlock();
    } else {
      showLockScreen('unlock');
    }
  }

  /* ─────────────────────────────────────────
     BACK BUTTON NAVIGATION & EXIT PROMPT
     ───────────────────────────────────────── */

  function setupBackNavigation() {
    if (!window.history || typeof window.history.pushState !== 'function') return;

    let allowExit = false;
    let exitPromptOpen = false;

    const pushGuard = () => {
      if (allowExit) return;
      if (!window.history.state || !window.history.state.sacerGuard) {
        try {
          window.history.pushState({ sacerGuard: true }, '');
        } catch (_) {}
      }
    };

    try {
      window.history.replaceState({ sacerBase: true }, '');
      window.history.pushState({ sacerGuard: true }, '');
    } catch (_) {}

    window.addEventListener('popstate', async () => {
      if (allowExit) return;

      // 1. If a confirmation dialog is open, cancel it
      if (el('dialogBackdrop')?.classList.contains('open')) {
        if (typeof activeDialogResolver === 'function') {
          activeDialogResolver(false);
        }
        pushGuard();
        return;
      }

      // 2. If lock screen is visible, keep user on lock screen
      const lockScreen = el('pinLockScreen');
      if (lockScreen && lockScreen.style.display !== 'none') {
        pushGuard();
        return;
      }

      // 3. Close lightbox -> bottomSheet -> profileOverlay in order
      if (el('lightbox')?.classList.contains('open')) {
        ui.closeLightbox();
        pushGuard();
        return;
      }
      if (el('bottomSheet')?.classList.contains('open')) {
        ui.closeSheet();
        pushGuard();
        return;
      }
      if (el('profileOverlay')?.classList.contains('open')) {
        window.Sacer?.views?.profile?.close?.();
        pushGuard();
        return;
      }

      // 4. If not on home page ('circle'), navigate to home page first
      if (ui.currentView !== 'circle') {
        await ui.navigate('circle');
        pushGuard();
        return;
      }

      // 5. Already on home page: ask before exiting
      if (exitPromptOpen) {
        pushGuard();
        return;
      }
      exitPromptOpen = true;
      const shouldExit = await ui.confirmDialog({
        title: 'Exit Sacer?',
        message: 'Are you sure you want to close Sacer?',
        confirmText: 'Exit',
        cancelText: 'Stay',
        danger: false
      });
      exitPromptOpen = false;

      if (shouldExit) {
        if (pinUnlocked && isPinSet()) {
          recordUnlockActivity(true);
        }
        allowExit = true;
        window.history.back();
        setTimeout(() => {
          try { window.close(); } catch (_) {}
        }, 120);
      } else {
        pushGuard();
      }
    });
  }

  /* ─────────────────────────────────────────
     DAILY AUTO-BACKUP
     ───────────────────────────────────────── */

  async function checkDailyAutoBackup() {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const lastBackup = localStorage.getItem(BACKUP_DATE_KEY) || '';
      if (lastBackup === today) return; // already backed up today

      const people = await window.Sacer?.db?.getAllPeople?.() || [];
      if (people.length === 0) return; // nothing to backup

      const payload = await window.Sacer?.db?.exportAll?.();
      if (!payload) return;

      const utils = window.Sacer?.utils;
      const filename = `sacer-backup-${today}.json`;
      if (utils && utils.downloadFile) {
        utils.downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
        localStorage.setItem(BACKUP_DATE_KEY, today);
        utils.toast?.('Daily backup saved to Downloads ✓');
      }
    } catch (_) {
      // Never block app startup for backup errors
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

  function applySavedTheme() {
    try {
      const mode = localStorage.getItem('sacer_theme_mode') || 'dark';
      const hue = localStorage.getItem('sacer_theme_hue') ?? '262';
      ui.applyTheme(mode, hue);
    } catch (_) {
      ui.applyTheme('dark', 262);
    }
  }

  applySavedTheme();

  document.addEventListener('DOMContentLoaded', async () => {
    applySavedTheme();
    hydrateChromeIcons();
    setupSheetInteractions();
    setupGlobalListeners();
    setupBackNavigation();

    pwa.registerSW();

    try {
      await window.Sacer?.db?.init?.();
    } catch (err) {
      window.Sacer?.utils?.toast?.('Could not open local storage');
    }

    // --- PIN LOCK ---
    await initPinLock();

    setTimeout(() => {
      try {
        window.Sacer?.views?.reminders?.checkAndNotify?.();
      } catch (_) {}
    }, 900);
  });
})();
