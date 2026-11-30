(function (global) {
  'use strict';

  const Sacer = (global.Sacer = global.Sacer || {});

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #7c3aed 0%, #c026d3 100%)',
    'linear-gradient(135deg, #6366f1 0%, #9d6bff 100%)',
    'linear-gradient(135deg, #8b5cf6 0%, #e879f9 100%)',
    'linear-gradient(135deg, #4f46e5 0%, #a855f7 100%)',
    'linear-gradient(135deg, #9333ea 0%, #ec4899 100%)',
    'linear-gradient(135deg, #6d28d9 0%, #818cf8 100%)',
    'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)',
    'linear-gradient(135deg, #5b21b6 0%, #d946ef 100%)'
  ];

  const MS_PER_DAY = 86400000;
  let toastTimer = null;

  function uid() {
    return Date.now().toString(36) + (Math.random().toString(36) + '00000').slice(2, 7);
  }

  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, function (ch) {
      switch (ch) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        case "'": return '&#39;';
        default: return ch;
      }
    });
  }

  function formatLocalISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function todayISO() {
    return formatLocalISO(new Date());
  }

  function parseLocalISO(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
      return null;
    }
    return { y, m, d, date: dt };
  }

  function resolveDate(iso) {
    const local = parseLocalISO(iso);
    if (local) return local.date;
    if (typeof iso === 'string' && iso.includes('T')) {
      const dt = new Date(iso);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
    return null;
  }

  function fmtDate(iso) {
    const dt = resolveDate(iso);
    if (!dt) return '';
    return dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtMonthDay(iso) {
    const dt = resolveDate(iso);
    if (!dt) return '';
    return dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function isLeapYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  // Use UTC midnight arithmetic so DST transitions never skew day counts.
  function todayUTCMidnight() {
    const now = new Date();
    return {
      y: now.getFullYear(),
      utc: Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    };
  }

  function annualDateUTC(year, month, day) {
    // Map Feb 29 onto Feb 28 in non-leap years so annual reminders still surface within 0..365 days.
    const safeDay = (month === 2 && day === 29 && !isLeapYear(year)) ? 28 : day;
    return Date.UTC(year, month - 1, safeDay);
  }

  function daysUntilAnnual(isoDate) {
    const parsed = parseLocalISO(isoDate);
    if (!parsed) return null;
    const today = todayUTCMidnight();
    let targetUTC = annualDateUTC(today.y, parsed.m, parsed.d);
    if (targetUTC < today.utc) {
      targetUTC = annualDateUTC(today.y + 1, parsed.m, parsed.d);
    }
    return Math.round((targetUTC - today.utc) / MS_PER_DAY);
  }

  function daysUntilDate(isoDate) {
    const parsed = parseLocalISO(isoDate);
    if (!parsed) return null;
    const today = todayUTCMidnight();
    const targetUTC = Date.UTC(parsed.y, parsed.m - 1, parsed.d);
    return Math.round((targetUTC - today.utc) / MS_PER_DAY);
  }

  function initials(name) {
    const clean = String(name || '').trim();
    if (!clean) return '?';
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length === 1) {
      return Array.from(words[0])[0].toUpperCase();
    }
    const first = Array.from(words[0])[0];
    const last = Array.from(words[words.length - 1])[0];
    return (first + last).toUpperCase();
  }

  function avatarGradient(name) {
    const str = String(name || '');
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
  }

  function isLikelyImageFile(file) {
    if (!file) return false;
    if (file.type) {
      return file.type.startsWith('image/');
    }
    return /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif|svg)$/i.test(file.name || '');
  }

  function compressImage(file, maxDim = 900, quality = 0.82) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('No image file selected.'));
        return;
      }
      if (!isLikelyImageFile(file)) {
        reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'));
        return;
      }

      const limit = Number(maxDim) > 0 ? Number(maxDim) : 900;
      const q = Number(quality) > 0 && Number(quality) <= 1 ? Number(quality) : 0.82;
      const reader = new FileReader();

      reader.onerror = function () {
        reject(new Error('Could not read the selected image file.'));
      };

      reader.onload = function (ev) {
        const originalDataUrl = ev && ev.target ? ev.target.result : '';
        if (typeof originalDataUrl !== 'string' || !originalDataUrl.startsWith('data:')) {
          reject(new Error('Could not load image data.'));
          return;
        }

        const img = new Image();
        img.onerror = function () {
          img.onload = img.onerror = null;
          reject(new Error('Unsupported or corrupted image format. Please use JPG, PNG, or WebP.'));
        };

        img.onload = function () {
          img.onload = img.onerror = null;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) {
            reject(new Error('Image has invalid dimensions.'));
            return;
          }

          const needsResize = w > limit || h > limit;
          if (needsResize) {
            if (w >= h) {
              h = Math.max(1, Math.round((h * limit) / w));
              w = limit;
            } else {
              w = Math.max(1, Math.round((w * limit) / h));
              h = limit;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            canvas.width = canvas.height = 0;
            resolve(originalDataUrl);
            return;
          }

          try {
            ctx.drawImage(img, 0, 0, w, h);
            let outputDataUrl;
            const isTransparentCapable = file.type === 'image/png' || file.type === 'image/webp';
            if (isTransparentCapable) {
              const webpUrl = canvas.toDataURL('image/webp', q);
              outputDataUrl = webpUrl.startsWith('data:image/webp')
                ? webpUrl
                : canvas.toDataURL('image/png');
            } else {
              outputDataUrl = canvas.toDataURL('image/jpeg', q);
            }
            canvas.width = canvas.height = 0;

            if (!needsResize && outputDataUrl.length >= originalDataUrl.length) {
              resolve(originalDataUrl);
            } else {
              resolve(outputDataUrl);
            }
          } catch (_err) {
            canvas.width = canvas.height = 0;
            if (!needsResize && originalDataUrl.length < 1500000) {
              resolve(originalDataUrl);
            } else {
              reject(new Error('Failed to process image. Try a smaller photo.'));
            }
          }
        };

        img.src = originalDataUrl;
      };

      reader.readAsDataURL(file);
    });
  }

  function toast(msg, duration = 2200) {
    if (typeof document === 'undefined' || !document.body) return;
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }

    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }

    el.textContent = msg === null || msg === undefined ? '' : String(msg);
    el.classList.add('toast', 'show');

    const ms = Number(duration) > 0 ? Number(duration) : 2200;
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
      toastTimer = null;
    }, ms);
  }

  function copyViaTextarea(text) {
    if (typeof document === 'undefined' || !document.body) return false;
    const prevFocus = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);

    let copied = false;
    try {
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      copied = Boolean(document.execCommand('copy'));
    } catch (_err) {
      copied = false;
    } finally {
      document.body.removeChild(ta);
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus({ preventScroll: true }); } catch (_e) { /* ignore */ }
      }
    }
    return copied;
  }

  async function copyText(str) {
    const text = str === null || str === undefined ? '' : String(str);
    let copied = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (_err) {
        copied = copyViaTextarea(text);
      }
    } else {
      copied = copyViaTextarea(text);
    }

    if (copied) {
      Sacer.utils.toast('Copied to clipboard');
    }
    return copied;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function generateVCard(person) {
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${(person.name || '').replace(/[\\n\\r]/g, '')}`,
    ];
    if (person.phone) lines.push(`TEL;TYPE=CELL:${person.phone.replace(/[\\n\\r]/g, '')}`);
    if (person.birthday) lines.push(`BDAY:${person.birthday.replace(/-/g, '')}`);
    if (person.relation) lines.push(`TITLE:${person.relation.replace(/[\\n\\r]/g, '')}`);
    lines.push('END:VCARD');
    return lines.join('\r\n');
  }

  function debounce(fn, ms = 350) {
    let timer = null;
    const delay = Number(ms) >= 0 ? Number(ms) : 350;

    function debounced() {
      const ctx = this;
      const args = arguments;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(function () {
        timer = null;
        fn.apply(ctx, args);
      }, delay);
    }

    debounced.cancel = function () {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    return debounced;
  }

  Sacer.utils = {
    uid,
    esc,
    todayISO,
    fmtDate,
    fmtMonthDay,
    daysUntilAnnual,
    daysUntilDate,
    initials,
    avatarGradient,
    compressImage,
    copyText,
    toast,
    debounce,
    downloadFile,
    generateVCard
  };
})(typeof window !== 'undefined' ? window : globalThis);
