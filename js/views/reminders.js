(function () {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.views = Sacer.views || {};

  let isNotifying = false;

  function icon(name) {
    const ic = Sacer.icons && Sacer.icons[name];
    if (!ic) return '';
    return typeof ic === 'function' ? ic() : ic;
  }

  function esc(str) {
    return Sacer.utils && Sacer.utils.esc ? Sacer.utils.esc(str) : String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseISO(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function toISO(dt) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function daysDiff(fromDt, toDt) {
    return Math.round((toDt.getTime() - fromDt.getTime()) / 86400000);
  }

  function clampedDate(year, month, day) {
    const maxDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(day, maxDay));
  }

  function nextAnnualDateISO(iso, todayDt) {
    const base = parseISO(iso);
    if (!base) return '';
    let candidate = clampedDate(todayDt.getFullYear(), base.getMonth(), base.getDate());
    if (candidate < todayDt) {
      candidate = clampedDate(todayDt.getFullYear() + 1, base.getMonth(), base.getDate());
    }
    return toISO(candidate);
  }

  function computeCustomOccurrence(rem, todayStr, todayDt) {
    const base = parseISO(rem.date);
    if (!base) return null;

    const repeat = rem.repeat || 'none';
    const completedDates = Array.isArray(rem.completedDates) ? rem.completedDates : [];

    if (repeat === 'none') {
      const dateStr = toISO(base);
      const daysLeft = daysDiff(todayDt, base);
      const done = Boolean(rem.done) || completedDates.includes(dateStr);
      return { dateStr, daysLeft, done };
    }

    let occDt;
    if (base >= todayDt) {
      occDt = new Date(base.getTime());
    } else if (repeat === 'weekly') {
      const diff = daysDiff(base, todayDt);
      const steps = Math.ceil(diff / 7);
      occDt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + steps * 7);
    } else if (repeat === 'monthly') {
      occDt = clampedDate(todayDt.getFullYear(), todayDt.getMonth(), base.getDate());
      if (occDt < todayDt) {
        occDt = clampedDate(todayDt.getFullYear(), todayDt.getMonth() + 1, base.getDate());
      }
    } else if (repeat === 'yearly') {
      occDt = clampedDate(todayDt.getFullYear(), base.getMonth(), base.getDate());
      if (occDt < todayDt) {
        occDt = clampedDate(todayDt.getFullYear() + 1, base.getMonth(), base.getDate());
      }
    } else {
      occDt = new Date(base.getTime());
    }

    const dateStr = toISO(occDt);
    const daysLeft = daysDiff(todayDt, occDt);
    const done = completedDates.includes(dateStr);
    return { dateStr, daysLeft, done };
  }

  function formatTime12(hhmm) {
    if (!hhmm || !/^\d{2}:\d{2}/.test(hhmm)) return '';
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  function formatCountdown(daysLeft) {
    if (daysLeft === 0) return 'Today';
    if (daysLeft === 1) return 'Tomorrow';
    if (daysLeft === -1) return 'Yesterday';
    if (daysLeft < -1) return `${Math.abs(daysLeft)}d overdue`;
    return `in ${daysLeft}d`;
  }

  function formatRepeatLabel(repeat) {
    if (repeat === 'weekly') return 'Weekly';
    if (repeat === 'monthly') return 'Monthly';
    if (repeat === 'yearly') return 'Yearly';
    return '';
  }

  function buildAllItems(people = [], reminders = []) {
    const todayStr = Sacer.utils.todayISO();
    const todayDt = parseISO(todayStr) || new Date();
    const personMap = new Map();
    for (const p of (people || [])) {
      if (p && p.id) personMap.set(p.id, p);
    }

    const items = [];

    // (A) Auto-generated Birthday & Anniversary items (within next 60 days)
    for (const p of (people || [])) {
      if (!p || !p.id) continue;

      if (p.birthday) {
        const daysLeft = Sacer.utils.daysUntilAnnual(p.birthday);
        if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 60) {
          const dateStr = nextAnnualDateISO(p.birthday, todayDt);
          const md = Sacer.utils.fmtMonthDay ? Sacer.utils.fmtMonthDay(p.birthday) : Sacer.utils.fmtDate(p.birthday);
          items.push({
            id: `auto-bday-${p.id}`,
            title: `${p.name}'s Birthday`,
            sub: [md, p.relation].filter(Boolean).join(' · '),
            personId: p.id,
            personName: p.name,
            daysLeft,
            dateStr,
            isAuto: true,
            kind: 'birthday',
            done: false,
            time: '',
            repeat: 'yearly',
            note: ''
          });
        }
      }

      if (p.anniversary) {
        const daysLeft = Sacer.utils.daysUntilAnnual(p.anniversary);
        if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 60) {
          const dateStr = nextAnnualDateISO(p.anniversary, todayDt);
          const md = Sacer.utils.fmtMonthDay ? Sacer.utils.fmtMonthDay(p.anniversary) : Sacer.utils.fmtDate(p.anniversary);
          items.push({
            id: `auto-anniv-${p.id}`,
            title: `${p.name}'s Anniversary`,
            sub: [md, p.relation].filter(Boolean).join(' · '),
            personId: p.id,
            personName: p.name,
            daysLeft,
            dateStr,
            isAuto: true,
            kind: 'anniversary',
            done: false,
            time: '',
            repeat: 'yearly',
            note: ''
          });
        }
      }
    }

    // (B) Custom Reminders
    for (const r of (reminders || [])) {
      if (!r || !r.id) continue;
      const occ = computeCustomOccurrence(r, todayStr, todayDt);
      if (!occ) continue;

      const linkedPerson = r.personId ? personMap.get(r.personId) : null;
      const personName = linkedPerson ? linkedPerson.name : '';
      const timeLabel = formatTime12(r.time);
      const subParts = [personName, timeLabel, r.note].filter(Boolean);

      items.push({
        id: r.id,
        title: r.title || 'Untitled Reminder',
        sub: subParts.join(' · '),
        personId: linkedPerson ? linkedPerson.id : null,
        personName,
        daysLeft: occ.daysLeft,
        dateStr: occ.dateStr,
        isAuto: false,
        kind: 'custom',
        done: occ.done,
        time: r.time || '',
        repeat: r.repeat || 'none',
        note: r.note || '',
        rawReminder: r
      });
    }

    items.sort((a, b) => {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
      if (a.time && !b.time) return -1;
      if (!a.time && b.time) return 1;
      return a.title.localeCompare(b.title);
    });

    return items;
  }

  function getUpcomingItems(people = [], reminders = [], withinDays = 14) {
    const maxAutoDays = Math.min(withinDays, 60);
    return buildAllItems(people, reminders).filter((item) => {
      if (item.done) return false;
      if (item.isAuto) return item.daysLeft >= 0 && item.daysLeft <= maxAutoDays;
      return item.daysLeft <= withinDays;
    });
  }

  function getUrgentCount(people = [], reminders = []) {
    return getUpcomingItems(people, reminders, 7).length;
  }

  async function fireBrowserNotification(title, body, data = {}, tag = '') {
    const options = {
      body: body || '',
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: tag || undefined,
      data
    };

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
        if (reg && reg.active && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          return true;
        }
      }
    } catch (_) {
      // Fall through to window.Notification
    }

    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(title, options);
        n.onclick = () => {
          try { window.focus(); } catch (_) {}
          if (data && data.personId && Sacer.views.profile) {
            Sacer.views.profile.open(data.personId);
          } else if (Sacer.ui && Sacer.ui.navigate) {
            Sacer.ui.navigate('reminders');
          }
          n.close();
        };
        return true;
      }
    } catch (_) {
      return false;
    }

    return false;
  }

  async function checkAndNotify() {
    if (isNotifying) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    isNotifying = true;
    try {
      const today = Sacer.utils.todayISO();
      const [people, reminders] = await Promise.all([
        Sacer.db.getAllPeople(),
        Sacer.db.getAllReminders()
      ]);

      const todayItems = getUpcomingItems(people, reminders, 0).filter((item) => item.daysLeft === 0 && !item.done);
      if (todayItems.length === 0) return;

      let notifiedMeta = await Sacer.db.getMeta('notifiedToday', { date: '', ids: [] });
      if (!notifiedMeta || notifiedMeta.date !== today || !Array.isArray(notifiedMeta.ids)) {
        notifiedMeta = { date: today, ids: [] };
      }

      const notifiedSet = new Set(notifiedMeta.ids);
      let metaChanged = false;

      for (const item of todayItems) {
        if (notifiedSet.has(item.id)) continue;
        if (!item.isAuto && item.rawReminder && item.rawReminder.lastNotifiedDate === today) {
          notifiedSet.add(item.id);
          metaChanged = true;
          continue;
        }

        const prefix = item.kind === 'birthday' ? '🎂 ' : item.kind === 'anniversary' ? '💍 ' : '🔔 ';
        const bodyParts = ['Today'];
        if (item.time) bodyParts.push(formatTime12(item.time));
        if (item.sub) bodyParts.push(item.sub);

        const sent = await fireBrowserNotification(
          `${prefix}${item.title}`,
          bodyParts.join(' · '),
          { personId: item.personId || null, view: 'reminders' },
          `sacer-${item.id}-${today}`
        );

        if (sent) {
          notifiedSet.add(item.id);
          metaChanged = true;

          if (!item.isAuto && item.rawReminder) {
            const updated = Object.assign({}, item.rawReminder, { lastNotifiedDate: today });
            await Sacer.db.saveReminder(updated);
          }
        }
      }

      if (metaChanged) {
        await Sacer.db.setMeta('notifiedToday', {
          date: today,
          ids: Array.from(notifiedSet)
        });
      }
    } finally {
      isNotifying = false;
    }
  }

  async function toggleReminderDone(remId, occurrenceDate) {
    const reminders = await Sacer.db.getAllReminders();
    const rem = reminders.find((r) => r.id === remId);
    if (!rem) return;

    const repeat = rem.repeat || 'none';
    const completedDates = Array.isArray(rem.completedDates) ? rem.completedDates.slice() : [];

    if (repeat === 'none') {
      const nextDone = !Boolean(rem.done);
      rem.done = nextDone;
      if (nextDone && occurrenceDate && !completedDates.includes(occurrenceDate)) {
        completedDates.push(occurrenceDate);
      } else if (!nextDone && occurrenceDate) {
        const idx = completedDates.indexOf(occurrenceDate);
        if (idx !== -1) completedDates.splice(idx, 1);
      }
      rem.completedDates = completedDates;
      await Sacer.db.saveReminder(rem);
      Sacer.utils.toast(nextDone ? 'Reminder completed ✓' : 'Reminder marked active');
    } else {
      const targetDate = occurrenceDate || Sacer.utils.todayISO();
      const idx = completedDates.indexOf(targetDate);
      let markedDone = false;
      if (idx === -1) {
        completedDates.push(targetDate);
        markedDone = true;
      } else {
        completedDates.splice(idx, 1);
      }
      rem.completedDates = completedDates;
      await Sacer.db.saveReminder(rem);
      Sacer.utils.toast(markedDone ? 'Completed for this occurrence ✓' : 'Moved back to upcoming');
    }

    await Sacer.ui.refreshActiveView();
  }

  function renderNotificationCard() {
    const supported = 'Notification' in window;
    const perm = supported ? Notification.permission : 'unsupported';

    let statusLabel = 'Notifications Off';
    let statusClass = 'later';
    let note = 'Enable alerts to receive reminders for today\'s birthdays and tasks when you open Sacer or while the app is open.';
    let actionHtml = `<button type="button" class="btn btn-primary btn-sm" id="remEnableNotifBtn">${icon('bell')} Enable Notifications</button>`;

    if (!supported) {
      statusLabel = 'Not Available Here';
      statusClass = 'done';
      note = 'This browser context does not support web notifications. On iPhone/iPad, add Sacer to your Home Screen first (iOS 16.4+). Your reminders still work 100% inside the app.';
      actionHtml = '';
    } else if (perm === 'granted') {
      statusLabel = 'Notifications Active';
      statusClass = 'today';
      note = 'Web notifications fire while the browser or installed PWA is running, and on every app open for anything due today.';
      actionHtml = `<button type="button" class="btn btn-ghost btn-sm" id="remTestNotifBtn">${icon('bell')} Test Notification</button>`;
    } else if (perm === 'denied') {
      statusLabel = 'Blocked in Browser';
      statusClass = 'soon';
      note = 'Notifications are blocked in your browser or site settings. Allow notifications for Sacer in browser site settings to turn them back on.';
      actionHtml = '';
    }

    return `
      <section class="glass-card" style="padding:16px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="urgency-dot ${statusClass}"></span>
            <div>
              <div style="font-weight:600;font-size:0.95rem;color:var(--text);">${esc(statusLabel)}</div>
            </div>
          </div>
          ${actionHtml}
        </div>
        <p style="margin:10px 0 0;font-size:0.82rem;line-height:1.45;color:var(--muted);">${esc(note)}</p>
      </section>
    `;
  }

  function renderReminderCard(item) {
    const urgencyClass = item.done
      ? 'done'
      : item.daysLeft <= 0
        ? 'today'
        : item.daysLeft <= 7
          ? 'soon'
          : 'later';

    const countdown = formatCountdown(item.daysLeft);
    const fmtDate = Sacer.utils.fmtDate ? Sacer.utils.fmtDate(item.dateStr) : item.dateStr;
    const repeatLabel = !item.isAuto ? formatRepeatLabel(item.repeat) : '';

    if (item.isAuto) {
      const kindIcon = item.kind === 'birthday' ? icon('cake') : icon('ring');
      const kindLabel = item.kind === 'birthday' ? 'Birthday' : 'Anniversary';
      return `
        <article class="reminder-card" data-auto-person="${esc(item.personId)}" tabindex="0" role="button" style="cursor:pointer;">
          <div style="display:flex;align-items:center;gap:12px;width:100%;">
            <span class="urgency-dot ${urgencyClass}" aria-hidden="true"></span>
            <div style="width:36px;height:36px;border-radius:12px;background:var(--pink-soft);color:var(--pink);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${kindIcon}
            </div>
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-weight:600;font-size:0.95rem;color:var(--text);">${esc(item.title)}</span>
                <span class="pill" style="padding:2px 8px;font-size:0.72rem;">${esc(kindLabel)}</span>
              </div>
              <div style="font-size:0.8rem;color:var(--muted);margin-top:3px;">
                ${esc(countdown)} · ${esc(fmtDate)}${item.sub ? ` · ${esc(item.sub)}` : ''}
              </div>
            </div>
            <span style="color:var(--muted);display:flex;align-items:center;">${icon('chevronRight')}</span>
          </div>
        </article>
      `;
    }

    const checkIcon = item.done ? icon('check') : '';
    const checkStyle = item.done
      ? 'background:var(--success);border-color:var(--success);color:#080612;'
      : 'background:transparent;border-color:var(--border-strong);color:transparent;';

    return `
      <article class="reminder-card" style="${item.done ? 'opacity:0.65;' : ''}">
        <div style="display:flex;align-items:flex-start;gap:12px;width:100%;">
          <button
            type="button"
            class="rem-check-btn"
            data-toggle-id="${esc(item.id)}"
            data-occ-date="${esc(item.dateStr)}"
            aria-label="${item.done ? 'Mark reminder active' : 'Mark reminder done'}"
            style="width:24px;height:24px;margin-top:2px;border-radius:50%;border:2px solid;display:flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;padding:0;transition:all 0.2s;${checkStyle}"
          >${checkIcon}</button>

          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="urgency-dot ${urgencyClass}" style="width:7px;height:7px;" aria-hidden="true"></span>
              <span style="font-weight:600;font-size:0.95rem;color:var(--text);${item.done ? 'text-decoration:line-through;' : ''}">${esc(item.title)}</span>
              ${repeatLabel ? `<span class="pill" style="padding:2px 8px;font-size:0.72rem;">${esc(repeatLabel)}</span>` : ''}
            </div>

            <div style="font-size:0.8rem;color:${item.daysLeft < 0 && !item.done ? 'var(--danger)' : 'var(--text-sec)'};margin-top:4px;">
              ${esc(countdown)} · ${esc(fmtDate)}${item.time ? ` · ${esc(formatTime12(item.time))}` : ''}
            </div>

            ${item.personId && item.personName ? `
              <div style="margin-top:6px;">
                <button type="button" class="pill" data-open-person="${esc(item.personId)}" style="padding:3px 10px;font-size:0.74rem;cursor:pointer;">
                  ${esc(item.personName)}
                </button>
              </div>
            ` : ''}

            ${item.note ? `<p style="margin:6px 0 0;font-size:0.82rem;color:var(--muted);line-height:1.4;">${esc(item.note)}</p>` : ''}
          </div>

          <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
            <button type="button" class="icon-btn" data-edit-rem="${esc(item.id)}" aria-label="Edit reminder">${icon('edit')}</button>
            <button type="button" class="icon-btn" data-del-rem="${esc(item.id)}" aria-label="Delete reminder" style="color:var(--danger);">${icon('trash')}</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderSection(title, list, { muted = false, collapsible = false } = {}) {
    if (!list.length) return '';
    const cardsHtml = list.map(renderReminderCard).join('');
    if (collapsible) {
      return `
        <details style="margin-top:18px;">
          <summary style="cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;padding:6px 4px;font-size:0.8rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);">
            <span>${esc(title)} (${list.length})</span>
            <span style="font-size:0.75rem;">Tap to expand</span>
          </summary>
          <div style="display:flex;flex-direction:column;gap:10px;margin-top:8px;">
            ${cardsHtml}
          </div>
        </details>
      `;
    }

    return `
      <section style="margin-top:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 4px 8px;">
          <h2 style="margin:0;font-size:0.8rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${muted ? 'var(--muted)' : 'var(--text-sec)'};">
            ${esc(title)} · ${list.length}
          </h2>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${cardsHtml}
        </div>
      </section>
    `;
  }

  async function render(container) {
    if (!container) return;
    const [people, reminders] = await Promise.all([
      Sacer.db.getAllPeople(),
      Sacer.db.getAllReminders()
    ]);

    const allItems = buildAllItems(people, reminders);
    const dueTodayOrOverdue = allItems.filter((i) => !i.done && i.daysLeft <= 0);
    const thisWeek = allItems.filter((i) => !i.done && i.daysLeft >= 1 && i.daysLeft <= 7);
    const upcoming = allItems.filter((i) => !i.done && i.daysLeft > 7);
    const completed = allItems.filter((i) => i.done);

    const hasAny = allItems.length > 0;

    container.innerHTML = `
      <div class="reminders-view">
        ${renderNotificationCard()}

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;padding:0 2px;">
          <span style="font-size:0.82rem;color:var(--muted);">
            Auto birthdays & anniversaries (next 60d) + custom reminders
          </span>
          <button type="button" class="btn btn-primary btn-sm" id="remNewTopBtn">${icon('plus')} Add</button>
        </div>

        ${hasAny ? `
          ${renderSection('Due Today / Overdue', dueTodayOrOverdue)}
          ${renderSection('This Week', thisWeek)}
          ${renderSection('Upcoming', upcoming)}
          ${renderSection('Completed', completed, { muted: true, collapsible: true })}
        ` : `
          <div class="empty-state">
            <div class="empty-icon">${icon('bell')}</div>
            <div style="font-weight:600;font-size:1rem;color:var(--text);">No reminders yet</div>
            <p style="margin:6px 0 16px;font-size:0.85rem;color:var(--muted);">
              Birthdays & anniversaries from your Circle appear here automatically, or add your own custom reminders.
            </p>
            <button type="button" class="btn btn-primary btn-sm" id="remEmptyAddBtn">${icon('plus')} New Reminder</button>
          </div>
        `}
      </div>
    `;

    // Wire notification permission / test buttons
    const enableBtn = container.querySelector('#remEnableNotifBtn');
    if (enableBtn) {
      enableBtn.addEventListener('click', async () => {
        try {
          const perm = await Notification.requestPermission();
          if (perm === 'granted') {
            Sacer.utils.toast('Notifications enabled ✓');
            await checkAndNotify();
          } else if (perm === 'denied') {
            Sacer.utils.toast('Notifications blocked by browser');
          }
          await render(container);
        } catch (_) {
          Sacer.utils.toast('Could not request notification permission');
        }
      });
    }

    const testBtn = container.querySelector('#remTestNotifBtn');
    if (testBtn) {
      testBtn.addEventListener('click', async () => {
        const ok = await fireBrowserNotification(
          'Sacer — Notifications Active',
          'You will be reminded when birthdays or tasks are due today.',
          { view: 'reminders' },
          'sacer-test'
        );
        Sacer.utils.toast(ok ? 'Test notification sent ✓' : 'Notification blocked by OS/browser');
      });
    }

    const newTopBtn = container.querySelector('#remNewTopBtn');
    if (newTopBtn) newTopBtn.addEventListener('click', () => openAddReminder());

    const emptyAddBtn = container.querySelector('#remEmptyAddBtn');
    if (emptyAddBtn) emptyAddBtn.addEventListener('click', () => openAddReminder());

    // Auto items open Person Profile
    container.querySelectorAll('[data-auto-person]').forEach((card) => {
      const openProf = () => {
        const pid = card.getAttribute('data-auto-person');
        if (pid && Sacer.views.profile) Sacer.views.profile.open(pid);
      };
      card.addEventListener('click', openProf);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openProf();
        }
      });
    });

    // Person badge click
    container.querySelectorAll('[data-open-person]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.getAttribute('data-open-person');
        if (pid && Sacer.views.profile) Sacer.views.profile.open(pid);
      });
    });

    // Check circle toggle
    container.querySelectorAll('[data-toggle-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-id');
        const occDate = btn.getAttribute('data-occ-date');
        await toggleReminderDone(id, occDate);
      });
    });

    // Edit custom reminder
    container.querySelectorAll('[data-edit-rem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-edit-rem');
        const list = await Sacer.db.getAllReminders();
        const found = list.find((r) => r.id === id);
        if (found) openAddReminder(found.personId, found);
      });
    });

    // Delete custom reminder
    container.querySelectorAll('[data-del-rem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-rem');
        const list = await Sacer.db.getAllReminders();
        const found = list.find((r) => r.id === id);
        if (!found) return;

        const confirmed = await Sacer.ui.confirmDialog({
          title: 'Delete reminder?',
          message: `Remove "${found.title}" from your reminders?`,
          confirmText: 'Delete',
          danger: true
        });
        if (!confirmed) return;

        await Sacer.db.deleteReminder(id);
        Sacer.utils.toast('Reminder deleted');
        await Sacer.ui.refreshActiveView();
      });
    });
  }

  async function openAddReminder(presetPersonId = null, existingRem = null) {
    const people = await Sacer.db.getAllPeople();
    const sortedPeople = people.slice().sort((a, b) => a.name.localeCompare(b.name));
    const selectedPersonId = existingRem ? (existingRem.personId || '') : (presetPersonId || '');
    const defaultDate = (existingRem && existingRem.date) ? existingRem.date : Sacer.utils.todayISO();
    const repeatVal = (existingRem && existingRem.repeat) ? existingRem.repeat : 'none';

    const personOptions = [
      `<option value="">None (General)</option>`,
      ...sortedPeople.map((p) => {
        const sel = p.id === selectedPersonId ? ' selected' : '';
        return `<option value="${esc(p.id)}"${sel}>${esc(p.name)}${p.relation ? ` (${esc(p.relation)})` : ''}</option>`;
      })
    ].join('');

    const html = `
      <form id="reminderForm" novalidate>
        <div class="form-field">
          <label class="form-label" for="remTitleInput">Title *</label>
          <input id="remTitleInput" class="form-control" type="text" required maxlength="140"
            placeholder="e.g. Call to catch up, Pick up gift..."
            value="${esc(existingRem ? existingRem.title : '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="remPersonInput">For someone in Circle</label>
          <select id="remPersonInput" class="form-control">
            ${personOptions}
          </select>
        </div>

        <div class="row-2">
          <div class="form-field">
            <label class="form-label" for="remDateInput">Date *</label>
            <input id="remDateInput" class="form-control" type="date" required value="${esc(defaultDate)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="remTimeInput">Time (optional)</label>
            <input id="remTimeInput" class="form-control" type="time" value="${esc(existingRem ? (existingRem.time || '') : '')}" />
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="remRepeatInput">Repeat</label>
          <select id="remRepeatInput" class="form-control">
            <option value="none"${repeatVal === 'none' ? ' selected' : ''}>Does not repeat</option>
            <option value="weekly"${repeatVal === 'weekly' ? ' selected' : ''}>Weekly</option>
            <option value="monthly"${repeatVal === 'monthly' ? ' selected' : ''}>Monthly</option>
            <option value="yearly"${repeatVal === 'yearly' ? ' selected' : ''}>Yearly</option>
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="remNoteInput">Note (optional)</label>
          <textarea id="remNoteInput" class="form-control" rows="2" placeholder="Gift idea, location, details...">${esc(existingRem ? (existingRem.note || '') : '')}</textarea>
        </div>

        <div style="display:flex;gap:10px;margin-top:8px;">
          <button type="button" class="btn btn-ghost" id="remCancelBtn" style="flex:1;">Cancel</button>
          <button type="submit" class="btn btn-primary" style="flex:2;">${existingRem ? 'Save Changes' : 'Save Reminder'}</button>
        </div>
      </form>
    `;

    Sacer.ui.openSheet(html, {
      title: existingRem ? 'Edit Reminder' : 'New Reminder',
      onReady: (bodyEl) => {
        const form = bodyEl.querySelector('#reminderForm');
        const titleInput = bodyEl.querySelector('#remTitleInput');
        const cancelBtn = bodyEl.querySelector('#remCancelBtn');

        setTimeout(() => titleInput && titleInput.focus(), 60);
        if (cancelBtn) cancelBtn.addEventListener('click', () => Sacer.ui.closeSheet());

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const title = titleInput.value.trim();
          const date = bodyEl.querySelector('#remDateInput').value;
          const time = bodyEl.querySelector('#remTimeInput').value;
          const personId = bodyEl.querySelector('#remPersonInput').value || null;
          const repeat = bodyEl.querySelector('#remRepeatInput').value || 'none';
          const note = bodyEl.querySelector('#remNoteInput').value.trim();

          if (!title) {
            Sacer.utils.toast('Enter a reminder title');
            titleInput.focus();
            return;
          }
          if (!date) {
            Sacer.utils.toast('Choose a date');
            return;
          }

          const payload = {
            id: existingRem ? existingRem.id : Sacer.utils.uid(),
            personId,
            title,
            date,
            time,
            repeat,
            note,
            done: existingRem ? Boolean(existingRem.done) : false,
            completedDates: existingRem && Array.isArray(existingRem.completedDates) ? existingRem.completedDates.slice() : [],
            lastNotifiedDate: existingRem ? (existingRem.lastNotifiedDate || '') : '',
            createdAt: existingRem && existingRem.createdAt ? existingRem.createdAt : Date.now()
          };

          await Sacer.db.saveReminder(payload);
          Sacer.ui.closeSheet();
          Sacer.utils.toast(existingRem ? 'Reminder updated ✓' : 'Reminder saved ✓');
          await Sacer.ui.refreshActiveView();
          checkAndNotify();
        });
      }
    });
  }

  Sacer.views.reminders = {
    render,
    openAddReminder,
    getUpcomingItems,
    getUrgentCount,
    checkAndNotify
  };
})();
