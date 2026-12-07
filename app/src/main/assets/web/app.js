'use strict';
/* BoxPhone — v86 tabanlı, tamamen çevrimdışı sanal makine yöneticisi */

const $ = (id) => document.getElementById(id);
const BUILTIN = { file: 'duman-os-0.22.0.iso', name: 'DUMAN OS 0.22.0', kind: 'cdrom' };

/* ---------- Depolama: VM listesi localStorage, imajlar IndexedDB ---------- */
const LS_KEY = 'boxphone.vms.v2';
function loadVms() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { return []; }
}
function saveVms(v) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(v)); } catch (e) { /* kota */ }
}
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('boxphone', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbOp(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction('files', mode);
    const req = fn(tx.objectStore('files'));
    tx.oncomplete = () => res(req && req.result);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
}
const idbPut = (k, blob) => idbOp('readwrite', (s) => s.put(blob, k));
const idbGet = (k) => idbOp('readonly', (s) => s.get(k));
const idbDel = (k) => idbOp('readwrite', (s) => s.delete(k));

/* ---------- Liste ---------- */
let vms = loadVms();
const KIND_TR = { cdrom: 'ISO', floppy: 'Disket', hdd: 'Disk' };

function fmtSize(n) {
  if (!n) return '';
  return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB';
}

function renderList() {
  const box = $('vmList');
  box.innerHTML = '';
  $('emptyHint').hidden = vms.length > 0;
  for (const vm of vms) {
    const card = document.createElement('div');
    card.className = 'card';
    const meta = document.createElement('div');
    meta.className = 'meta';
    const b = document.createElement('b');
    b.textContent = vm.name;
    const s = document.createElement('span');
    s.textContent = [KIND_TR[vm.kind] || 'ISO', vm.ram + ' MB RAM',
      vm.source === 'builtin' ? 'yerleşik' : (vm.fileName || '') + ' ' + fmtSize(vm.size)].join(' · ');
    meta.append(b, s);

    const run = document.createElement('button');
    run.className = 'btn primary small';
    run.textContent = 'Başlat';
    run.onclick = () => startVm(vm);

    const del = document.createElement('button');
    del.className = 'btn small danger';
    del.textContent = 'Sil';
    let armed = false;
    del.onclick = async () => {
      if (!armed) {
        armed = true; del.textContent = 'Emin misin?';
        setTimeout(() => { armed = false; del.textContent = 'Sil'; }, 3000);
        return;
      }
      vms = vms.filter((x) => x.id !== vm.id);
      saveVms(vms);
      if (vm.source === 'file') { try { await idbDel(vm.id); } catch (e) { /* yoksay */ } }
      renderList();
    };
    card.append(meta, run, del);
    box.append(card);
  }
}

/* ---------- Yeni VM ---------- */
let pendingFile = null;
const dlg = $('newDlg');

function openNew() {
  pendingFile = null;
  $('fName').value = '';
  $('fSource').value = 'builtin';
  $('fileRow').hidden = true;
  $('pickedName').textContent = 'Seçilmedi';
  $('fName').value = BUILTIN.name;
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
}
function closeNew() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }

$('btnNew').onclick = openNew;
$('btnCancel').onclick = closeNew;
$('fSource').onchange = () => {
  const f = $('fSource').value === 'file';
  $('fileRow').hidden = !f;
  if (!f) $('fName').value = BUILTIN.name;
};
$('btnPick').onclick = () => $('filePicker').click();
$('filePicker').onchange = () => {
  const f = $('filePicker').files[0];
  pendingFile = f || null;
  $('pickedName').textContent = f ? f.name + ' (' + fmtSize(f.size) + ')' : 'Seçilmedi';
  if (f) {
    if (!$('fName').value || $('fName').value === BUILTIN.name) $('fName').value = f.name.replace(/\.[^.]+$/, '');
    const n = f.name.toLowerCase();
    if (/\.(img|ima|flp)$/.test(n) && f.size <= 2949120) $('fKind').value = 'floppy';
    else if (/\.iso$/.test(n)) $('fKind').value = 'cdrom';
  }
};

$('newForm').onsubmit = async (ev) => {
  ev.preventDefault();
  const name = $('fName').value.trim() || 'VM';
  const ram = parseInt($('fRam').value, 10) || 64;
  const id = 'vm' + Date.now().toString(36);
  let vm;
  if ($('fSource').value === 'builtin') {
    vm = { id, name, ram, source: 'builtin', kind: BUILTIN.kind, fileName: BUILTIN.file };
  } else {
    if (!pendingFile) { $('pickedName').textContent = 'Önce bir dosya seçin!'; return; }
    $('pickedName').textContent = 'Kopyalanıyor…';
    try {
      await idbPut(id, pendingFile);
    } catch (e) {
      $('pickedName').textContent = 'Kaydedilemedi (yer yok?): ' + (e && e.message || e);
      return;
    }
    vm = { id, name, ram, source: 'file', kind: $('fKind').value, fileName: pendingFile.name, size: pendingFile.size };
  }
  vms.unshift(vm);
  saveVms(vms);
  renderList();
  closeNew();
};

