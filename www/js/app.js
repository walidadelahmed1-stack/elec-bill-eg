(function () {
  'use strict';

  var C = window.APP_CONFIG;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function num(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function money(n) {
    return (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function kf(n) { return Math.round(n).toLocaleString('en-US'); }

  /* ---------- حساب الفاتورة ---------- */
  function bill(kwhIn) {
    var kwh = num(kwhIn);
    var rows = [], consumption = 0, tierIdx = 0;
    if (kwh > 1000) {
      var t = C.tiers[C.tiers.length - 1];
      consumption = kwh * t.price;
      rows.push({ flat: true, qty: kwh, price: t.price, amount: consumption });
      tierIdx = C.tiers.length - 1;
    } else if (kwh > 0) {
      var remaining = kwh, prev = 0;
      for (var i = 0; i < C.tiers.length; i++) {
        var tr = C.tiers[i];
        var cap = (tr.upTo === null) ? remaining : (tr.upTo - prev);
        var q = Math.min(remaining, cap);
        if (q > 0) {
          rows.push({ idx: i, from: prev + 1, to: tr.upTo, qty: q, price: tr.price, amount: q * tr.price });
          consumption += q * tr.price;
          remaining -= q;
          tierIdx = i;
        }
        if (tr.upTo !== null) prev = tr.upTo;
        if (remaining <= 0) break;
      }
    }
    var cs = kwh > 0 ? C.csFees[tierIdx] : 0;
    return { kwh: kwh, consumption: consumption, cs: cs, total: consumption + cs, tier: kwh > 0 ? tierIdx + 1 : 0, rows: rows };
  }

  /* ---------- التنقل ---------- */
  var stack = ['home'];
  function show(name, push) {
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.getAttribute('data-view') === name); });
    if (push !== false) {
      if (stack[stack.length - 1] !== name) stack.push(name);
    }
    $('#backBtn').classList.toggle('hidden', stack.length <= 1);
    $('#views').scrollTop = 0;
  }
  function goBack() {
    if (stack.length > 1) { stack.pop(); show(stack[stack.length - 1], false); }
  }
  $$('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () { show(b.getAttribute('data-go')); });
  });
  $('#backBtn').addEventListener('click', goBack);
  document.addEventListener('backbutton', function (e) { if (stack.length > 1) { e.preventDefault(); goBack(); } }, false);

  /* ---------- شاشة الحاسبة ---------- */
  var kwhInput = $('#kwh');
  function renderCalc() {
    var b = bill(kwhInput.value);
    var res = $('#calcResult'), brk = $('#calcBreak'), warn = $('#calcWarn');

    if (b.kwh <= 0) {
      res.className = 'result empty';
      res.textContent = 'اكتب الاستهلاك وهتلاقي الفاتورة هنا';
      brk.classList.add('hidden');
      warn.classList.add('hidden');
      return;
    }

    res.className = 'result';
    res.innerHTML =
      '<span>إجمالي الفاتورة التقديرية</span>' +
      '<span class="big">' + money(b.total) + ' جنيه</span>' +
      '<span class="sub">قيمة الاستهلاك ' + money(b.consumption) + ' + خدمة العملاء ' + money(b.cs) + '</span>' +
      '<span class="tier">وصلت للشريحة ' + b.tier + '</span>';

    var html = '<table class="tariff"><tr><th>البند</th><th>ك.و.س</th><th>السعر</th><th>القيمة</th></tr>';
    b.rows.forEach(function (r) {
      var label = r.flat ? 'كل الاستهلاك (أعلى من 1000)' : ('من ' + kf(r.from) + ' إلى ' + kf(r.to));
      html += '<tr><td>' + label + '</td><td>' + kf(r.qty) + '</td><td>' + r.price.toFixed(3) + '</td><td>' + money(r.amount) + '</td></tr>';
    });
    html += '<tr><td colspan="3">مقابل خدمة العملاء</td><td>' + money(b.cs) + '</td></tr>';
    html += '<tr class="total"><td colspan="3">الإجمالي</td><td>' + money(b.total) + '</td></tr>';
    html += '</table><p class="tiny">الفاتورة ممكن تزيد شوية عن كده بسبب الدمغات ورسوم تانية بتظهر في إيصال الشركة.</p>';
    brk.innerHTML = html;
    brk.classList.remove('hidden');

    if (b.kwh > 1000) {
      warn.innerHTML = '<b>استهلاكك فوق 1000 ك.و.س</b><br>في الحالة دي كل الكمية بتتحسب بسعر الشريحة السابعة (' + C.tiers[6].price + ' جنيه) مش بالشرائح. عشان كده الفاتورة بترتفع مرة واحدة.';
      warn.classList.remove('hidden');
    } else if (b.kwh >= 850) {
      var at1000 = bill(1000), at1050 = bill(1050);
      warn.innerHTML = '<b>خلي بالك من 1000 ك.و.س</b><br>عند 1000 ك.و.س الفاتورة بتطلع ' + money(at1000.total) + ' جنيه. أي كيلو فوق 1000 بيخلي الحساب كله بسعر ' + C.tiers[6].price + ' جنيه، يعني 1050 ك.و.س = ' + money(at1050.total) + ' جنيه.';
      warn.classList.remove('hidden');
    } else {
      warn.classList.add('hidden');
    }
  }
  kwhInput.addEventListener('input', renderCalc);
  $$('.chip').forEach(function (c) {
    c.addEventListener('click', function () { kwhInput.value = c.getAttribute('data-set'); renderCalc(); });
  });
  $$('.step').forEach(function (s) {
    s.addEventListener('click', function () {
      var d = Number(s.getAttribute('data-step'));
      kwhInput.value = Math.max(0, num(kwhInput.value) + d);
      renderCalc();
    });
  });

  /* ---------- استهلاك الأجهزة ---------- */
  var DEFAULT_DEVICES = [
    { n: 'تكييف 1.5 حصان', w: 1200, h: 8, c: 1 },
    { n: 'تكييف 2.25 حصان', w: 1800, h: 8, c: 0 },
    { n: 'ثلاجة', w: 150, h: 24, c: 1 },
    { n: 'سخان كهربائي', w: 2000, h: 1, c: 1 },
    { n: 'غسالة', w: 500, h: 1, c: 1 },
    { n: 'تلفزيون', w: 100, h: 6, c: 1 },
    { n: 'مروحة', w: 60, h: 8, c: 1 },
    { n: 'لمبات LED', w: 10, h: 6, c: 6 },
    { n: 'مكواة', w: 1000, h: 1, c: 0 },
    { n: 'ميكروويف', w: 1200, h: 1, c: 0 },
    { n: 'راوتر', w: 10, h: 24, c: 1 },
    { n: 'كمبيوتر', w: 250, h: 4, c: 0 }
  ];
  var devices = [];
  try { devices = JSON.parse(localStorage.getItem('eb_devices') || 'null') || null; } catch (e) { devices = null; }
  if (!devices || !devices.length) devices = DEFAULT_DEVICES.map(function (d) { return Object.assign({}, d); });

  function saveDevices() { try { localStorage.setItem('eb_devices', JSON.stringify(devices)); } catch (e) {} }

  function deviceKwh(d) { return (num(d.w) / 1000) * num(d.h) * 30 * num(d.c); }

  function renderDevices() {
    var list = $('#deviceList');
    list.innerHTML = '';
    devices.forEach(function (d, i) {
      var row = document.createElement('div');
      row.className = 'dev';
      row.innerHTML =
        '<div class="nm">' +
          (d.custom ? '<input class="dn" type="text" value="' + String(d.n).replace(/"/g, '&quot;') + '" aria-label="اسم الجهاز">'
                    : '<b>' + d.n + '</b>') +
          '<small>' + kf(deviceKwh(d)) + ' ك.و.س/شهر</small>' +
        '</div>' +
        '<button class="del" aria-label="حذف">✕</button>' +
        '<div class="ctrls">' +
          '<label><i>وات</i><input class="dw" type="number" inputmode="numeric" min="0" value="' + num(d.w) + '"></label>' +
          '<label><i>ساعة/يوم</i><input class="dh" type="number" inputmode="numeric" min="0" value="' + num(d.h) + '"></label>' +
          '<label><i>عدد</i><input class="dc" type="number" inputmode="numeric" min="0" value="' + num(d.c) + '"></label>' +
        '</div>';
      row.querySelector('.dw').addEventListener('input', function (e) { devices[i].w = num(e.target.value); saveDevices(); renderDevices(); });
      row.querySelector('.dh').addEventListener('input', function (e) { devices[i].h = num(e.target.value); saveDevices(); renderDevices(); });
      row.querySelector('.dc').addEventListener('input', function (e) { devices[i].c = num(e.target.value); saveDevices(); renderDevices(); });
      var dn = row.querySelector('.dn');
      if (dn) dn.addEventListener('input', function (e) { devices[i].n = e.target.value || 'جهاز'; saveDevices(); });
      row.querySelector('.del').addEventListener('click', function () { devices.splice(i, 1); saveDevices(); renderDevices(); });
      list.appendChild(row);
    });

    var total = devices.reduce(function (s, d) { return s + deviceKwh(d); }, 0);
    var b = bill(total);
    $('#devTotal').className = 'result';
    $('#devTotal').innerHTML =
      '<span>الاستهلاك الشهري التقديري</span>' +
      '<span class="big">' + kf(total) + ' ك.و.س</span>' +
      '<span class="sub">يعني فاتورة حوالي ' + money(b.total) + ' جنيه</span>';

    var items = devices.map(function (d) {
      var k = deviceKwh(d);
      var marginal = b.total - bill(Math.max(0, total - k)).total;
      return { n: d.n, k: k, cost: marginal, share: total > 0 ? (k / total) * 100 : 0 };
    }).filter(function (x) { return x.k > 0; }).sort(function (a, b2) { return b2.cost - a.cost; });

    var html = '<table class="tariff"><tr><th>الجهاز</th><th>ك.و.س</th><th>بيزود الفاتورة</th></tr>';
    items.forEach(function (x) {
      html += '<tr><td>' + x.n + '</td><td>' + kf(x.k) + '</td><td>' + money(x.cost) + ' ج</td></tr>';
    });
    html += '</table><p class="tiny">العمود الأخير معناه: لو شلت الجهاز ده لوحده من استهلاكك، الفاتورة تنقص بالرقم ده. الأرقام تقديرية على حسب قدرة الجهاز الفعلية.</p>';
    $('#devBreak').innerHTML = html;
    $('#devBreak').classList.remove('hidden');
  }
  $('#addDevice').addEventListener('click', function () {
    devices.push({ n: 'جهاز جديد', w: 100, h: 1, c: 1, custom: true });
    saveDevices(); renderDevices();
  });
  $('#devToCalc').addEventListener('click', function () {
    var total = devices.reduce(function (s, d) { return s + deviceKwh(d); }, 0);
    kwhInput.value = Math.round(total);
    renderCalc();
    stack = ['home', 'calc'];
    show('calc', false);
  });

  /* ---------- مقارنة الشهور ---------- */
  function renderCompare() {
    var now = num($('#mNow').value), prev = num($('#mPrev').value);
    var el = $('#cmpResult');
    if (!now || !prev) { el.className = 'result empty'; el.textContent = 'اكتب الرقمين للمقارنة'; return; }
    var bn = bill(now), bp = bill(prev);
    var dk = now - prev, dm = bn.total - bp.total;
    var up = dm > 0;
    el.className = 'result';
    el.innerHTML =
      '<span>فرق الفاتورة</span>' +
      '<span class="big" style="color:' + (up ? '#ff9b6a' : '#7ce08a') + '">' + (up ? 'زيادة ' : 'نقص ') + money(Math.abs(dm)) + ' جنيه</span>' +
      '<span class="sub">' + (up ? 'زودت ' : 'قللت ') + kf(Math.abs(dk)) + ' ك.و.س · الشهر ده ' + money(bn.total) + ' ج · اللي فات ' + money(bp.total) + ' ج</span>' +
      '<span class="tier">الشريحة ' + bn.tier + ' بدل ' + bp.tier + '</span>';
  }
  $('#mNow').addEventListener('input', renderCompare);
  $('#mPrev').addEventListener('input', renderCompare);

  function getMonths() {
    try { return JSON.parse(localStorage.getItem('eb_months') || '[]'); } catch (e) { return []; }
  }
  function renderMonths() {
    var ms = getMonths(), box = $('#savedMonths');
    box.innerHTML = '';
    if (!ms.length) { box.innerHTML = '<span class="pill">مفيش شهور محفوظة</span>'; return; }
    ms.forEach(function (m, i) {
      var p = document.createElement('button');
      p.className = 'pill';
      p.innerHTML = m.label + ' <b>' + kf(m.kwh) + '</b>';
      p.addEventListener('click', function () { $('#mPrev').value = m.kwh; renderCompare(); });
      box.appendChild(p);
    });
  }
  $('#saveMonth').addEventListener('click', function () {
    var label = ($('#saveLabel').value || '').trim();
    var kwh = num($('#mNow').value);
    if (!kwh) { $('#saveLabel').placeholder = 'اكتب الاستهلاك الأول'; return; }
    var ms = getMonths();
    ms.unshift({ label: label || ('شهر ' + (ms.length + 1)), kwh: kwh, t: Date.now() });
    try { localStorage.setItem('eb_months', JSON.stringify(ms.slice(0, 12))); } catch (e) {}
    $('#saveLabel').value = '';
    renderMonths();
  });

  /* ---------- النصائح ---------- */
  var TIPS = [
    'التكييف على 25 أو 26 درجة بدل 18 بيوفر كهرباء كتير، وكل درجة أقل بتزود الاستهلاك.',
    'نضّف فلتر التكييف كل شهرين، الفلتر المسدود بيخلي الموتور يشتغل أكتر.',
    'السخان الكهربائي من أكبر الأجهزة استهلاكًا. شغّله قبل الاستخدام بساعة واقفله بعده.',
    'شغّل الغسالة والغسالة الأطباق على حمولة كاملة بدل مرات كتير بنص حمولة.',
    'غيّر اللمبات العادية بـ LED، بتستهلك أقل بكثير ونفس الإضاءة.',
    'اقفل الرسيفر والتلفزيون والراوتر من الفيشة قبل السفر، الاستعداد لوحده بيستهلك.',
    'الثلاجة محتاجة تهوية: ابعدها عن الحيطة حوالي 10 سم وبعيد عن البوتاجاز والشمس.',
    'غطّي الحلة وقت الطبيخ، بتسلق أسرع وبتوفر غاز وكهرباء.',
    'اقرأ العداد أول كل شهر واكتب الرقم، تعرف استهلاكك الحقيقي بدل ما تتفاجئ بالفاتورة.',
    'راقب رقم 1000 ك.و.س: أي كيلو فوقه بيخلي كل الحساب بسعر الشريحة السابعة، والفاتورة بتنط.'
  ];
  function renderTips() {
    var ul = $('#tipsList');
    ul.innerHTML = TIPS.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  /* ---------- شاشة التعريفة ---------- */
  function renderTariff() {
    $('#tariffNote').textContent = 'الأسعار دي هي التعريفة المطبقة على الاستهلاك المنزلي من فاتورة ' + C.tariffLabel + '. الشريحة الأولى ثابتة بدون زيادة.';
    var html = '<tr><th>الشريحة</th><th>ك.و.س/شهر</th><th>السعر للكيلو</th></tr>';
    C.tiers.forEach(function (t, i) {
      var range = (t.upTo === null) ? ('أكتر من ' + kf(t.from - 1)) : (kf(t.from) + ' - ' + kf(t.upTo));
      html += '<tr><td>' + (i + 1) + '</td><td>' + range + '</td><td>' + t.price.toFixed(3) + ' ج</td></tr>';
    });
    $('#tariffTable').innerHTML = html;

    var h2 = '<tr><th>الشريحة</th><th>مقابل خدمة العملاء</th></tr>';
    C.csFees.forEach(function (f, i) {
      h2 += '<tr><td>' + (i + 1) + '</td><td>' + f + ' ج/شهر</td></tr>';
    });
    $('#csTable').innerHTML = h2;
    $('#tariffSrc').textContent = 'المصدر: وزارة الكهرباء والطاقة المتجددة، التعريفة المعلنة في أغسطس 2026. آخر تحديث للتعريفة: ' + C.tariffUpdated + '.';
  }

  /* ---------- الإعلانات ---------- */
  function initAds() {
    var id = C.adUnits && C.adUnits.banner;
    if (!id) return;
    var cap = window.Capacitor;
    if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
    var P = (cap.Plugins && cap.Plugins.AdMob) || null;
    if (!P) return;
    var slot = $('#adSlot');
    slot.style.height = '52px';
    try {
      Promise.resolve(P.initialize({ initializeForTesting: false }))
        .then(function () {
          return P.showBanner({
            adId: id,
            position: 'BOTTOM_CENTER',
            margin: 0,
            isTesting: false,
            adSize: 'ADAPTIVE_BANNER'
          });
        })
        .catch(function () { slot.style.height = '0px'; });
    } catch (e) { slot.style.height = '0px'; }
  }

  /* ---------- تشغيل ---------- */
  $('#appName').textContent = C.name;
  $('#tariffLine').textContent = C.tariffLabel;
  document.title = C.name;
  renderCalc();
  renderDevices();
  renderCompare();
  renderMonths();
  renderTips();
  renderTariff();
  initAds();
})();
