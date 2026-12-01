/* ==========================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : โหลด products.json, แสดงการ์ด, กรองตาม mood
   - order.html   : เติม #items / #total จาก URL, ส่งออเดอร์ไป Apps Script
   - admin.html   : ดึง CSV จาก Google Sheet มาแสดงเป็นตาราง
   ========================================================== */

(function () {
  'use strict';

  // ---------- ค่าคงที่ ----------
  var PRODUCTS_URL = 'products.json';

  var APPS_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycby01SIXun_qkl93SuozfUXdbneDDn1x_eMY7amyKE0uBbYxRDp6QTyib1AyrxgKyuMe/exec';

  var SHEET_CSV_URL =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTUuvs1QaFFnu2dwlAICMF0WYjJGddSt1PNtVSxTaG4kfucgvwQVxaRovSL9Twm5mx2d63sIUzlQFa7/pub?gid=0&single=true&output=csv';

  var MOODS = [
    { key: 'all',       label: 'ทั้งหมด' },
    { key: 'fresh',     label: 'Fresh' },
    { key: 'sweet',     label: 'Sweet' },
    { key: 'confident', label: 'Confident' },
    { key: 'romance',   label: 'Romance' }
  ];

  var TYPE_LABELS = { spray: 'น้ำหอมฉีดตัว', rollon: 'โรลออน' };

  // ---------- ตัวช่วย ----------
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function formatPrice(n) {
    return Number(n).toLocaleString('th-TH');
  }

  // ==========================================================
  // 1) หน้า product.html
  // ==========================================================
  function initProductPage() {
    var filterBar = document.getElementById('filter-bar');
    var list = document.getElementById('product-list');
    if (!filterBar || !list) return;

    var products = [];
    var currentMood = 'all';

    function isValidMood(m) {
      return MOODS.some(function (x) { return x.key === m; });
    }

    function buildFilterBar() {
      filterBar.innerHTML = '';
      MOODS.forEach(function (m) {
        var btn = el('button', '', m.label);
        btn.type = 'button';
        btn.dataset.mood = m.key;
        btn.setAttribute('aria-pressed', 'false');
        // ปุ่ม "ทั้งหมด" ไม่มีจุดสี mood (ใช้สีทองเริ่มต้นใน CSS)
        if (m.key === 'all') btn.removeAttribute('data-mood');
        btn.dataset.filter = m.key;
        btn.addEventListener('click', function () { setMood(m.key); });
        filterBar.appendChild(btn);
      });
    }

    function updateFilterButtons() {
      var buttons = filterBar.querySelectorAll('button');
      Array.prototype.forEach.call(buttons, function (b) {
        b.setAttribute('aria-pressed', b.dataset.filter === currentMood ? 'true' : 'false');
      });
    }

    function buildOrderLink(p) {
      var itemName = p.size ? p.name + ' ' + p.size : p.name;
      return 'order.html?item=' + encodeURIComponent(itemName) +
             '&price=' + encodeURIComponent(p.price);
    }

    function buildCard(p) {
      var card = el('article', 'product-card');
      card.dataset.mood = p.mood;

      var imgWrap = el('div', 'product-card__image');
      var img = document.createElement('img');
      img.src = p.image;
      img.alt = p.name;
      img.loading = 'lazy';
      imgWrap.appendChild(img);

      var title = el('h3', 'product-card__title', p.name);

      var metaParts = [TYPE_LABELS[p.type] || p.type];
      if (p.size) metaParts.push(p.size);
      var meta = el('p', 'product-card__meta', metaParts.join(' · '));

      var footer = el('div', 'product-card__footer');
      var price = el('span', 'price', formatPrice(p.price));
      price.appendChild(el('small', '', 'บาท'));

      var buy = el('a', 'btn btn--small', 'สั่งซื้อ');
      buy.href = buildOrderLink(p);

      footer.appendChild(price);
      footer.appendChild(buy);

      card.appendChild(imgWrap);
      card.appendChild(title);
      card.appendChild(meta);
      card.appendChild(footer);
      return card;
    }

    function render() {
      list.innerHTML = '';
      var visible = products.filter(function (p) {
        return currentMood === 'all' || p.mood === currentMood;
      });
      if (!visible.length) {
        list.appendChild(el('p', 'muted', 'ยังไม่มีสินค้าในหมวดนี้'));
        return;
      }
      visible.forEach(function (p) { list.appendChild(buildCard(p)); });
    }

    function setMood(mood) {
      currentMood = isValidMood(mood) ? mood : 'all';
      updateFilterButtons();
      render();
    }

    buildFilterBar();

    var params = new URLSearchParams(window.location.search);
    var initialMood = (params.get('mood') || 'all').toLowerCase();
    currentMood = isValidMood(initialMood) ? initialMood : 'all';
    updateFilterButtons();

    list.appendChild(el('p', 'muted', 'กำลังโหลดสินค้า...'));

    fetch(PRODUCTS_URL)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        products = Array.isArray(data) ? data : [];
        render();
      })
      .catch(function (err) {
        console.error(err);
        list.innerHTML = '';
        list.appendChild(el('p', 'muted', 'โหลดข้อมูลสินค้าไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง'));
      });
  }

  // ==========================================================
  // 2) หน้า order.html
  // ==========================================================
  function initOrderPage() {
    var form = document.getElementById('orderForm');
    if (!form) return;

    var itemsInput = document.getElementById('items');
    var totalInput = document.getElementById('total');

    // เติม items และ total จาก URL parameter ทันทีที่โหลดหน้า
    var params = new URLSearchParams(window.location.search);
    var item = params.get('item');
    var price = params.get('price');
    if (itemsInput && item) itemsInput.value = item;
    if (totalInput && price) totalInput.value = price;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var submitBtn = form.querySelector('[type="submit"]');

      var payload = {
        customerName: document.getElementById('customerName').value.trim(),
        contact: document.getElementById('contact').value.trim(),
        items: document.getElementById('items').value.trim(),
        total: document.getElementById('total').value.trim(),
        note: document.getElementById('note').value.trim()
      };

      if (submitBtn) submitBtn.disabled = true;

      fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify(payload)
      })
      .then(function () { window.location.href = 'thankyou.html'; })
      .catch(function (error) {
        console.error(error);
        alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
        if (submitBtn) submitBtn.disabled = false;
      });
    });
  }

  // ==========================================================
  // 3) หน้า admin.html
  // ==========================================================

  // parse CSV เอง: รองรับ "ข้อความในเครื่องหมายคำพูด", "" แทน ",
  // ลูกน้ำและขึ้นบรรทัดใหม่ภายในช่อง, และ \r\n
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;

    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // ตัด BOM

    for (var i = 0; i < text.length; i++) {
      var c = text[i];

      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else { inQuotes = false; }
        } else {
          field += c;
        }
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        row.push(field);
        field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += c;
      }
    }

    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function initAdminPage() {
    var tbody = document.querySelector('#ordersTable tbody');
    if (!tbody) return;

    var COLS = 6; // วันเวลา, ชื่อ, เบอร์/Line, รายการ, ยอดรวม, หมายเหตุ

    function showMessage(msg) {
      tbody.innerHTML = '';
      var tr = document.createElement('tr');
      var td = el('td', 'muted', msg);
      td.colSpan = COLS;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }

    showMessage('กำลังโหลดข้อมูล...');

    // ต่อ timestamp กันแคชของเบราว์เซอร์
    var url = SHEET_CSV_URL + '&_=' + Date.now();

    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text).filter(function (r) {
          return r.some(function (cell) { return cell.trim() !== ''; });
        });

        // ถ้าแถวแรกเป็นหัวตาราง (คอลัมน์ A ไม่มีตัวเลขวันที่) ให้ข้าม
        if (rows.length && !/\d/.test(rows[0][0] || '')) rows.shift();

        if (!rows.length) {
          showMessage('ยังไม่มีคำสั่งซื้อ');
          return;
        }

        // appendRow เพิ่มจากล่างขึ้นบน → กลับลำดับให้รายการล่าสุดขึ้นก่อน
        rows.reverse();

        tbody.innerHTML = '';
        rows.forEach(function (r) {
          var tr = document.createElement('tr');
          for (var i = 0; i < COLS; i++) {
            tr.appendChild(el('td', '', r[i] !== undefined ? r[i] : ''));
          }
          tbody.appendChild(tr);
        });
      })
      .catch(function (err) {
        console.error(err);
        showMessage('โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าอีกครั้ง');
      });
  }

  // ---------- เริ่มทำงาน (แต่ละฟังก์ชันจะทำงานเฉพาะหน้าที่มี element ของมัน) ----------
  function init() {
    initProductPage();
    initOrderPage();
    initAdminPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