/* ---------- Tuş eşleme (PS/2 set 1) ---------- */
const SC = {};      // karakter -> [scancode, shift]
(function buildMap() {
  const rows = [
    ['1234567890-=', '!@#$%^&*()_+', 0x02],
    ['qwertyuiop[]', 'QWERTYUIOP{}', 0x10],
    ["asdfghjkl;'`", 'ASDFGHJKL:"~', 0x1e],
    ['zxcvbnm,./', 'ZXCVBNM<>?', 0x2c],
  ];
  for (const [lo, up, base] of rows) {
    for (let i = 0; i < lo.length; i++) {
      SC[lo[i]] = [base + i, false];
      SC[up[i]] = [base + i, true];
    }
  }
  SC['\\'] = [0x2b, false]; SC['|'] = [0x2b, true];
  SC[' '] = [0x39, false];
  SC['\n'] = [0x1c, false]; SC['\r'] = [0x1c, false]; SC['\t'] = [0x0f, false];
})();
const SPECIAL = {
  Enter: [0x1c], Backspace: [0x0e], Escape: [0x01], Tab: [0x0f],
  ArrowUp: [0xe0, 0x48], ArrowDown: [0xe0, 0x50], ArrowLeft: [0xe0, 0x4b], ArrowRight: [0xe0, 0x4d],
  Delete: [0xe0, 0x53], Home: [0xe0, 0x47], End: [0xe0, 0x4f], PageUp: [0xe0, 0x49], PageDown: [0xe0, 0x51],
};
const CTRL = 0x1d, LSHIFT = 0x2a;

let emu = null;
let ctrlSticky = false;

function press(codes) {          // tuş bas+bırak (E0 önekini destekler)
  const out = [];
  const e0 = codes.length === 2;
  const sc = codes[codes.length - 1];
  if (e0) out.push(0xe0);
  out.push(sc);
  if (e0) out.push(0xe0);
  out.push(sc | 0x80);
  return out;
}
function sendScancodes(arr) {
  if (emu && arr.length) emu.keyboard_send_scancodes(arr);
}
function sendChar(ch, ctrl) {
  const m = SC[ch];
  if (!m) return;
  let out = [];
  if (ctrl) out.push(CTRL);
  if (m[1]) out.push(LSHIFT);
  out = out.concat(press([m[0]]));
  if (m[1]) out.push(LSHIFT | 0x80);
  if (ctrl) out.push(CTRL | 0x80);
  sendScancodes(out);
}
function setCtrl(on) {
  ctrlSticky = on;
  $('btnCtrl').classList.toggle('on', on);
}
function sendText(text) {
  if (!emu) return;
  if ($('chkSerialIn').checked) {
    emu.serial0_send(text.replace(/\n/g, '\r'));
    return;
  }
  for (const ch of text) {
    sendChar(ch.length === 1 && SC[ch] ? ch : ch.toLowerCase(), ctrlSticky);
    if (ctrlSticky) setCtrl(false);
  }
}
function sendSpecial(name) {
  if (!emu) return;
  if ($('chkSerialIn').checked) {
    const m = { Enter: '\r', Backspace: '\x7f', Tab: '\t', Escape: '\x1b',
      ArrowUp: '\x1b[A', ArrowDown: '\x1b[B', ArrowRight: '\x1b[C', ArrowLeft: '\x1b[D' };
    if (m[name]) emu.serial0_send(m[name]);
    return;
  }
  const c = SPECIAL[name];
  if (c) sendScancodes(press(c));
}

/* ---------- Seri konsol ---------- */
let serialBuf = '';
let serialDirty = false;
function serialPush(b) {
  if (b === 13) return;
  if (b === 8 || b === 127) serialBuf = serialBuf.slice(0, -1);
  else serialBuf += (b === 10 || (b >= 32 && b < 127)) ? String.fromCharCode(b) : '';
  if (serialBuf.length > 20000) serialBuf = serialBuf.slice(-15000);
  if (!serialDirty) {
    serialDirty = true;
    requestAnimationFrame(() => {
      serialDirty = false;
      const el = $('serialLog');
      if ($('serialPanel').hidden) return;
      el.textContent = serialBuf;
      el.scrollTop = el.scrollHeight;
    });
  }
}

/* ---------- Çalıştırma ---------- */
function setState(txt, cls) {
  const c = $('runState');
  c.textContent = txt;
  c.className = 'chip' + (cls ? ' ' + cls : '');
}
let fitTimer = null;
function fitScreen() {
  const div = $('screen').firstElementChild;
  const wrap = $('screenWrap');
  if (!div) return;
  if (div.style.display === 'none') { wrap.style.height = ''; div.style.transform = ''; return; }
  const nat = div.scrollWidth;
  const avail = wrap.clientWidth;
  if (nat > 0 && avail > 0) {
    const k = Math.min(1.6, avail / nat);
    div.style.transform = 'scale(' + k + ')';
    wrap.style.height = Math.ceil(div.offsetHeight * k) + 'px';
  }
}

