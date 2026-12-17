/* ذهب مصر — محرك حساب الأسعار
   المصادر: gold-api.com (سعر الأونصة) + open.er-api.com (سعر الدولار المرجعي اليومي).
   الأسعار محسوبة، مش أسعار محلات. لا يوجد أي سعر محلي مسحوب من أي جهة. */
(function () {
  'use strict';

  var OZ = 31.1034768;
  var SHOP_LOW = 1.03, SHOP_HIGH = 1.045;    // مدى الفرق بين السوق المحلي والحساب (اتوسّع بعد قراءة سوق 3.1%)
  var FRESH_MS = 30 * 60 * 1000;             // قراءة أحدث من 30 دقيقة تعتبر حالية
  var API_SPOT = 'https://api.gold-api.com/price/XAU';
  var API_FX = 'https://open.er-api.com/v6/latest/USD';

  var state = { spot: null, fx: null, spotAt: null, fxDate: null, generatedAt: null,
                market: 'open', stale: false, history: [], prev: null, source: '' };

  var fmt = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var money = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var $ = function (id) { return document.getElementById(id); };
  var setText = function (id, t) { var el = $(id); if (el) el.textContent = t; };

  /* ---------- time helpers ---------- */
  function cairoTime(d) {
    var out;
    try {
      out = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: true
      }).format(d);
    } catch (e) { out = d.toISOString().slice(11, 16); }
    return out.replace(/^0/, '');
  }
  var AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function arDate(iso) {
    if (!iso) return '';
    var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso);
    return parseInt(m[3], 10) + ' ' + AR_MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1];
  }
  function cairoDate(d) {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      }).format(d);
    } catch (e) { return d.toISOString().slice(0, 10); }
  }
  // سوق الذهب: مقفول من الجمعة 5 العصر بتوقيت نيويورك لحد الأحد 6 المغرب
  function marketState(now) {
    var parts;
    try {
      parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
      }).formatToParts(now);
    } catch (e) { return 'open'; }
    var wd = '', hh = 0, mm = 0;
    parts.forEach(function (p) {
      if (p.type === 'weekday') wd = p.value;
      if (p.type === 'hour') hh = parseInt(p.value, 10) % 24;
      if (p.type === 'minute') mm = parseInt(p.value, 10);
    });
    var mins = hh * 60 + mm;
    if (wd === 'Fri' && mins >= 17 * 60) return 'closed';
    if (wd === 'Sat') return 'closed';
    if (wd === 'Sun' && mins < 18 * 60) return 'closed';
    return 'open';
  }

  /* ---------- data ---------- */
  function fetchJSON(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }

  function fromSnapshot(snap) {
    state.spot = snap.spot_usd; state.fx = snap.usd_egp;
    state.spotAt = snap.spot_updated_at ? new Date(snap.spot_updated_at) : null;
    state.fxDate = snap.fx_date || null;
    state.generatedAt = snap.generated_at ? new Date(snap.generated_at) : null;
    state.prev = snap.prev_day || null;
    state.source = 'snapshot';
    return Promise.resolve();
  }

  function fromApis() {
    return Promise.all([
      fetchJSON(API_SPOT),
      fetchJSON(API_FX).catch(function () { return null; })
    ]).then(function (res) {
      var spot = res[0], fxres = res[1];
      if (!spot || typeof spot.price !== 'number') throw new Error('no spot');
      state.spot = spot.price;
      state.spotAt = spot.updatedAt ? new Date(spot.updatedAt) : new Date();
      if (fxres && fxres.rates && typeof fxres.rates.EGP === 'number') {
        state.fx = fxres.rates.EGP;
        var utc = fxres.time_last_update_utc || ''; var d2 = utc ? new Date(utc) : null; state.fxDate = d2 && !isNaN(d2) ? d2.toISOString().slice(0, 10) : null;
      }
      if (!state.fx) throw new Error('no fx');
      state.generatedAt = new Date();
      state.source = 'api';
      return null;
    });
  }

  function loadHistory() {
    return fetchJSON('data/history.json').then(function (h) {
      state.history = (h && h.points) ? h.points : [];
      return null;
    }).catch(function () { state.history = []; return null; });
  }

  function loadData() {
    state.market = marketState(new Date());
    return fetchJSON('data/latest.json').then(function (snap) {
      return fromSnapshot(snap).then(function () {
        var age = state.generatedAt ? (Date.now() - state.generatedAt.getTime()) : Infinity;
        // لو القراءة المحفوظة قديمة والسوق شغال، نجيب من المصدر مباشرة
        if (age > FRESH_MS && state.market === 'open') {
          return fromApis().catch(function () { state.stale = true; });
        }
        if (age > FRESH_MS && state.market === 'closed') state.stale = false;
        return null;
      });
    }).catch(function () {
      return fromApis().catch(function () { state.stale = true; });
    });
  }

  /* ---------- prices ---------- */
  function prices() {
    if (!state.spot || !state.fx) return null;
    var g24 = (state.spot / OZ) * state.fx;
    return {
      '24': g24, '22': g24 * 22 / 24, '21': g24 * 21 / 24, '18': g24 * 18 / 24, '14': g24 * 14 / 24,
      pound: g24 * 21 / 24 * 8
    };
  }
  function shopRange(v) { return 'من ' + fmt(v * SHOP_LOW) + ' إلى ' + fmt(v * SHOP_HIGH); }

  function changeFor(cur) {
    var prev = null;
    if (state.prev && state.prev['21']) prev = state.prev['21'];
    else if (state.history && state.history.length) {
      var cutoff = Date.now() - 20 * 3600 * 1000;
      for (var i = 0; i < state.history.length; i++) {
        var t = new Date(state.history[i].t).getTime();
        if (t <= cutoff) prev = state.history[i].p21;
      }
    }
    if (!prev || !cur) return null;
    var pct = (cur - prev) / prev * 100;
    var abs = cur - prev;
    return { pct: pct, abs: abs };
  }

  function renderPrices() {
    var p = prices();
    if (!p) return;
    window.PRICES = { '24': p['24'], '22': p['22'], '21': p['21'], '18': p['18'], '14': p['14'] };

    setText('p21', money(p['21']));
    setText('k24', money(p['24']));
    setText('k22', money(p['22']));
    setText('k18', money(p['18']));
    setText('k14', money(p['14']));
    setText('kp', money(p.pound));
    setText('shop21', shopRange(p['21']));
    setText('shop24', shopRange(p['24']));
    setText('shop22', shopRange(p['22']));
    setText('shop18', shopRange(p['18']));
    setText('shop14', shopRange(p['14']));
    setText('shopp', shopRange(p.pound));

    var c = changeFor(p['21']);
    [['chg21', p['21']], ['chg24', p['24']], ['chg22', p['22']], ['chg18', p['18']], ['chg14', p['14']], ['chgp', p.pound]].forEach(function (pair) {
      var el = $(pair[0]); if (!el) return;
      if (!c) { el.textContent = (pair[0] === 'chg21' ? '—' : 'التغير عن أمس: —'); el.className = (pair[0] === 'chg21' ? 'muted' : 'muted small'); return; }
      var abs = pair[1] * c.pct / 100;
      var sign = c.pct >= 0 ? '▲ +' : '▼ ';
      el.textContent = sign + fmt(Math.abs(abs)) + ' ج.م (' + Math.abs(c.pct).toFixed(1) + '%)';
      el.className = (c.pct >= 0 ? 'up' : 'down') + (pair[0] === 'chg21' ? '' : ' small');
    });

    setText('spot', '$' + state.spot.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    setText('fx', state.fx.toFixed(2));
    setText('spot-time', state.spotAt ? 'آخر سعر عالمي: ' + cairoTime(state.spotAt) : '—');
    setText('fx-time', state.fxDate ? 'سعر مرجعي: ' + arDate(state.fxDate) : 'سعر مرجعي يومي');

    var up = state.generatedAt ? cairoTime(state.generatedAt) : '—';
    setText('updated', up);
    setText('today', cairoDate(new Date()));
    setText('source-line', sourceStatus());

    renderStatus();
    renderChart(p);
    if (window.__calcUpdate) window.__calcUpdate();
  }


  function sourceStatus() {
    var spot = 'الأونصة ' + (state.spot ? ('$' + state.spot.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : 'غير متاحة');
    if (state.spotAt) spot += ' (آخر قراءة ' + cairoTime(state.spotAt) + ')';
    var fx = 'الدولار ' + (state.fx ? state.fx.toFixed(2) : 'غير متاح');
    if (state.fxDate) fx += ' (' + arDate(state.fxDate) + ')';
    var mode = state.source === 'api' ? 'قراءة مباشرة الآن' : (state.generatedAt ? 'من آخر قراءة مخزّنة' : '');
    return 'المصادر: ' + spot + ' · ' + fx + (mode ? ' · ' + mode : '');
  }

  function renderStatus() {
    var chip = $('market-chip');
    var heroState = $('hero-state');
    var notice = $('notice-line');
    if (!chip) return;
    if (state.stale) {
      chip.className = 'pill pill-stale';
      chip.textContent = 'الأسعار متوقفة';
      if (heroState) { heroState.className = 'pill pill-stale'; heroState.textContent = 'غير محدّث'; }
      var when = state.generatedAt ? (cairoTime(state.generatedAt) + ' بتوقيت القاهرة') : '';
      if (notice) {
        notice.textContent = when
          ? ('تعذر تحديث الأسعار دلوقتي. الأرقام اللي على الصفحة من آخر قراءة ناجحة الساعة ' + when + '، والمصادر مش متاحة — يعني ممكن تكون قديمة.')
          : 'تعذر تحديث الأسعار، ومفيش قراءة ناجحة محفوظة نعرضها. جرّب تحديث الصفحة بعد شوية.';
      }
      var sl = $('source-line');
      if (sl) sl.textContent = when ? (sourceStatus() + ' · تعذر التحديث الآن') : 'المصادر: غير متاحة';
      return;
    }
    if (state.market === 'closed') {
      chip.className = 'pill pill-closed';
      chip.textContent = 'السوق مغلق';
      if (heroState) { heroState.className = 'pill pill-closed'; heroState.textContent = 'آخر إغلاق'; }
      if (notice) notice.textContent = 'السوق العالمي مغلق دلوقتي (من الجمعة 5 العصر لحد الأحد 6 المغرب بتوقيت نيويورك)، والسعر المعروض هو آخر سعر إغلاق.';
      return;
    }
    chip.className = 'pill pill-live';
    chip.textContent = 'السوق مفتوح';
    if (heroState) { heroState.className = 'pill pill-live'; heroState.textContent = 'محسوب'; }
    if (notice) notice.textContent = '';
  }


  /* محور الرسم: بنقول المدة الحقيقية، مش 24 ساعة وخلاص */
  function labelAxis(pts) {
    var axis = document.querySelector('.chart-axis');
    var hint = $('chart-hint');
    if (!axis || !pts.length) return;
    var spanMs = new Date(pts[pts.length - 1].t).getTime() - new Date(pts[0].t).getTime();
    var mins = Math.round(spanMs / 60000);
    if (spanMs >= 20 * 3600 * 1000) {
      axis.innerHTML = '<span>قبل 24 ساعة</span><span>قبل 18</span><span>قبل 12</span><span>قبل 6</span><span>الآن</span>';
      if (hint) hint.textContent = 'آخر 24 ساعة من قراءاتنا';
      return;
    }
    var label = mins < 90 ? ('منذ ' + mins + ' دقيقة') : ('منذ ' + Math.round(mins / 60) + ' ساعة');
    axis.innerHTML = '<span>' + label + '</span><span></span><span></span><span></span><span>الآن</span>';
    if (hint) hint.textContent = 'من أول قراءة (' + label + ') — بيتمدد لـ24 ساعة مع الوقت';
  }

  /* ---------- chart ---------- */
  function renderChart(p) {
    var svg = $('chart'); if (!svg) return;
    var NS = 'http://www.w3.org/2000/svg';
    var pts = (state.history || []).filter(function (pt) {
      return pt && pt.t && typeof pt.p21 === 'number' && (Date.now() - new Date(pt.t).getTime()) < 26 * 3600 * 1000;
    });
    setText('ch-now', money(p['21']));
    if (pts.length >= 3) {
      var vals = pts.map(function (x) { return x.p21; }).concat([p['21']]);
      setText('ch-high', money(Math.max.apply(null, vals)));
      setText('ch-low', money(Math.min.apply(null, vals)));
    } else {
      setText('ch-high', '—'); setText('ch-low', '—');
    }
    if (pts.length < 3) {
      var empty = $('chart-empty'); if (empty) empty.hidden = false;
      svg.style.display = 'none';
      var axis = svg.parentNode.querySelector('.chart-axis');
      if (axis) axis.style.display = 'none';
      return;
    }
    var emptyEl = $('chart-empty'); if (emptyEl) emptyEl.hidden = true;
    svg.style.display = 'block';
    labelAxis(pts);
    var W = 600, H = 200, P = 12;
    var t0 = new Date(pts[0].t).getTime(), t1 = new Date(pts[pts.length - 1].t).getTime() || t0 + 1;
    var vals = pts.map(function (x) { return x.p21; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = (max - min) || 1;
    var x = function (t) { return P + ((t - t0) / (t1 - t0 || 1)) * (W - 2 * P); };
    var y = function (v) { return H - P - ((v - min) / span) * (H - 2 * P); };
    var line = pts.map(function (pt, i) {
      return (i ? 'L' : 'M') + x(new Date(pt.t).getTime()).toFixed(1) + ' ' + y(pt.p21).toFixed(1);
    }).join(' ');
    var area = line + ' L' + x(t1).toFixed(1) + ' ' + (H - P) + ' L' + x(t0).toFixed(1) + ' ' + (H - P) + ' Z';
    svg.innerHTML = '<defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#a06d1f" stop-opacity=".22"/>' +
      '<stop offset="1" stop-color="#a06d1f" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#fill)"/>' +
      '<path d="' + line + '" fill="none" stroke="#a06d1f" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + x(t1) + '" cy="' + y(vals[vals.length - 1]) + '" r="5" fill="#a06d1f" stroke="#fff" stroke-width="2.5"/>';
  }

  /* ---------- calculator ---------- */
  function initCalculator() {
    var karat = 21;
    var grams = $('grams'), work = $('work');
    function update() {
      var p = window.PRICES;
      if (!p) return;
      var g = Math.max(0, parseFloat(grams && grams.value) || 0);
      var w = Math.max(0, parseFloat(work && work.value) || 0);
      var gp = p[String(karat)];
      var gold = g * gp, wrk = g * w;
      setText('total', money(gold + wrk));
      setText('gold-val', money(gold));
      setText('work-val', money(wrk));
      var g1 = Math.round(g * 10) / 10;
      var gl = $('gold-line'), wl = $('work-line');
      if (gl) gl.innerHTML = '<bdi class="num">' + g1 + '</bdi> جرام × <bdi class="num">' + fmt(gp) + '</bdi>';
      if (wl) wl.innerHTML = '<bdi class="num">' + g1 + '</bdi> × <bdi class="num">' + fmt(w) + '</bdi>';
    }
    window.__calcUpdate = update;
    document.querySelectorAll('.seg button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        karat = Number(btn.dataset.karat);
        document.querySelectorAll('.seg button').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        update();
      });
    });
    [grams, work].forEach(function (el) { if (el) el.addEventListener('input', update); });
    update();
  }

  /* ---------- boot ---------- */
  function boot() {
    initCalculator();
    loadData().then(function () { return loadHistory(); }).then(function () {
      if (!prices()) { state.stale = true; renderStatus(); return; }
      renderPrices();
    }).catch(function () { state.stale = true; renderStatus(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__goldState = state;
})();