async function startVm(vm) {
  $('listView').hidden = true;
  $('runView').hidden = false;
  $('runTitle').textContent = vm.name;
  $('screen').innerHTML = '<div></div><canvas></canvas>';
  $('btnPause').textContent = '⏸ Duraklat';
  serialBuf = ''; $('serialLog').textContent = '';
  setState('Başlıyor…');

  const V = window.V86 || window.V86Starter;
  if (!V) { setState('v86 yüklenemedi', 'err'); return; }

  const opts = {
    wasm_path: 'v86/v86.wasm',
    memory_size: vm.ram * 1024 * 1024,
    vga_memory_size: 8 * 1024 * 1024,
    screen_container: $('screen'),
    bios: { url: 'v86/seabios.bin' },
    vga_bios: { url: 'v86/vgabios.bin' },
    autostart: true,
    disable_keyboard: true,     // girişi kendimiz yönetiyoruz (ekran klavyesi)
  };
  const slot = { cdrom: 'cdrom', floppy: 'fda', hdd: 'hda' }[vm.kind] || 'cdrom';
  try {
    if (vm.source === 'builtin') {
      opts[slot] = { url: vm.fileName };
    } else {
      const blob = await idbGet(vm.id);
      if (!blob) throw new Error('İmaj bulunamadı; VM’i silip yeniden ekleyin.');
      opts[slot] = { buffer: new File([blob], vm.fileName || 'image') };
    }
    emu = new V(opts);
  } catch (e) {
    setState('Hata: ' + (e && e.message || e), 'err');
    emu = null;
    return;
  }
  emu.add_listener('emulator-ready', () => setState('Çalışıyor', 'run'));
  emu.add_listener('serial0-output-byte', serialPush);
  setTimeout(() => { if ($('runState').textContent === 'Başlıyor…') setState('Çalışıyor', 'run'); }, 2500);
  clearInterval(fitTimer);
  fitTimer = setInterval(fitScreen, 400);
}

async function stopVm() {
  clearInterval(fitTimer);
  const e = emu; emu = null;
  setCtrl(false);
  if (e) { try { await e.destroy(); } catch (x) { /* yoksay */ } }
  $('screen').innerHTML = '<div></div><canvas></canvas>';
  $('screenWrap').style.height = '';
  $('serialPanel').hidden = true;
  $('runView').hidden = true;
  $('listView').hidden = false;
}

/* ---------- Çalışma ekranı düğmeleri ---------- */
$('btnStop').onclick = stopVm;
$('btnPause').onclick = () => {
  if (!emu) return;
  if (emu.is_running()) { emu.stop(); $('btnPause').textContent = '▶ Devam'; setState('Duraklatıldı'); }
  else { emu.run(); $('btnPause').textContent = '⏸ Duraklat'; setState('Çalışıyor', 'run'); }
};
$('btnReset').onclick = () => { if (emu) emu.restart(); };
$('btnSerial').onclick = () => {
  const p = $('serialPanel');
  p.hidden = !p.hidden;
  $('btnSerial').classList.toggle('on', !p.hidden);
  if (!p.hidden) { $('serialLog').textContent = serialBuf; }
};
$('serialForm').onsubmit = (ev) => {
  ev.preventDefault();
  const v = $('serialInput').value;
  if (emu) emu.serial0_send(v + '\r');
  $('serialInput').value = '';
};
/* Düğmeler odağı çalmasın: ekran klavyesi açık kalsın */
$('keyRow').addEventListener('pointerdown', (ev) => { if (ev.target.dataset && ev.target.dataset.k !== 'kbd') ev.preventDefault(); });
$('keyRow').addEventListener('click', (ev) => {
  const k = ev.target && ev.target.dataset && ev.target.dataset.k;
  if (!k) return;
  if (k === 'kbd') { $('kb').focus(); return; }
  if (k === 'Ctrl') { setCtrl(!ctrlSticky); return; }
  sendSpecial(k);
});
$('screenWrap').addEventListener('click', () => $('kb').focus());

/* Ekran klavyesi: yazılan metni VM'e gönder */
$('kb').addEventListener('input', () => {
  const t = $('kb').value;
  $('kb').value = '';
  if (t) sendText(t);
});
/* Fiziksel klavye / özel tuşlar (keyCode 229 = ekran klavyesi, 'input' olayı halleder) */
$('kb').addEventListener('keydown', (ev) => {
  if (ev.keyCode === 229) return;
  if (SPECIAL[ev.key]) { sendSpecial(ev.key); ev.preventDefault(); return; }
  if (ev.key && ev.key.length === 1) {
    if ($('chkSerialIn').checked) { emu && emu.serial0_send(ev.ctrlKey ? String.fromCharCode(ev.key.toUpperCase().charCodeAt(0) & 31) : ev.key); }
    else sendChar(ev.key, ev.ctrlKey || ctrlSticky);
    if (ctrlSticky) setCtrl(false);
    ev.preventDefault();
  }
});

/* Android geri tuşu */
window.__back = function () {
  if (dlg.open) { closeNew(); return true; }
  if (!$('runView').hidden) { stopVm(); return true; }
  return false;
};

renderList();
