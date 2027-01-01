
// ===================== MEB ROBOT YUMURTA TOPLAMA SİMÜLATÖRÜ — ÇEKİRDEK v3 =====================
// Profiller, çok robotlu maç, çok kartlı (Mega+Nano) robotlar, kart pin kuralları, kontrol raporu.
const SIM = (() => {
'use strict';

const RULESETS = {
  '2026': { ad: '2026 (Antalya) — yeşil köşe, 2 dk', sure: 120, yesil: 3, ceza: false, ledCeza: true },
  '2025': { ad: '2025 (Kayseri) — ceza yumurtası, 3 dk', sure: 180, yesil: 0, ceza: true, ledCeza: false },
};
// Pil tipleri: hücre gerilimi (dolu/boş), iç direnç (Ω, hücre başına), varsayılan kapasite
const BATTERIES = {
  liion: { ad: 'Li-ion 18650 (3,7 V hücre)', hucre: 3.7, dolu: 4.15, bos: 3.3, rIc: 0.06, mah: 2400 },
  lipo: { ad: 'LiPo (3,7 V hücre)', hucre: 3.7, dolu: 4.2, bos: 3.5, rIc: 0.02, mah: 1500 },
  pil9v: { ad: '9 V kare pil (alkalin)', hucre: 9, dolu: 9.4, bos: 6.5, rIc: 1.7, mah: 500 },
  aa: { ad: 'AA kalem pil (alkalin, 1,5 V)', hucre: 1.5, dolu: 1.55, bos: 1.0, rIc: 0.15, mah: 2000 },
  nimh: { ad: 'AA şarjlı NiMH (1,2 V)', hucre: 1.2, dolu: 1.35, bos: 1.05, rIc: 0.03, mah: 2000 },
};
const RULES = { FIELD: 2.5, ZONE: 0.5, WALL_H: 0.08, EGG_R: 0.02, EGG_H: 0.02, MAX_DIM: 0.30, MAX_MASS: 5.0, MATCH_TIME: 180, G: 9.81 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function stripJsonComments(s) {
  let out = '', i = 0, inStr = false;
  while (i < s.length) {
    const c = s[i];
    if (inStr) { out += c; if (c === '\\') { out += s[i + 1] || ''; i += 2; continue; } if (c === '"') inStr = false; i++; continue; }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i += 2; continue; }
    out += c; i++;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}
const deepCopy = (o) => JSON.parse(JSON.stringify(o));

// ---------- Kartlar ----------
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const BOARDS = {
  Uno: { ad: 'Arduino Uno', A0: 14, nA: 6, analog: range(14, 19), digital: range(0, 19), pwm: [3, 5, 6, 9, 10, 11], servoTimer: [9, 10], i2c: [18, 19] },
  Nano: { ad: 'Arduino Nano', A0: 14, nA: 8, analog: range(14, 21), digital: range(0, 19), pwm: [3, 5, 6, 9, 10, 11], servoTimer: [9, 10], i2c: [18, 19] },
  Mega: { ad: 'Arduino Mega 2560', A0: 54, nA: 16, analog: range(54, 69), digital: range(0, 69), pwm: [...range(2, 13), 44, 45, 46], servoTimer: [44, 45, 46], i2c: [20, 21] },
};
const boardOf = (tip) => BOARDS[tip] || BOARDS.Uno;
function boardPinNum(s, tip) {
  const B = boardOf(tip); s = String(s).trim().toUpperCase();
  let m = s.match(/^A(\d+)$/); if (m) return B.A0 + +m[1];
  m = s.match(/^D?(\d+)$/); if (m) return +m[1];
  return null;
}
function pinLabel(n, tip) { const B = boardOf(tip); return n >= B.A0 && n < B.A0 + B.nA ? 'A' + (n - B.A0) : 'D' + n; }
// pin anahtarı = kartSırası*100 + pin
function resolvePin(ref, boards) {
  if (ref === null || ref === undefined || ref === '') return null;
  if (typeof ref === 'number') return ref;
  let s = String(ref).trim(), bi = 0; const m = s.match(/^([^:]+):(.+)$/);
  if (m) { bi = boards.findIndex(b => b.id.toLowerCase() === m[1].trim().toLowerCase()); if (bi < 0) return null; s = m[2]; }
  const n = boardPinNum(s, boards[bi] ? boards[bi].tip : 'Uno'); return n == null ? null : bi * 100 + n;
}
function keyLabel(key, boards) { const bi = Math.floor(key / 100), n = key % 100; const b = boards[bi] || { id: '?', tip: 'Uno' }; return (boards.length > 1 ? b.id + ':' : '') + pinLabel(n, b.tip); }

// ---------- Hazır değerler (yaklaşık, sunta zemin üzerinde) ----------
const TIRES = {
  kaucuk: { ad: 'Kauçuk (standart sarı TT tekerlek)', muS: 0.95, muK: 0.8, crr: 0.015 },
  silikon: { ad: 'Silikon (yumuşak, çok tutar)', muS: 1.2, muK: 1.0, crr: 0.022 },
  oring: { ad: 'O-ring kauçuk bant', muS: 0.9, muK: 0.75, crr: 0.012 },
  kopuk: { ad: 'Köpük / EVA', muS: 0.8, muK: 0.65, crr: 0.03 },
  plastik: { ad: 'Sert plastik (lastiksiz)', muS: 0.45, muK: 0.35, crr: 0.008 },
  ozel: { ad: 'Özel (kendim gireceğim)' },
};
const MOTORS = {
  'TT 1:48 6V': { ad: 'TT sarı motor 1:48 (6V, ~200 rpm)', volt: 6, rpm: 200, tork: 0.8, surt: 0.25, akim: 1.5, oran: 48, rotorJ: 6e-8 },
  'TT 1:120 6V': { ad: 'TT sarı motor 1:120 (6V, ~100 rpm)', volt: 6, rpm: 100, tork: 1.5, surt: 0.45, akim: 1.5, oran: 120, rotorJ: 6e-8 },
  'N20 6V 300': { ad: 'N20 mikro redüktörlü (6V, 300 rpm)', volt: 6, rpm: 300, tork: 0.35, surt: 0.08, akim: 0.7, oran: 50, rotorJ: 1e-8 },
  'N20 6V 100': { ad: 'N20 mikro redüktörlü (6V, 100 rpm)', volt: 6, rpm: 100, tork: 1.0, surt: 0.2, akim: 0.7, oran: 150, rotorJ: 1e-8 },
  'JGA25-370 12V 280': { ad: 'JGA25-370 (12V, 280 rpm)', volt: 12, rpm: 280, tork: 3.5, surt: 0.5, akim: 2.2, oran: 21, rotorJ: 2.5e-7 },
  'JGA25-370 12V 130': { ad: 'JGA25-370 (12V, 130 rpm)', volt: 12, rpm: 130, tork: 7.0, surt: 0.9, akim: 2.2, oran: 47, rotorJ: 2.5e-7 },
  'JGB37-520 12V 107': { ad: 'JGB37-520 (12V, 107 rpm)', volt: 12, rpm: 107, tork: 10, surt: 1.3, akim: 3.2, oran: 56, rotorJ: 8e-7 },
  'ozel': { ad: 'Özel (kendim gireceğim)' },
};
/* d0 + rd·I: akıma bağlı gerilim düşümü (L298N bipolar: ~1,2 V + 0,7 Ω; MOSFET sürücüler: Rds(on) toplamı).
   sonum: PWM'in kapalı anında akım nasıl söner — 'hizli' = motor serbest kalır (L298N'de EN pinine PWM, tek girişe PWM + diğeri LOW), 'yavas' = kısa devre freni (BTS7960, TB6612). */
const DRIVERS = {
  L298N: { ad: 'L298N', dusum: 1.9, d0: 1.2, rd: 0.7, sonum: 'hizli', maxA: 2, pins: ['en', 'in1', 'in2'] },
  L293D: { ad: 'L293D', dusum: 2.0, d0: 1.3, rd: 1.2, sonum: 'hizli', maxA: 0.6, pins: ['en', 'in1', 'in2'] },
  TB6612: { ad: 'TB6612FNG', dusum: 0.2, d0: 0, rd: 0.5, sonum: 'yavas', maxA: 1.2, pins: ['pwm', 'in1', 'in2'], stby: true },
  BTS7960: { ad: 'BTS7960 (IBT-2)', dusum: 0.1, d0: 0, rd: 0.032, sonum: 'yavas', maxA: 30, pins: ['en', 'rpwm', 'lpwm'] },
  L9110: { ad: 'L9110S', dusum: 0.4, d0: 0.15, rd: 0.6, sonum: 'hizli', maxA: 0.8, pins: ['ia', 'ib'] },
  DRV8833: { ad: 'DRV8833', dusum: 0.2, d0: 0, rd: 0.36, sonum: 'hizli', maxA: 1.2, pins: ['ia', 'ib'] },
  MX1508: { ad: 'MX1508', dusum: 0.3, d0: 0, rd: 0.5, sonum: 'hizli', maxA: 1.5, pins: ['ia', 'ib'] },
};
const SENSOR_TYPES = {
  'HC-SR04': { ad: 'HC-SR04 ultrasonik', pins: ['trig', 'echo'], ip: 'ultrasonik mesafe' },
  'IR_ENGEL': { ad: 'Kızılötesi engel (FC-51 / MZ80)', pins: ['pin'], ip: 'engel varken LOW (ters: true → HIGH)' },
  'TCRT5000': { ad: 'TCRT5000 zemin', pins: ['pin', 'dijital_pin'], ip: 'zemin rengi (analog)' },
  'TCS3200': { ad: 'TCS3200 renk', pins: ['s0', 's1', 's2', 's3', 'out'], ip: 'renk frekansı (pulseIn)' },
  'SHARP_IR': { ad: 'Sharp GP2Y0A21 mesafe', pins: ['pin'], ip: 'analog mesafe' },
  'BUTON': { ad: 'Buton / anahtar', pins: ['pin'], ip: 'deger: HIGH, LOW, KIRMIZIDA_HIGH, MAVIDE_HIGH' },
};

/* Yüzde ekleri (Türkçe ses uyumu): yuzdeEk(77) → "%77'si", yuzdeEk(26, 'nda') → "%26'sında". Sayının okunuşundaki son kelimeye göre. */
function yuzdeEk(n, hal) { n = Math.round(Math.abs(+n) || 0); const b = n % 10, o = Math.floor(n / 10) % 10;
  const iy = { 0: 'ı', 1: 'i', 2: 'si', 3: 'ü', 4: 'ü', 5: 'i', 6: 'sı', 7: 'si', 8: 'i', 9: 'u' }, io = { 1: 'u', 2: 'si', 3: 'u', 4: 'ı', 5: 'si', 6: 'ı', 7: 'i', 8: 'i', 9: 'ı' };
  let e = n === 0 ? 'ı' : b ? iy[b] : o ? io[o] : 'ü'; if (hal === 'nda') e += { 'ı': 'nda', 'i': 'nde', 'si': 'nde', 'sı': 'nda', 'u': 'nda', 'ü': 'nde' }[e]; return `%${n}'${e}`; }
const BASE_T = 'void|auto|int|long\\s+long|long|float|double|bool|boolean|byte|char|short|word|String|size_t|uint8_t|uint16_t|uint32_t|uint64_t|int8_t|int16_t|int32_t|int64_t|unsigned';
const TYPES = `(?:(?:static|inline|volatile|const|unsigned|signed|register)\\s+)*(?:${BASE_T})(?:\\s*[*&])?`;
const intKind = (m) => /long\s+long|u?int64_t/.test(m) ? 't' : /unsigned\s+long|uint32_t|size_t/.test(m) ? 'U' : /\blong\b|int32_t/.test(m) ? 'L' : /unsigned\s+char|\bbyte\b|uint8_t/.test(m) ? 'B' : /\bint8_t/.test(m) ? 't' : /unsigned|\bword\b|uint16_t/.test(m) ? 'W' : 'I';
const WRAPF = { t: '__i', U: '__wul', L: '__wl', B: '__wb', W: '__wu', I: '__wi' };
const isIntType = (m) => /\b(int|long|short|byte|word|unsigned|size_t|u?int\d+_t)\b/.test(m) && !/\b(float|double)\b/.test(m);
const GEN_BUILTINS = ['delay', 'delayMicroseconds', 'pulseIn', 'pulseInLong'];
const GEN_METHODS = ['ping_cm', 'ping', 'ping_in', 'ping_median', 'readStringUntil', 'readString', 'parseInt', 'parseFloat'];

function mask(src) {
  const lits = []; let out = '', i = 0;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') { out += ' '; i++; } continue; }
    if (c === '/' && n === '*') { out += '  '; i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i++; } out += '  '; i += 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; if (src[j] === '\n') break; j++; }
      lits.push(src.slice(i, j + 1)); out += `__S${lits.length - 1}__`; i = j + 1; continue;
    }
    out += c; i++;
  }
  return { code: out, lits };
}
function matchBracket(t, open) {
  const pairs = { '(': ')', '{': '}', '[': ']' }; const oc = t[open], cc = pairs[oc]; let d = 0;
  for (let i = open; i < t.length; i++) { if (t[i] === oc) d++; else if (t[i] === cc) { d--; if (d === 0) return i; } }
  return -1;
}
function splitTop(s, sep = ',') {
  const parts = []; let d = 0, cur = '';
  for (const ch of s) { if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--; if (ch === sep && d === 0) { parts.push(cur); cur = ''; } else cur += ch; }
  parts.push(cur); return parts;
}
function convParams(p) {
  if (!p.trim() || p.trim() === 'void') return '';
  return splitTop(p).map(x => {
    const eq = x.indexOf('='); const left = eq >= 0 ? x.slice(0, eq) : x; const def = eq >= 0 ? x.slice(eq) : '';
    const name = left.replace(/\[[^\]]*\]/g, '').trim().split(/[\s*&]+/).pop();
    return name + def;
  }).join(', ');
}
function findStmtEnd(t, k) { // depth-0 ';'
  let d = 0;
  for (let i = k; i < t.length; i++) { const c = t[i]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { d--; if (d < 0) return i - 1; } else if (c === ';' && d === 0) return i; }
  return t.length - 1;
}


/* C++ class → düz C: alanlar struct olur, metotlar "Sinif__metot(__self, ...)" fonksiyonlarına,
   yapıcı "Sinif__init(__self, ...)" olur. Global nesnelerin yapıcıları setup() başında çağrılır (C++'ta setup'tan önce çalışır). */
function flattenClasses(t, warnings) {
  const classes = {}; const re = /(?<![\w.])class\s+(\w+)\s*(?::\s*(?:public|private|protected)?\s*\w+\s*)?\{/g; let m;
  const out = []; let last = 0;
  while ((m = re.exec(t))) {
    const name = m[1], ob = t.indexOf('{', m.index + m[0].length - 1), cb = matchBracket(t, ob); if (cb < 0) continue;
    let end = cb + 1; const semi = t.slice(end).match(/^\s*;/); if (semi) end += semi[0].length;
    if (/:\s*(?:public|private|protected)?\s*\w+\s*\{$/.test(m[0])) warnings.push(`'${name}' sınıfı kalıtım kullanıyor: üst sınıfın metotları simülatörde yok.`);
    let body = t.slice(ob + 1, cb).replace(/\b(public|private|protected)\s*:/g, '');
    const C = { name, fields: [], inits: [], methods: [], ctors: [] }; let i = 0;
    while (i < body.length) {
      const rest = body.slice(i); const ws = rest.match(/^\s*/)[0].length; if (i + ws >= body.length) break; i += ws;
      let j = i, d = 0; while (j < body.length) { const c = body[j]; if (c === '(') d++; else if (c === ')') d--; else if (d === 0 && (c === ';' || c === '{')) break; j++; }
      const head = body.slice(i, j).trim();
      if (body[j] === '{') { const e = matchBracket(body, j); const fb = body.slice(j + 1, e); let k = e + 1; const sm = body.slice(k).match(/^\s*;/); if (sm) k += sm[0].length;
        const hm = head.match(/^([\s\S]*?)\b(~?\w+)\s*\(([^()]*)\)\s*(?:const\s*)?(?::([\s\S]*))?$/);
        if (hm) { if (hm[2] === name) C.ctors.push({ params: hm[3], initList: hm[4] || '', body: fb }); else if (hm[2][0] !== '~') C.methods.push({ ret: hm[1].replace(/\b(virtual|inline|static)\b/g, '').trim() || 'void', name: hm[2], params: hm[3], body: fb }); }
        i = k; continue; }
      if (head && !/\(/.test(head)) { const dm = head.replace(/\b(static|const|volatile|mutable)\b/g, ' ').match(/^([\w\s*&<>]+?)\s+([\s\S]+)$/);
        if (dm) for (const part of splitTop(dm[2])) { const pm = part.trim().match(/^[*&]?\s*(\w+)\s*((?:\[[^\]]*\])*)\s*(?:=\s*([\s\S]+))?$/); if (pm) { C.fields.push({ type: dm[1].trim(), name: pm[1], dims: pm[2] }); if (pm[3] !== undefined) C.inits.push(`__self.${pm[1]} = ${pm[3]};`); } } }
      else if (head && /\(/.test(head)) { const pm = head.match(/\b(\w+)\s*\(/); if (pm && pm[1] !== name) C.protos = (C.protos || []).concat(pm[1]); }
      i = j + 1;
    }
    classes[name] = C; out.push(t.slice(last, m.index)); out.push('\u0003' + name + '\u0003'); last = end;
  }
  if (!Object.keys(classes).length) return { t, setupInits: [] };
  out.push(t.slice(last)); t = out.join('');
  // Sınıf dışında tanımlanan metotlar: int Motor::iki() { ... }
  t = t.replace(/(?<![\w.])([\w][\w\s*&]*?)\s+(\w+)::(~?\w+)\s*\(([^()]*)\)\s*(?:const\s*)?(?::([^{]*))?\{/g, (all, ret, cn, mn, params, il) => {
    const C = classes[cn]; if (!C) return all; const ob = 0; return `\u0004${cn}\u0004${mn}\u0004${params}\u0004${il || ''}\u0004${ret}\u0004{`; });
  t = t.replace(/(?<![\w.])(\w+)::(\w+)\s*\(([^()]*)\)\s*(?::([^{]*))?\{/g, (all, cn, mn, params, il) => classes[cn] && cn === mn ? `\u0004${cn}\u0004${mn}\u0004${params}\u0004${il || ''}\u0004void\u0004{` : all);
  { let k; while ((k = t.indexOf('\u0004')) >= 0) { const parts = t.slice(k + 1).split('\u0004'); const [cn, mn, params, il, ret] = parts; const ob = t.indexOf('{', k + 1 + parts.slice(0, 5).join('\u0004').length); const cb = matchBracket(t, ob);
    const C = classes[cn]; const fb = t.slice(ob + 1, cb); if (mn === cn) C.ctors.push({ params, initList: il, body: fb }); else C.methods.push({ ret: ret.trim(), name: mn, params, body: fb }); t = t.slice(0, k) + t.slice(cb + 1); } }
  const memberRx = (C, shadow) => { const names = C.fields.map(f => f.name).filter(n => !shadow.has(n)); return names.length ? new RegExp(`(?<![\\w.$>])(${names.join('|')})\\b(?!\\s*\\()`, 'g') : null; };
  const methodNames = (C) => C.methods.map(x => x.name).concat(C.protos || []);
  const fixBody = (C, body, params) => { const shadow = new Set(splitTop(params).map(x => (x.split('=')[0].replace(/\[[^\]]*\]/g, '').trim().split(/[\s*&]+/).pop() || '')).filter(Boolean));
    body = body.replace(/\bthis\s*->\s*/g, '__self.').replace(/\(\s*\*\s*this\s*\)\s*\./g, '__self.');
    const rx = memberRx(C, shadow); if (rx) body = body.replace(rx, '__self.$1');
    const mn = methodNames(C); if (mn.length) body = body.replace(new RegExp(`(?<![\\w.$>])(${mn.join('|')})\\s*\\(\\s*(\\)?)`, 'g'), (a, n, close) => `${C.name}__${n}(__self${close ? ')' : ', '}`);
    return body; };
  const flat = Object.values(classes).map(C => {
    let s2 = `struct ${C.name} { ${C.fields.map(f => `${f.type} ${f.name}${f.dims};`).join(' ')} };\n`;
    const ctors = C.ctors.length ? C.ctors : [{ params: '', initList: '', body: '' }];
    for (const k of ctors) { const il = splitTop(k.initList || '').map(x => x.trim()).filter(Boolean).map(x => { const q = x.match(/^(\w+)\s*[({]([\s\S]*)[)}]$/); return q ? `__self.${q[1]} = ${q[2]};` : ''; }).join(' ');
      s2 += `void ${C.name}__init(${C.name} __self${k.params.trim() && k.params.trim() !== 'void' ? ', ' + k.params : ''}) { ${C.inits.join(' ')} ${il} ${fixBody(C, k.body, k.params)} }\n`; }
    for (const f of C.methods) s2 += `${f.ret} ${C.name}__${f.name}(${C.name} __self${f.params.trim() && f.params.trim() !== 'void' ? ', ' + f.params : ''}) {${fixBody(C, f.body, f.params)}}\n`;
    return [C.name, s2]; });
  for (const [cn, s2] of flat) t = t.replace('\u0003' + cn + '\u0003', s2);
  // Nesne bildirimleri ve metot çağrıları
  const inst = {}; const setupInits = [];
  for (const cn of Object.keys(classes)) {
    t = t.replace(new RegExp(`(?<![\\w.])${cn}\\s*\\*\\s*(\\w+)\\s*=\\s*&?\\s*(\\w+)\\s*;`, 'g'), (a, v, src) => { inst[v] = cn; return `${cn} ${v} = ${src};`; });
    t = t.replace(new RegExp(`(?<![\\w.:])${cn}\\s+(?!__init|__)([^;(){}]+?(?:\\([^;{}]*\\))?(?:\\s*,\\s*\\w+\\s*(?:\\([^;{}]*\\))?)*)\\s*;`, 'g'), (a, decls, off, str) => {
      const depth = (str.slice(0, off).match(/\{/g) || []).length - (str.slice(0, off).match(/\}/g) || []).length;
      const res = []; for (const d of splitTop(decls)) { const q = d.trim().match(/^(\w+)\s*(\[[^\]]*\])?\s*(?:\(([\s\S]*)\))?$/); if (!q) return a; inst[q[1]] = cn;
        if (q[2]) { res.push(`struct ${cn} ${q[1]}${q[2]};`); continue; }
        res.push(`struct ${cn} ${q[1]};`); const call = `${cn}__init(${q[1]}${q[3] && q[3].trim() ? ', ' + q[3] : ''});`; if (depth > 0) res.push(call); else setupInits.push(call); }
      return res.join(' '); });
  }
  const names = Object.keys(inst); if (names.length) {
    t = t.replace(new RegExp(`(?<![\\w.$])(${names.join('|')})((?:\\s*\\[[^\\]]*\\])?)\\s*(?:\\.|->)\\s*(\\w+)\\s*\\(\\s*(\\)?)`, 'g'), (a, v, idx, mn, close) => { const C = classes[inst[v]]; if (!methodNames(C).includes(mn)) return a; return `${C.name}__${mn}(${v}${idx}${close ? ')' : ', '}`; });
    t = t.replace(new RegExp(`(?<![\\w.$])(${names.join('|')})\\s*->`, 'g'), '$1.');
  }
  if (setupInits.length) { const sm = t.match(/void\s+setup\s*\(\s*\)\s*\{/); if (sm) t = t.replace(sm[0], sm[0] + ' ' + setupInits.join(' ')); else warnings.push('Global nesnelerin yapıcıları setup() bulunamadığı için çağrılmadı.'); }
  return { t, setupInits };
}

function transpile(src) {
  let { code: t, lits } = mask(src.replace(/\r/g, ''));
  const warnings = [];
  // 1) Ön işlemci
  t = t.split('\n').map(line => {
    let m;
    if (/^\s*#\s*include/.test(line)) return '';
    if ((m = line.match(/^\s*#\s*define\s+(\w+)\(([^)]*)\)\s*(.*)$/))) return `const ${m[1]} = (${m[2]}) => (${m[3].replace(/;\s*$/, '')});`;
    if ((m = line.match(/^\s*#\s*define\s+(\w+)\s*(.*)$/))) { const v = m[2].replace(/;\s*$/, '').trim(); return `const ${m[1]} = ${v === '' ? '1' : '(' + v + ')'};`; }
    if (/^\s*#/.test(line)) { warnings.push('Yok sayılan satır: ' + line.trim()); return ''; }
    return line;
  }).join('\n');
  // 1a) class → düz C
  ({ t } = flattenClasses(t, warnings));
  // 1b) enum → sabitler; enum adları int gibi davranır
  const enumNames = [];
  t = t.replace(/(?<![\w.])enum\s+(?:class\s+)?(\w+)?\s*(?::\s*\w+\s*)?\{([^}]*)\}\s*(\w+)?\s*;/g, (all, name, body, varName) => {
    if (name) enumNames.push(name); let n = -1; const parts = body.split(',').map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(\w+)\s*(?:=\s*(.+))?$/); if (!m) return null; if (m[2] !== undefined) { const v = Number(m[2]); n = isNaN(v) ? n + 1 : v; return `${m[1]} = ${m[2]}`; } n++; return `${m[1]} = ${n}`; }).filter(Boolean);
    return `const ${parts.join(', ')};` + (varName ? ` let ${varName} = 0;` : '');
  });
  for (const en of enumNames) t = t.replace(new RegExp(`(?<![\\w.])${en}(?=\\s+[A-Za-z_*&])`, 'g'), 'int').replace(new RegExp(`(?<![\\w.])${en}::`, 'g'), '');
  t = t.replace(/\.length\s*\(\s*\)/g, '.length');
  t = t.replace(/(?<![\w.])bitSet\s*\(\s*([\w.\[\]]+)\s*,/g, '__BS($1,').replace(/(?<![\w.])bitClear\s*\(\s*([\w.\[\]]+)\s*,/g, '__BC($1,');
  { let k; while ((k = t.search(/__B[SC]\(/)) >= 0) { const o = k + 4, c = matchBracket(t, o); if (c < 0) break; const [v, n] = splitTop(t.slice(o + 1, c)); t = t.slice(0, k) + (t[k + 3] === 'S' ? `(${v} |= (1 << (${n})))` : `(${v} &= ~(1 << (${n})))`) + t.slice(c + 1); } }
  t = t.replace(/(?<![\w.])EEPROM\.get\s*\(\s*([^,]+),\s*(\w+)\s*\)/g, '($2 = EEPROM.get($1, $2))');
  // 1c) Sayı sonekleri: 100000L, 10UL, 3.14f
  t = t.replace(/(?<![\w.])((?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)[fF](?!\w)/g, '$1').replace(/(?<![\w.])(0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)(?:[uU][lL]{0,2}|[lL]{1,2}[uU]?)(?!\w)/g, '$1');
  t = t.replace(/(?<![\w.])B([01]{1,8})(?!\w)/g, '0b$1');
  // 1d) struct → sınıf
  const structs = [];
  t = t.replace(/(?<![\w.])(?:typedef\s+)?struct\s+(\w+)?\s*\{([^{}]*)\}\s*(\w+)?\s*;/g, (all, name, body, alias) => {
    name = name || alias; if (!name) return all; structs.push(name); if (alias && alias !== name) structs.push(alias);
    const fields = []; for (const stmt of body.split(';')) { const st = stmt.trim(); if (!st) continue; const m = st.match(new RegExp(`^(?:${TYPES}|\\w+)\\s+(.+)$`)); if (!m) continue;
      for (const d of splitTop(m[1])) { const mm = d.trim().match(/^(\w+)\s*((?:\[[^\]]*\])*)\s*(?:=\s*([\s\S]+))?$/); if (mm) fields.push({ n: mm[1], dims: mm[2], init: mm[3] }); } }
    const ctor = fields.map((f, i) => `this.${f.n} = __a.length > ${i} ? __a[${i}] : ${f.dims ? `__arr(${f.dims.match(/\[([^\]]*)\]/g).map(x => x.slice(1, -1) || '0').join(',')})` : (f.init ? f.init.replace(/\{/g, '[').replace(/\}/g, ']') : '0')};`).join(' ');
    return `class ${name} { constructor(...__a) { ${ctor} } }` + (alias && alias !== name ? ` const ${alias} = ${name};` : '');
  });
  for (const sn of structs) {
    t = t.replace(new RegExp(`(?<![\\w.])(?:struct\\s+)?${sn}\\s+(\\w+)\\s*\\[([^\\]]*)\\]\\s*;`, 'g'), (a, v, n) => `let ${v} = Array.from({ length: ${n || 0} }, () => new ${sn}());`);
    t = t.replace(new RegExp(`(?<![\\w.])(?:struct\\s+)?${sn}\\s+(\\w+)\\s*\\[([^\\]]*)\\]\\s*=\\s*\\{`, 'g'), (a, v) => `let ${v} = __SARR_${sn}{`);
    t = t.replace(new RegExp(`(?<![\\w.])(?:struct\\s+)?${sn}\\s+(\\w+)\\s*=\\s*\\{([^{}]*)\\}\\s*;`, 'g'), (a, v, args) => `let ${v} = new ${sn}(${args});`);
    t = t.replace(new RegExp(`(?<![\\w.])(?:struct\\s+)?${sn}\\s+(\\w+)\\s*;`, 'g'), (a, v) => `let ${v} = new ${sn}();`);
    t = t.replace(new RegExp(`(?<![\\w.])(?:struct\\s+)?${sn}(?=\\s*[&*]?\\s*\\w+\\s*[,)=(])`, 'g'), 'auto');
    // dizi başlatıcı: { {1,2}, {3,4} } → [new S(1,2), new S(3,4)]
    let k; while ((k = t.indexOf(`__SARR_${sn}{`)) >= 0) { const o = k + `__SARR_${sn}`.length; const c = matchBracket(t, o); if (c < 0) break; const inner = t.slice(o + 1, c); const items = splitTop(inner).map(x => x.trim()).filter(Boolean).map(x => x.startsWith('{') ? `new ${sn}(${x.slice(1, -1)})` : x); t = t.slice(0, k) + '[' + items.join(', ') + ']' + t.slice(c + 1); }
  }
  // 2) Nesneler (Servo, NewPing)
  t = t.replace(/(?<![\w.])(Servo|NewPing|Adafruit_NeoPixel|SoftwareSerial)\s+(?=[A-Za-z_])([^;]+);/g, (all, cls, decl) => {
    const ds = splitTop(decl).map(d => { const m = d.trim().match(/^(\w+)\s*(?:\(([\s\S]*)\))?$/); return m ? `${m[1]} = new __CLS_${cls}(${m[2] || ''})` : d; });
    return `let ${ds.join(', ')};`;
  });
  // 3) Başlatılmamış String
  t = t.replace(/(?<![\w.])String\s+(\w+)\s*;/g, 'let $1 = "";');
  // 4) Tür dönüşümleri
  t = t.replace(/\(\s*(?:unsigned\s+)?(?:int|long|byte|short|word|u?int(?:8|16|32)_t)\s*\)/g, '~~');
  t = t.replace(/\(\s*(?:float|double|char|unsigned)\s*\)/g, '');
  t = t.replace(/\(\s*(?:bool|boolean)\s*\)/g, '!!');
  t = t.replace(/(?<![\w.])(?:int|long|byte|word)\s*\(/g, 'Math.trunc(');
  t = t.replace(/(?<![\w.])(?:float|double)\s*\(/g, 'Number(');
  t = t.replace(/(?<![\w.])(?:volatile|PROGMEM|register)\s+/g, '');
  // 5) Fonksiyon tanımları → generator
  const funcs = [], refFuncs = [];
  const reDef = new RegExp(`(?<![\\w.])(${TYPES})\\s+(\\w+)\\s*\\(([^()]*)\\)\\s*(?:const\\s*)?\\{`, 'g');
  const defCount = {}; for (const m of t.matchAll(reDef)) defCount[m[2]] = (defCount[m[2]] || 0) + 1;
  const overloads = {};
  t = t.replace(reDef, (all, ty, name, params) => {
    if (['if', 'while', 'for', 'switch', 'return'].includes(name)) return all;
    const cp = convParams(params); let fname = name;
    if (defCount[name] > 1) { const n = cp ? cp.split(',').length : 0; const L = (overloads[name] = overloads[name] || []); const same = L.filter(o => o.n === n).length; fname = `${name}__a${n}` + (same ? '_' + same : ''); L.push({ n, f: fname, fl: /\b(float|double)\b/.test(params), st: /\bString\b|char\s*\*/.test(params) }); }
    funcs.push(name);
    { /* referans (int &x) ve işaretçi (int *p) parametreleri: çağıranın değişkenine bağlanacak */
      const refs = []; splitTop(params).forEach((x, i) => { const left = (x.split('=')[0] || '');
        if (!/\b(int|long|short|byte|word|unsigned|float|double|bool|boolean|char|size_t|u?int\d+_t)\b/.test(left)) return;
        const nm = left.replace(/\[[^\]]*\]/g, '').trim().split(/[\s*&]+/).pop();
        if (/&/.test(left)) refs.push({ i, n: nm, ptr: false }); else if (/\*/.test(left) && !/\bchar\b/.test(left)) refs.push({ i, n: nm, ptr: true }); });
      if (refs.length) refFuncs.push({ name, fname, refs }); }
    return `function* ${fname}(${cp}) {${isIntType(ty) ? '\u0002' + intKind(ty) : ''}`;
  });
  // 6) Prototipler
  const reProto = new RegExp(`(?<![\\w.])(${TYPES})\\s+(\\w+)\\s*\\(([^()]*)\\)\\s*;`, 'g');
  t = t.replace(reProto, (all, ty, name, params) => {
    const p = params.trim();
    if (p === '' || p === 'void' || new RegExp(`^(?:${TYPES})`).test(p)) return '';
    return `let ${name} = (${p});`;
  });
  // 7) static değişkenler → global
  const statics = [];
  const reStatic = new RegExp(`(?<![\\w.])static\\s+(${TYPES})\\s+(\\w+)\\s*(=\\s*[^;]+)?;`, 'g');
  t = t.replace(reStatic, (all, ty, name, init) => { statics.push(`let ${name} ${init || (/String/.test(ty) ? '= ""' : '= 0')};`); return ''; });
  // 8) Değişken bildirimleri
  const reDecl = new RegExp(`(?<![\\w.])(${TYPES})\\s+(?=[A-Za-z_])`, 'g');
  t = t.replace(reDecl, (m, ty) => (/\bconst\b/.test(ty) ? 'const' : 'let') + (isIntType(ty) ? '\u0001' + intKind(ty) : '') + ' ');
  // 9) Diziler
  t = t.replace(/\b(let|const)(\u0001[tULBWI])?\s+(\w+)\s*((?:\[[^\]]*\])+)\s*(=|;)/g, (all, kw, mk, name, dims, end) => {
    if (end === '=') return `${kw} ${name} =`;
    const ds = dims.match(/\[([^\]]*)\]/g).map(d => d.slice(1, -1).trim() || '0');
    return `${kw} ${name} = __arr(${ds.join(',')});`;
  });
  { // { } başlatıcıları → [ ]
    let re = /=\s*\{/g, m;
    while ((m = re.exec(t))) {
      const o = t.indexOf('{', m.index); const c = matchBracket(t, o); if (c < 0) break;
      const inner = t.slice(o, c + 1).replace(/\{/g, '[').replace(/\}/g, ']');
      t = t.slice(0, o) + inner + t.slice(c + 1); re.lastIndex = o + 1;
    }
  }
  // 10) let varsayılanları ve tamsayı kırpma (Arduino Uno/Nano/Mega: int 16 bit, long 32 bit)
  const typed = {};
  {
    let out = '', i = 0; const re = /\b(let|const)(\u0001[tULBWI])?\s+/g; let m;
    while ((m = re.exec(t))) {
      const start = m.index + m[0].length; const end = findStmtEnd(t, start);
      const body = t.slice(start, end + (t[end] === ';' ? 0 : 1));
      const decls = splitTop(body).map(d => {
        const eq = (() => { let dd = 0; for (let k = 0; k < d.length; k++) { const c = d[k]; if ('([{'.includes(c)) dd++; else if (')]}'.includes(c)) dd--; else if (c === '=' && dd === 0 && d[k + 1] !== '=' && !'!<>='.includes(d[k - 1])) return k; } return -1; })();
        if (eq < 0) return d.trim() ? d.replace(/\s*$/, '') + ' = 0' : d;
        if (m[2]) { const nm = (d.slice(0, eq).trim().match(/^(\w+)$/) || [])[1]; if (nm) typed[nm] = nm in typed && typed[nm] !== m[2][1] ? null : m[2][1]; return d.slice(0, eq + 1) + ' ' + WRAPF[m[2][1]] + '(' + d.slice(eq + 1).trim() + ')'; }
        return d;
      });
      out += t.slice(i, m.index) + m[1] + ' ' + decls.join(', ');
      i = start + body.length; re.lastIndex = i;
    }
    t = out + t.slice(i);
  }
  // 10b) Tamsayı değişkenlere sonradan yapılan atamalar da taşar (ör. int t = millis() 32 sn sonra eksiye döner)
  {
    const names = Object.keys(typed).filter(n => typed[n] && typed[n] !== 't');
    if (names.length) {
      const re = new RegExp(`(^|[;{}])(\\s*)(${names.join('|')})\\s*(\\+\\+|--|(?:[-+*/%&|^]|<<|>>)?=(?!=))`, 'g'); let m; const edits = [];
      while ((m = re.exec(t))) {
        const nm = m[3], op = m[4], st = m.index + m[1].length + m[2].length; const after = st + m[0].length - m[1].length - m[2].length;
        const end = findStmtEnd(t, after); if (t[end] !== ';') continue; const rhs = t.slice(after, end).trim(); const W = WRAPF[typed[nm]];
        let rep;
        if (op === '++' || op === '--') { if (rhs) continue; rep = `${nm} = ${W}(${nm} ${op[0]} 1);`; }
        else if (op === '=') rep = `${nm} = ${W}(${rhs});`;
        else rep = `${nm} = ${W}(${nm} ${op.slice(0, -1)} (${rhs}));`;
        edits.push([st, end + 1, rep]);
      }
      for (const [a, b, r] of edits.reverse()) t = t.slice(0, a) + r + t.slice(b);
    }
  }
  // 10c) Tamsayı bölmesi: iki taraf da tamsayıysa sonuç kesirsiz (7 / 2 = 3)
  {
    const isI = (x) => /^\d+$/.test(x) || (typed[x] && true);
    t = t.replace(/(?<![\w.\])\]])(\w+)\s*\/\s*(\w+)(?![\w.(\[])/g, (all, a, b) => (isI(a) && isI(b)) ? `__idiv(${a}, ${b})` : all);
  }
  // 11) int fonksiyonlarda return kırpma
  {
    let k;
    while ((k = t.indexOf('\u0002')) >= 0) {
      const o = k - 1; const c = matchBracket(t, o); const W = WRAPF[t[k + 1]] || '__i';
      let body = t.slice(k + 2, c).replace(/\breturn\s+([^;]+);/g, `return ${W}($1);`);
      t = t.slice(0, k) + body + t.slice(c);
    }
  }
  // 11b) Referans ve işaretçi parametreler: gövdede x → x.v, çağrıda değişken {get v, set v} kutusuna sarılır
  for (const R of refFuncs) {
    if (R.fname !== R.name) { warnings.push(`'${R.name}' hem aşırı yüklenmiş hem referans/işaretçi parametreli: değişikliği çağırana yansımayabilir.`); continue; }
    const hi = t.indexOf(`function* ${R.name}(`); if (hi < 0) continue;
    const ob = t.indexOf('{', matchBracket(t, t.indexOf('(', hi))); const cb = matchBracket(t, ob); if (ob < 0 || cb < 0) continue;
    let body = t.slice(ob + 1, cb);
    for (const r of R.refs) {
      if (r.ptr) body = body.replace(new RegExp(`\\*\\s*${r.n}\\b`, 'g'), (m, off, str) => { const pre = str.slice(0, off).replace(/\s+$/, ''); const c = pre.slice(-1); return (!c || /[(=,;{}+\-*/%!&|<>?:\[]/.test(c) || /\breturn$/.test(pre)) ? `${r.n}.v` : m; });
      else body = body.replace(new RegExp(`(?<![\\w.$])${r.n}\\b(?!\\s*:)`, 'g'), `${r.n}.v`);
    }
    t = t.slice(0, ob + 1) + body + t.slice(cb);
    const calls = []; let m; const re = new RegExp(`(?<![\\w.$])${R.name}\\s*\\(`, 'g');
    while ((m = re.exec(t))) if (!/function\*\s*$/.test(t.slice(Math.max(0, m.index - 12), m.index))) calls.push(m.index);
    for (const s0 of calls.reverse()) {
      const o = t.indexOf('(', s0), c = matchBracket(t, o); if (c < 0) continue;
      const args = splitTop(t.slice(o + 1, c));
      for (const r of R.refs) { if (r.i >= args.length) continue; let a = args[r.i].trim();
        if (r.ptr) { if (!a.startsWith('&')) continue; a = a.slice(1).trim(); }
        args[r.i] = /^[A-Za-z_$][\w$]*(?:\s*(?:\.\s*\w+|\[[^\]]*\]))*$/.test(a) ? ` {get v(){return ${a}}, set v(__x){${a}=__x}}` : ` {v:(${a})}`; }
      t = t.slice(0, o + 1) + args.join(',') + t.slice(c);
    }
  }
  // 12) Zaman tüketen çağrıları yield* ile sar
  const genNames = new Set([...funcs, ...GEN_BUILTINS]);
  {
    const starts = []; let m;
    const reCall = /(?<![\w.$])(\w+)\s*\(/g;
    while ((m = reCall.exec(t))) { if (genNames.has(m[1]) && !/function\*\s*$/.test(t.slice(Math.max(0, m.index - 12), m.index))) starts.push(m.index); }
    const reM = new RegExp(`(?<![\\w.$])(\\w+)\\.(${GEN_METHODS.join('|')})\\s*\\(`, 'g');
    while ((m = reM.exec(t))) starts.push(m.index);
    starts.sort((a, b) => b - a);
    for (const s of starts) {
      const o = t.indexOf('(', s); const c = matchBracket(t, o); if (c < 0) continue;
      t = t.slice(0, s) + '(yield* ' + t.slice(s, c + 1) + ')' + t.slice(c + 1);
    }
  }
  // 13) Döngülere zaman bütçesi
  {
    const BUD = 'if(__b())yield 0;';
    const pos = []; let m; const re = /(?<![\w.])(while|for|do)\b/g;
    while ((m = re.exec(t))) pos.push([m.index, m[1]]);
    pos.sort((a, b) => b[0] - a[0]);
    for (const [s, kw] of pos) {
      if (kw === 'do') { const k = t.slice(s + 2).search(/\S/) + s + 2; if (t[k] === '{') t = t.slice(0, k + 1) + BUD + t.slice(k + 1); continue; }
      const o = t.indexOf('(', s); if (o < 0 || t.slice(s + kw.length, o).trim() !== '') continue;
      const c = matchBracket(t, o); if (c < 0) continue;
      const k = t.slice(c + 1).search(/\S/) + c + 1;
      if (t[k] === '{') t = t.slice(0, k + 1) + BUD + t.slice(k + 1);
      else if (t[k] === ';') {
        const before = t.slice(0, s).replace(/\s+$/, '');
        if (kw === 'while' && before.endsWith('}')) continue; // do-while
        t = t.slice(0, k) + '{' + BUD + '}' + t.slice(k + 1);
      } else { const e = findStmtEnd(t, k); t = t.slice(0, k) + '{' + BUD + ' ' + t.slice(k, e + 1) + '}' + t.slice(e + 1); }
    }
  }
  t = t.replace(/\u0001[tULBWI]?/g, '');
  // 14) Değişmezleri geri koy
  t = t.replace(/__S(\d+)__/g, (a, n) => lits[+n]);
  for (const [name, L] of Object.entries(overloads)) { const ns = [...new Set(L.map(o => o.n))];
    t += `\nfunction* ${name}(...__a){ const __fl = __a.some(x => typeof x === 'number' && !Number.isInteger(x)), __st = __a.some(x => typeof x === 'string'); switch(__a.length){ ${ns.map(n => { const c = L.filter(o => o.n === n); if (c.length === 1) return `case ${n}: return yield* ${c[0].f}(...__a);`; return `case ${n}: ${c.map(o => `if (${o.st ? '__st' : '!__st'} && ${o.fl ? '__fl' : '!__fl'}) return yield* ${o.f}(...__a);`).join(' ')} return yield* ${c[0].f}(...__a);`; }).join(' ')} default: throw new Error('${name}() için ' + __a.length + ' parametreli sürüm yok'); } }`; }
  const prefix = statics.join(' ');
  // izlenecek global değişkenler (izleme paneli için)
  const globals = statics.map(s => (s.match(/^let\s+(\w+)/) || [])[1]).filter(Boolean);
  { let d = 0; const re = /[{}]|\blet\s+([^;]+);/g; let m; while ((m = re.exec(t))) { if (m[0] === '{') d++; else if (m[0] === '}') d--; else if (d === 0) for (const part of splitTop(m[1])) { const nm = (part.trim().match(/^(\w+)/) || [])[1]; if (nm && !/^__/.test(nm)) globals.push(nm); } } }
  return { js: t, prefix, funcs, warnings, globals: [...new Set(globals)] };
}

// Arduino derleyicisinin yakalayacağı ama JS'in affettiği hatalar için basit denetim
function lint(src) {
  const { code } = mask(src.replace(/\r/g, '')); const L = code.split('\n'); const out = [];
  let par = 0, br = 0, brStack = [];
  L.forEach((raw, i) => { for (const ch of raw) { if (ch === '(') par++; else if (ch === ')') par--; else if (ch === '{') { br++; brStack.push(i + 1); } else if (ch === '}') { br--; brStack.pop(); if (br < 0) { out.push({ line: i + 1, msg: 'Fazladan kapanan süslü parantez }' }); br = 0; } } } });
  if (br > 0) out.push({ line: brStack[brStack.length - 1] || L.length, msg: `${br} süslü parantez { kapatılmamış` });
  for (let i = 0; i < L.length; i++) {
    const s = L[i].trim(); if (!s || s.startsWith('#')) continue;
    if (/[;{},:(\[]$|&&$|\|\|$|[+\-*\/=<>!?]$/.test(s)) continue;
    if (/^(if|for|while|else|switch|do|case|default|template|public|private|class|struct|enum)\b/.test(s) || /^}?\s*else\b/.test(s)) continue;
    let j = i + 1; while (j < L.length && !L[j].trim()) j++; const nx = j < L.length ? L[j].trim() : '';
    if (nx.startsWith('{') || /^[)\]&|?:.+\-*\/=<>]/.test(nx)) continue;
    if (/^\w[\w\s\*&<>,]*\([^;]*\)\s*(const)?$/.test(s) && nx.startsWith('{')) continue;
    if (/\)$/.test(s) && /^(\w[\w\s\*&]*)\s+\w+\s*\(/.test(s) && nx.startsWith('{')) continue;
    out.push({ line: i + 1, msg: 'Satır sonunda noktalı virgül ; eksik olabilir' });
  }
  return out;
}
function compile(src, api) {
  const tr = transpile(src);
  const vars = tr.globals.map(n => `${JSON.stringify(n)}: (()=>{try{return ${n}}catch(e){return undefined}})()`).join(',');
  const body = `with(__api){ ${tr.prefix} ${tr.js}\n;return {setup: typeof setup==='function'?setup:null, loop: typeof loop==='function'?loop:null, vars: () => ({${vars}})};}`;
  let fn;
  try { fn = new Function('__api', body); }
  catch (e) { const err = new Error('Derleme hatası: ' + trError(e.message)); err.js = tr.js; err.raw = e.message; throw err; }
  const prog = fn(api);
  if (!prog.setup || !prog.loop) { const err = new Error('setup() ve loop() fonksiyonları bulunamadı.'); err.js = tr.js; throw err; }
  return { prog, tr };
}
function errLine(e) {
  const m = String(e && e.stack || '').match(/<anonymous>:(\d+):(\d+)/);
  return m ? (+m[1] - 2) : null;
}

// Paylaşılan gürültü üreteci: her maç adımında o maçın tohumlu üretecine bağlanır (tekrarlanabilir maçlar)
let RNG = Math.random;

function trError(msg) {
  let m;
  if ((m = msg.match(/Identifier '(\w+)' has already been declared/))) return `'${m[1]}' adı iki kez tanımlanmış. Arduino derleyicisi de bu yüzden hata verir (ör. aynı isimde hem Servo hem değişken).`;
  if ((m = msg.match(/(\w+) is not defined/))) return `'${m[1]}' tanımlı değil — yazım hatası, eksik #define ya da simülatörün desteklemediği bir kütüphane olabilir.`;
  if ((m = msg.match(/(\S+) is not a function/))) return `'${m[1]}' fonksiyon olarak çağrılamıyor (desteklenmeyen kütüphane fonksiyonu olabilir).`;
  if (/Unexpected token|Unexpected identifier|missing \)|Unexpected end/.test(msg)) return `Söz dizimi hatası: eksik/fazla parantez, süslü parantez veya noktalı virgül olabilir. (${msg})`;
  if (/Cannot read propert/.test(msg)) return `Tanımsız bir değere erişildi — dizi sınırının dışına çıkılmış olabilir. (${msg})`;
  if (/Maximum call stack/.test(msg)) return 'Sonsuz özyineleme: bir fonksiyon kendini durmadan çağırıyor.';
  return msg;
}
function errLine(e) { const m = String(e && e.stack || '').match(/<anonymous>:(\d+):(\d+)/); return m ? (+m[1] - 2) : null; }

// =====================================================================================
//                                  YÜZEY / RENK MODELİ
// =====================================================================================
const SURF = {
  white: { ir: 90, rgb: [0.92, 0.92, 0.90], name: 'beyaz' },
  red: { ir: 320, rgb: [0.62, 0.07, 0.08], name: 'kırmızı' },
  blue: { ir: 650, rgb: [0.07, 0.13, 0.38], name: 'mavi' },
  green: { ir: 420, rgb: [0.10, 0.42, 0.17], name: 'yeşil' },
  robot: { ir: 760, rgb: [0.25, 0.25, 0.27], name: 'robot' },
  none: { ir: 1010, rgb: [0, 0, 0], name: 'boş' },
};

// =====================================================================================
//                                  ARDUINO ÇALIŞMA ZAMANI (kart başına)
// =====================================================================================
class Runtime {
  constructor(match, robot, bi) {
    this.match = match; this.robot = robot; this.bi = bi; this.base = bi * 100;
    this.board = robot.boards[bi]; this.B = boardOf(this.board.tip);
    this.t = 0; this.pins = {}; this.servoT = {}; this.gen = null; this.phase = 'setup'; this.error = null;
    this.ultraState = {}; this.serialBuf = ''; this.serialOn = false; this.rand = mulberry32(1234 + bi + (((match && match.field && match.field.seed) | 0) * 31));
    this.ops = new Map(); this.warned = new Set(); this.servoAttached = false; this.neo = {}; this.loopStats = { n: 0, sum: 0, max: 0, last: 0, setup: 0 };
  }
  track(key, op) { let s = this.ops.get(key); if (!s) this.ops.set(key, s = new Set()); s.add(op); }
  warnOnce(code, msg) { if (this.warned.has(code)) return; this.warned.add(code); this.robot.warnings.push({ board: this.board.id, msg }); this.out('⚠ ' + msg); }
  out(txt) { const o = this.robot.serial; o.push({ t: this.t, b: this.board.id, txt }); if (o.length > 3000) o.splice(0, 500); if (this.match.onSerial) this.match.onSerial(this.robot); }
  print(s) { this.serialBuf += s; let k; while ((k = this.serialBuf.indexOf('\n')) >= 0) { this.out(this.serialBuf.slice(0, k)); this.serialBuf = this.serialBuf.slice(k + 1); } }
  runUntil(simTime) {
    if (!this.prog || this.error) return; let guard = 0;
    try {
      if (this.isr && this.isr.length && this.t <= simTime + 0.002) for (const q of this.isr) { const v = this.robot.readDigital(q.k, this); const edge = v !== q.last; const fire = q.mode === 1 ? edge : q.mode === 3 ? (edge && v) : q.mode === 2 ? (edge && !v) : (q.mode === 0 && !v); q.last = v;
        if (fire) { const g = q.fn(); if (g && typeof g.next === 'function') { let n = 0, r; while (!(r = g.next()).done && n++ < 10000) if (typeof r.value === 'number' && r.value > 0.0005) this.warnOnce('isr_delay', 'Kesme fonksiyonunda delay() var: gerçek Arduino\'da kesme içinde delay() çalışmaz, kodu kilitler.'); } this.isrN = (this.isrN || 0) + 1; } }
      while (this.t <= simTime && guard++ < 200000) {
        if (!this.gen) { this.inSetup = this.phase === 'setup'; this.gen = this.inSetup ? this.prog.setup() : this.prog.loop(); this.phase = 'loop'; this.loopStart = this.t; this.t += 3e-6; }
        const r = this.gen.next();
        if (r.done) { this.gen = null; const dur = this.t - this.loopStart; const L = this.loopStats; if (this.inSetup) { L.setup = dur; this.setupDone = true; } else { L.n++; L.sum += dur; L.max = Math.max(L.max, dur); L.last = dur; } continue; }
        if (typeof r.value === 'number' && r.value > 0) this.t += r.value;
      }
    } catch (e) { this.error = e; const ln = errLine(e); this.out(`✖ Çalışma hatası${ln ? ' (satır ~' + ln + ')' : ''}: ${trError(e.message)}`); }
  }
  api() {
    const rt = this, rb = this.robot, m = this.match, B = this.B, board = this.board;
    const SP = String.prototype; const def = (k, f) => { if (!SP[k]) Object.defineProperty(SP, k, { value: f, configurable: true, writable: true }); };
    def('toInt', function () { return parseInt(this, 10) || 0; }); def('toFloat', function () { return parseFloat(this) || 0; }); def('equals', function (o) { return String(this) === String(o); }); def('equalsIgnoreCase', function (o) { return String(this).toLowerCase() === String(o).toLowerCase(); }); def('remove', function (i, n) { return this.slice(0, i) + (n === undefined ? '' : this.slice(i + n)); });
    const P = (p) => {
      let n = typeof p === 'number' ? p : boardPinNum(p, board.tip);
      if (n == null || !isFinite(n)) throw new Error('Geçersiz pin: ' + p);
      n = Math.trunc(n);
      if (!B.digital.includes(n) && !B.analog.includes(n)) rt.warnOnce('nopin' + n, `${B.ad} kartında ${n} numaralı pin yok (kod bu pini kullanıyor).`);
      if ((n === 0 || n === 1) && rt.serialOn) rt.warnOnce('serialpin', `D0/D1 pinleri Serial (USB) ile ortak; Serial açıkken bu pinleri kullanmak hatalı çalışmaya yol açar.`);
      return rt.base + n;
    };
    const cost = (s) => { rt.t += s; };
    const st = (k) => rt.pins[k] || (rt.pins[k] = { v: 0, pwm: null, mode: 0 });
    const fmt = (v, a) => {
      if (typeof v === 'boolean') return v ? '1' : '0';
      if (typeof v === 'number') { if (a === undefined) return Number.isInteger(v) ? String(v) : v.toFixed(2); if (Number.isInteger(v) && [2, 8, 10, 16].includes(a)) return (v >>> 0).toString(a).toUpperCase(); return v.toFixed(a); }
      if (Array.isArray(v)) return cstr(v);
      return String(v);
    };
    /* char dizisi (char buf[20]) JS'de sayı dizisi: 0'a kadar olan karakterler metindir */
    const cstr = (v) => { if (!Array.isArray(v)) return String(v ?? ''); let o = ''; for (const c of v) { if (!c) break; o += typeof c === 'number' ? String.fromCharCode(c) : String(c); } return o; };
    const cput = (buf, str, n) => { if (!Array.isArray(buf)) return str; const L = Math.min(str.length, (n ?? buf.length) - 1); if (str.length >= buf.length && n == null) rt.warnOnce('tasma_buf', `sprintf/strcpy: ${str.length + 1} karakterlik metin ${buf.length} karakterlik diziye sığmıyor. Gerçek Arduino'da bu bellek taşması (rastgele çökme) yapar.`); for (let i = 0; i < L; i++) buf[i] = str.charCodeAt(i); if (L >= 0 && L < buf.length) buf[L] = 0; return L; };
    const cformat = (f, args) => { let i = 0; return cstr(f).replace(/%([-0 +#]*)(\d*)(?:\.(\d+))?(l{0,2}|h)?([diuxXcsfp%])/g, (all, fl, w, pr, len, ty) => {
      if (ty === '%') return '%'; let v = args[i++], o;
      if (ty === 'f') { rt.warnOnce('sprintf_f', "Arduino'da sprintf %f desteklemez, yerine '?' yazar. Ondalıklı sayı için dtostrf() kullan."); o = '?'; }
      else if (ty === 's') o = cstr(v); else if (ty === 'c') o = String.fromCharCode(+v || 0);
      else if (ty === 'x' || ty === 'X') { o = ((+v | 0) >>> 0).toString(16); if (ty === 'X') o = o.toUpperCase(); }
      else if (ty === 'u') o = String((+v | 0) >>> 0); else { const n = Math.trunc(+v || 0); o = String(len === 'l' || len === 'll' ? n : ((n << 16) >> 16)); }
      const W = +w || 0; if (o.length < W) o = fl.includes('-') ? o.padEnd(W) : (fl.includes('0') && ty !== 's' ? (o[0] === '-' ? '-' + o.slice(1).padStart(W - 1, '0') : o.padStart(W, '0')) : o.padStart(W)); return o; }); };
    class Servo {
      constructor() { this.key = null; this.a = 90; }
      attach(p) { this.key = P(p); rt.servoAttached = true; rt.track(this.key, 'servo'); if (!rb.servos.some(s => s.pin === this.key)) rt.warnOnce('srv' + this.key, `Servo ${keyLabel(this.key, rb.boards)} pinine bağlandı ama devrede bu pinde servo yok.`); }
      write(a) { a = clamp(+a, 0, 180); this.a = a; if (this.key != null) rt.servoT[this.key] = a; cost(5e-6); }
      writeMicroseconds(us) { this.write((clamp(us, 544, 2400) - 544) / (2400 - 544) * 180); }
      read() { return Math.round(this.a); } attached() { return this.key != null; } detach() { if (this.key != null) delete rt.servoT[this.key]; this.key = null; }
    }
    class NewPing {
      constructor(trig, echo, max = 500) { this.trig = P(trig); this.echo = P(echo); this.max = max; rt.track(this.trig, 'ping'); rt.track(this.echo, 'ping'); }
      *ping(max) { const s = rb.sensors.find(x => x.type === 'HC-SR04' && x.trig === this.trig); const mm = max || this.max;
        if (!s) { yield 0.03; return 0; } const d = Sensors.ultrasonic(m, rb, s, true); Sensors._pingKaydet(m, rb, s); const cm = d == null ? null : d * 100 * 343 / sesHizi(m);
        if (cm == null || cm > mm) { yield 0.03; return 0; } const us = cm * 57; yield (us / 1e6 + 0.0005); return Math.round(us); }
      *ping_cm(max) { const us = yield* this.ping(max); return Math.round(us / 57); }
      *ping_in(max) { const us = yield* this.ping(max); return Math.round(us / 146); }
      *ping_median(it = 5, max) { const a = []; for (let i = 0; i < it; i++) { a.push(yield* this.ping(max)); yield 0.029; } a.sort((x, y) => x - y); return a[a.length >> 1]; }
      convert_cm(us) { return Math.round(us / 57); }
    }
    class Adafruit_NeoPixel {
      constructor(n, pin) { this.n = n | 0; this.key = P(pin); this.px = new Array(this.n).fill(0); this.br = 255; rt.track(this.key, 'neopixel'); }
      begin() { } show() { rt.neo[this.key] = this.px.map(c => c); cost(30e-6 * this.n); }
      setPixelColor(i, r, g, b) { if (i < 0 || i >= this.n) return; this.px[i] = g === undefined ? r >>> 0 : ((r & 255) << 16) | ((g & 255) << 8) | (b & 255); }
      Color(r, g, b) { return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255); }
      getPixelColor(i) { return this.px[i] || 0; } setBrightness(b) { this.br = b; } clear() { this.px.fill(0); } numPixels() { return this.n; } fill(c) { this.px.fill(c >>> 0); }
    }
    const api = {
      HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, LED_BUILTIN: 13, true: true, false: false,
      PI: Math.PI, HALF_PI: Math.PI / 2, TWO_PI: Math.PI * 2, DEG_TO_RAD: Math.PI / 180, RAD_TO_DEG: 180 / Math.PI,
      DEC: 10, HEX: 16, OCT: 8, BIN: 2, NULL: 0, nullptr: 0, MSBFIRST: 1, LSBFIRST: 0, CHANGE: 1, RISING: 3, FALLING: 2,
      NEO_GRB: 0x52, NEO_RGB: 0x06, NEO_RGBW: 0x1B, NEO_KHZ800: 0, NEO_KHZ400: 0x100,
      __CLS_Servo: Servo, __CLS_NewPing: NewPing, __CLS_Adafruit_NeoPixel: Adafruit_NeoPixel,
      __b() { rt.t += 5e-6; return rt.t > m.time; },
      __i(v) { return (typeof v === 'number' && isFinite(v)) ? Math.trunc(v) : v; },
      __idiv(a, b) { if (typeof a !== 'number' || typeof b !== 'number') return a / b; if (b === 0) { rt.warnOnce('div0', 'Sıfıra bölme: Arduino çökmez ama sonuç anlamsız olur (−1 ya da rastgele).'); return -1; } return Math.trunc(a / b); },
      __wi(v) { if (typeof v !== 'number' || !isFinite(v)) return v; const x = Math.trunc(v); if (x >= -32768 && x <= 32767) return x; const w = ((x + 32768) % 65536 + 65536) % 65536 - 32768; rt.warnOnce('ovf_int', `int taşması: ${x} değeri int'e (−32768…32767) sığmıyor, Arduino'da ${w} olur. Büyük sayılar ve millis() için long ya da unsigned long kullan.`); return w; },
      __wu(v) { if (typeof v !== 'number' || !isFinite(v)) return v; const x = Math.trunc(v); if (x >= 0 && x <= 65535) return x; const w = ((x % 65536) + 65536) % 65536; rt.warnOnce('ovf_uint', `unsigned int taşması: ${x} → Arduino'da ${w} olur (0…65535).`); return w; },
      __wl(v) { if (typeof v !== 'number' || !isFinite(v)) return v; const x = Math.trunc(v); return x >= -2147483648 && x <= 2147483647 ? x : (x | 0); },
      __wul(v) { if (typeof v !== 'number' || !isFinite(v)) return v; const x = Math.trunc(v); return x >= 0 && x <= 4294967295 ? x : (x >>> 0); },
      __wb(v) { if (typeof v !== 'number' || !isFinite(v)) return v; const x = Math.trunc(v); if (x >= 0 && x <= 255) return x; const w = ((x % 256) + 256) % 256; rt.warnOnce('ovf_byte', `byte taşması: ${x} → Arduino'da ${w} olur (0…255).`); return w; },
      __arr(...d) { const mk = (k) => k >= d.length - 1 ? new Array(+d[k]).fill(0) : Array.from({ length: +d[k] }, () => mk(k + 1)); return mk(0); },
      sprintf: (buf, f, ...a) => cput(buf, cformat(f, a)), snprintf: (buf, n, f, ...a) => { const o = cformat(f, a); cput(buf, o, n); return o.length; },
      dtostrf: (v, w, p, buf) => { let o = (+v).toFixed(p); if (o.length < Math.abs(w)) o = w < 0 ? o.padEnd(-w) : o.padStart(w); cput(buf, o); return buf; },
      strcpy: (d, s2) => { cput(d, cstr(s2)); return d; }, strcat: (d, s2) => { cput(d, cstr(d) + cstr(s2)); return d; },
      strlen: (s) => cstr(s).length, strcmp: (a, b) => { a = cstr(a); b = cstr(b); return a < b ? -1 : a > b ? 1 : 0; }, strncmp: (a, b, n) => { a = cstr(a).slice(0, n); b = cstr(b).slice(0, n); return a < b ? -1 : a > b ? 1 : 0; },
      atoi: (s) => parseInt(cstr(s), 10) || 0, atol: (s) => parseInt(cstr(s), 10) || 0, atof: (s) => parseFloat(cstr(s)) || 0,
      isDigit: (c) => /^[0-9]$/.test(String.fromCharCode(typeof c === 'number' ? c : 0) || '') || /^[0-9]$/.test(c), isAlpha: (c) => /^[A-Za-z]$/.test(typeof c === 'number' ? String.fromCharCode(c) : c), isSpace: (c) => /^\s$/.test(typeof c === 'number' ? String.fromCharCode(c) : c),
      toupper: (c) => typeof c === 'number' ? String.fromCharCode(c).toUpperCase().charCodeAt(0) : String(c).toUpperCase(), tolower: (c) => typeof c === 'number' ? String.fromCharCode(c).toLowerCase().charCodeAt(0) : String(c).toLowerCase(),
      radians: (d) => d * Math.PI / 180, degrees: (r) => r * 180 / Math.PI, analogReference() { }, DEFAULT: 1, INTERNAL: 3, EXTERNAL: 0,
      memset(a, v) { if (Array.isArray(a)) a.fill(v); return a; },
      EEPROM: (() => { const mem = new Array(1024).fill(255); return { read: (i) => mem[i] ?? 255, write: (i, v) => { mem[i] = v & 255; }, update: (i, v) => { mem[i] = v & 255; }, length: () => mem.length, get(i, v) { return mem['o' + i] !== undefined ? mem['o' + i] : v; }, put(i, v) { mem['o' + i] = v; return v; } }; })(),
      sizeof(x) { return Array.isArray(x) ? x.length : (typeof x === 'string' ? x.length : 1); },
      F(s) { return s; },
      pinMode(p, md) { const k = P(p); const s = st(k); s.mode = md === 2 ? 0 : md; s.pull = md === 2; rt.track(k, md === 1 ? 'pinMode:OUTPUT' : 'pinMode:INPUT'); cost(3e-6); },
      digitalWrite(p, v) {
        const k = P(p); const s = st(k); const nv = v ? 1 : 0; rt.track(k, 'digitalWrite');
        const us = rb.sensors.find(x => x.type === 'HC-SR04' && x.trig === k);
        if (us) { const u = rt.ultraState[k] || (rt.ultraState[k] = {}); if (!nv && s.v) { u.armed = true; u.at = rt.t; } }
        if (s.mode !== 1 && s.pwm == null) { s.pull = !!nv; rt.warnOnce('nomode' + k, `${keyLabel(k, rb.boards)} pinine pinMode(OUTPUT) yapılmadan digitalWrite yapılıyor; gerçek kartta pin sürülmez (sadece iç direnç açılır).`); }
        s.v = nv; s.pwm = null; cost(4e-6);
      },
      analogWrite(p, v) {
        const k = P(p), n = k - rt.base; const s = st(k); v = clamp(Math.round(+v || 0), 0, 255); rt.track(k, 'analogWrite'); s.mode = 1; cost(5e-6);
        if (!B.pwm.includes(n)) { rt.warnOnce('nopwm' + k, `${keyLabel(k, rb.boards)} PWM destekli değil: analogWrite(${v}) gerçekte ${v < 128 ? 'LOW' : 'HIGH'} gibi davranır (hız ayarı çalışmaz).`); s.v = v < 128 ? 0 : 1; s.pwm = null; s.raw = v; return; }
        if (rt.servoAttached && B.servoTimer.includes(n)) { rt.warnOnce('srvpwm' + k, `Servo kütüphanesi ${B.ad} kartında ${B.servoTimer.map(x => 'D' + x).join(', ')} pinlerinde PWM'i bozar; ${keyLabel(k, rb.boards)} üzerindeki analogWrite düzgün çalışmaz.`); s.v = v < 128 ? 0 : 1; s.pwm = null; s.raw = v; return; }
        s.pwm = v / 255; s.v = v > 127 ? 1 : 0; s.raw = v;
      },
      digitalRead(p) { const k = P(p); cost(4e-6); rt.track(k, 'digitalRead'); return rb.readDigital(k, rt); },
      analogRead(p) {
        let k = P(p); let n = k - rt.base; if (n < B.nA) { n += B.A0; k = rt.base + n; } cost(112e-6); rt.track(k, 'analogRead');
        if (!B.analog.includes(n)) rt.warnOnce('noan' + k, `${keyLabel(k, rb.boards)} analog giriş değil; analogRead çalışmaz.`);
        const r = Sensors.analog(m, rb, k, rt); return r != null ? r : Math.round(rt.rand() * 40 + 300);
      },
      millis() { return Math.floor(rt.t * 1000); }, micros() { return Math.floor(rt.t * 1e6); },
      *delay(ms) { yield Math.max(0, +ms || 0) / 1000; }, *delayMicroseconds(us) { yield Math.max(0, +us || 0) / 1e6; },
      *pulseIn(p, state, timeout = 1000000) { const k = P(p); rt.track(k, 'pulseIn'); if (timeout >= 1000000 && rb.sensors.some(s => s.type === 'HC-SR04' && s.echo === k)) rt.warnOnce('pto' + k, `pulseIn(${keyLabel(k, rb.boards)}) için zaman aşımı verilmemiş: yankı gelmezse kod 1 saniye bekler. pulseIn(ECHO, HIGH, 30000) yaz.`); return yield* Sensors.pulseIn(m, rb, rt, k, state, timeout); },
      *pulseInLong(p, state, timeout = 1000000) { const k = P(p); rt.track(k, 'pulseIn'); return yield* Sensors.pulseIn(m, rb, rt, k, state, timeout); },
      map(x, a, b, c, d) { return Math.trunc((x - a) * (d - c) / (b - a) + c); },
      constrain: clamp, abs: Math.abs, min: Math.min, max: Math.max, sq: x => x * x, sqrt: Math.sqrt, pow: Math.pow,
      sin: Math.sin, cos: Math.cos, tan: Math.tan, atan2: Math.atan2, atan: Math.atan, asin: Math.asin, acos: Math.acos, exp: Math.exp, log: Math.log,
      floor: Math.floor, ceil: Math.ceil, round: Math.round, fabs: Math.abs, isnan: isNaN, isinf: x => !isFinite(x),
      random(a, b) { if (b === undefined) { b = a; a = 0; } return Math.floor(a + rt.rand() * (b - a)); },
      randomSeed(s) { rt.rand = mulberry32(s | 0); },
      bitRead: (v, b) => (v >> b) & 1, bitWrite: (v, b, x) => x ? v | (1 << b) : v & ~(1 << b), bit: b => 1 << b,
      lowByte: v => v & 0xff, highByte: v => (v >> 8) & 0xff,
      tone() { }, noTone() { }, interrupts() { }, noInterrupts() { },
      /* Kesmeler: her fizik adımında (1 ms) pin okunur, kenar yakalanınca kesme fonksiyonu araya girer.
         Kesme numarası ↔ pin: Uno/Nano 0→D2 1→D3; Mega 0→2 1→3 2→21 3→20 4→19 5→18 */
      digitalPinToInterrupt(p) { const n = typeof p === 'number' ? p : boardPinNum(p, board.tip); const L = board.tip === 'Mega' ? [2, 3, 21, 20, 19, 18] : [2, 3]; const i = L.indexOf(n); if (i < 0) rt.warnOnce('nointr' + n, `${B.ad} kartında D${n} pini kesme (interrupt) desteklemez. Kesme pinleri: ${L.map(x => 'D' + x).join(', ')}.`); return i; },
      attachInterrupt(no, fn, mode) { const L = board.tip === 'Mega' ? [2, 3, 21, 20, 19, 18] : [2, 3]; const pin = L[no]; if (pin == null) { rt.warnOnce('intno' + no, `attachInterrupt: ${no} numaralı kesme bu kartta yok.`); return; }
        const k = P(pin); rt.track(k, 'digitalRead'); rt.isr = (rt.isr || []).filter(x => x.no !== no); rt.isr.push({ no, k, fn, mode: mode ?? 1, last: rb.readDigital(k, rt) }); },
      detachInterrupt(no) { rt.isr = (rt.isr || []).filter(x => x.no !== no); },

    };
    for (let i = 0; i < B.nA; i++) api['A' + i] = B.A0 + i;
    /* UART: TX pininden çıkan bayt, kart_baglantilari ile bağlı öbür kartın aynı tele bağlı RX pinindeki porta baud hızında ulaşır.
       Alıcı tamponu 64 bayt (taşarsa kaybolur), baud uyuşmazsa bozuk gelir. */
    rt.ports = rt.ports || [];
    const UART_PINS = board.tip === 'Mega' ? { Serial: [0, 1], Serial1: [19, 18], Serial2: [17, 16], Serial3: [15, 14] } : { Serial: [0, 1] };
    const mkSerial = (name, rxPin, txPin) => { const pp = UART_PINS[name] || [rxPin, txPin]; const port = {
      _rx: P(pp[0]), _txk: P(pp[1]), _q: [], _on: false, _baud: 9600, _to: 1000, _name: name,
      _deliver(str) { if (!this._on) return; const g = rb.links && rb.links.get(this._txk); if (!g) { if (name !== 'Serial' && rb.boards.length > 1) rt.warnOnce('uart_tel' + this._txk, `${name} ile veri gönderiliyor ama TX pini (${keyLabel(this._txk, rb.boards)}) başka karta bağlı değil. Devre → kartlar arası tellere ekle.`); return; } let t0 = Math.max(rt.t, this._txFree || 0); const per = 10 / this._baud;
        for (const o of g) { if (o === this._txk) continue; const ort = rb.rtOf(o); const dst = ort && (ort.ports || []).find(q => q._rx === o); if (!dst) continue;
          if (!dst._on) { rt.warnOnce('uart_kapali' + o, `${name} ile gönderilen veri ${keyLabel(o, rb.boards)} pinine ulaşıyor ama o kartta ${dst._name}.begin() çağrılmamış: veri kayboluyor.`); continue; }
          const bozuk = dst._baud !== this._baud; if (bozuk) rt.warnOnce('uart_baud' + o, `Baud uyuşmuyor: ${name} ${this._baud}, karşı kartın ${dst._name} portu ${dst._baud}. Gelen veri bozuk olur.`);
          let t = t0; for (let i = 0; i < str.length; i++) { t += per; let c = str.charCodeAt(i) & 255; if (bozuk) c = (c * 7 + 0x55) & 255;
            const bekleyen = dst._q.filter(x => x.t > (dst._readT || 0)).length; if (bekleyen >= 64) { ort.warnOnce('uart_tasma' + o, `${dst._name} alıcı tamponu (64 bayt) taştı: okunmayan veri kayboldu. Karşı kart daha sık okumalı ya da daha az göndermeli.`); continue; }
            dst._q.push({ t, c }); } }
        this._txFree = t0 + str.length * per; },
      _ready() { this._readT = rt.t; let n = 0; for (const x of this._q) if (x.t <= rt.t) n++; return n; },
      begin(baud) { this._on = true; this._baud = +baud || 9600; if (name === 'Serial') { rt.serialOn = true; rt.baud = this._baud; } }, end() { this._on = false; },
      available() { return this._ready(); }, read() { if (!this._ready()) return -1; return this._q.shift().c; }, peek() { return this._ready() ? this._q[0].c : -1; }, setTimeout(ms) { this._to = +ms || 0; },
      listen() { return true; }, isListening() { return true; }, overflow() { return false; },
      *readStringUntil(term) { const tc = typeof term === 'number' ? term : String(term).charCodeAt(0); let out = '', bas = rt.t; while (rt.t - bas < this._to / 1000) { if (this._ready()) { const c = this._q.shift().c; if (c === tc) return out; out += String.fromCharCode(c); bas = rt.t; } else yield 0.0005; } return out; },
      *readString() { let out = '', bas = rt.t; while (rt.t - bas < this._to / 1000) { if (this._ready()) { out += String.fromCharCode(this._q.shift().c); bas = rt.t; } else yield 0.0005; } return out; },
      *parseInt() { let out = '', bas = rt.t, basla = false; while (rt.t - bas < this._to / 1000) { if (this._ready()) { const ch = String.fromCharCode(this._q[0].c); if (/[0-9]/.test(ch) || (!basla && ch === '-')) { out += ch; basla = true; this._q.shift(); bas = rt.t; } else if (basla) break; else this._q.shift(); } else yield 0.0005; } return parseInt(out) || 0; },
      *parseFloat() { let out = '', bas = rt.t, basla = false; while (rt.t - bas < this._to / 1000) { if (this._ready()) { const ch = String.fromCharCode(this._q[0].c); if (/[0-9.]/.test(ch) || (!basla && ch === '-')) { out += ch; basla = true; this._q.shift(); bas = rt.t; } else if (basla) break; else this._q.shift(); } else yield 0.0005; } return parseFloat(out) || 0; },
      // Gerçek Arduino: 64 baytlık gönderme tamponu dolunca print() bekler (9600 baud ≈ 1 ms/karakter)
      flush() { const rate = (rt.baud || 9600) / 10; const q = Math.max(0, (rt.txQ || 0) - (rt.t - (rt.txT ?? rt.t)) * rate); if (q > 0) { cost(q / rate); rt.txBlock = (rt.txBlock || 0) + q / rate; } rt.txQ = 0; rt.txT = rt.t; },
      _tx(str) { if (name !== 'Serial' || !rt.serialOn) return; const n = unescape(encodeURIComponent(str)).length; const rate = (rt.baud || 9600) / 10;
        let q = Math.max(0, (rt.txQ || 0) - (rt.t - (rt.txT ?? rt.t)) * rate) + n; if (q > 64) { const w = (q - 64) / rate; cost(w); rt.txBlock = (rt.txBlock || 0) + w; q = 64; } rt.txQ = q; rt.txT = rt.t;
        if ((rt.txBlock || 0) > 0.05 && rt.t > 2 && rt.txBlock / rt.t > 0.08) rt.warnOnce('serial_yavas', `Serial.print kodunu yavaşlatıyor: ${rt.baud || 9600} baud'da yazdırmak zamanın %${Math.round(rt.txBlock / rt.t * 100)}'ini alıyor (robot bu sürede sensörlere bakamaz). Yarışmada Serial yazdırmalarını kaldır` + ((rt.baud || 9600) < 115200 ? ' ya da Serial.begin(115200) kullan.' : ' ya da azalt.')); },
      print(v, a) { const s = fmt(v, a); rt.print(s); cost(5e-6); this._tx(s); this._deliver(s); }, println(v, a) { const s = (v === undefined ? '' : fmt(v, a)) + '\r\n'; rt.print(s.slice(0, -2) + '\n'); cost(5e-6); this._tx(s); this._deliver(s); },
      write(v) { const s = typeof v === 'number' ? String.fromCharCode(v & 255) : String(v); if (name === 'Serial') rt.print(s); this._tx(s); this._deliver(s); return s.length; }, [Symbol.toPrimitive]: () => 1,
    }; rt.ports.push(port); return port; };
    api.Serial = mkSerial('Serial'); if (board.tip === 'Mega') { api.Serial1 = mkSerial('Serial1'); api.Serial2 = mkSerial('Serial2'); api.Serial3 = mkSerial('Serial3'); }
    api.__CLS_SoftwareSerial = function (rx, tx) { return mkSerial('SoftwareSerial', rx, tx); };
    /* I2C: henüz sensör modeli yok; bağlı cihaz yokmuş gibi davranır (endTransmission 2 = adres yanıt vermedi) */
    const i2cUyar = () => rt.warnOnce('i2c', 'I2C (Wire) sensörleri henüz simüle edilmiyor: kod çalışır ama cihaz yanıt vermez (endTransmission() 2 döner, requestFrom() 0 bayt).');
    api.Wire = { begin() { i2cUyar(); }, setClock() { }, beginTransmission() { i2cUyar(); }, write() { return 1; }, endTransmission() { return 2; }, requestFrom() { i2cUyar(); return 0; }, available() { return 0; }, read() { return -1; }, onReceive() { }, onRequest() { } };
    return api;
  }
}

// =====================================================================================
//                                  ROBOT (profil → model)
// =====================================================================================
class Robot {
  constructor(profile, team, match) {
    this.profile = profile; this.team = team; this.match = match; this.name = profile.ad || 'Robot';
    this.parse(profile);
    this.serial = []; this.warnings = []; this.rts = [];
  }
  parse(Pf) {
    const cm = v => (+v || 0) / 100;
    const boards = (Pf.kartlar && Pf.kartlar.length ? Pf.kartlar : [{ id: 'ana', tip: 'Uno', kod: '' }]).map((b, i) => ({ id: (b.id || (i ? 'kart' + (i + 1) : 'ana')).trim(), tip: BOARDS[b.tip] ? b.tip : 'Uno', kod: b.kod || '' }));
    this.boards = boards; const pin = (r) => resolvePin(r, boards);
    const M = Pf.mekanik || {}, D = Pf.devre || {}, T = M.tekerlek || {}, C = M.sarhos_teker || {}, Mo = M.motor || {};
    const tire = TIRES[T.lastik] && T.lastik !== 'ozel' ? TIRES[T.lastik] : { muS: T.mu_statik ?? 0.9, muK: T.mu_kinetik ?? 0.75, crr: T.yuvarlanma ?? 0.015 };
    const mot = MOTORS[Mo.model] && Mo.model !== 'ozel' ? MOTORS[Mo.model] : { volt: Mo.volt || 6, rpm: Mo.rpm || 200, tork: Mo.tork_kgcm || 0.8, surt: Mo.surtunme_kgcm ?? 0.04, akim: Mo.akim_a || 1.5 };
    const dkey = Object.keys(DRIVERS).find(k => k.toUpperCase() === String((D.surucu || {}).tip || 'L298N').toUpperCase()) || 'L298N';
    const Dr = D.surucu || {};
    this.mass = +M.kutle_kg || 1.0;
    this.wheelR = cm(T.cap_cm || 6.5) / 2; this.track = cm(T.iz_cm || 15); this.wheelX = cm(T.x_cm || 0); this.wheelW = cm(T.genislik_cm || 2.5); this.wheelLook = { jant: T.jant_renk || null, lastik: T.lastik_renk || null }; this.detail = !!M.detayli_gorunum;
    /* görsel kablolar (yalnız 3B görünüş): her biri renk + nokta dizisi (cm), aradan yumuşak eğri geçer */
    this.cables = (Array.isArray(M.kablolar) ? M.kablolar : []).filter(k => Array.isArray(k.noktalar) && k.noktalar.length >= 2).map(k => ({ color: k.renk || '#e11d48', r: cm(k.kalinlik || 0.16) / 2, pts: k.noktalar.map(q => [cm(q[0]), cm(q[1]), cm(q[2])]) }));
    this.tire = tire; this.muS = tire.muS; this.muK = tire.muK; this.crr = tire.crr; this.muLat = tire.muS;
    // 4 tekerli (kızaklı / skid-steer) robot: her yanda iki teker, aynı sürücü kanalından
    this.wheelCount = +T.adet === 4 ? 4 : 2; this.wheelBase = this.wheelCount === 4 ? cm(T.dingil_cm || 12) : 0;
    this.axles = this.wheelCount === 4 ? [this.wheelX + this.wheelBase / 2, this.wheelX - this.wheelBase / 2] : [this.wheelX];
    this.caster = (M.sarhos_teker === null || this.wheelCount === 4) ? null : { x: cm(C.x_cm ?? -8), y: cm(C.y_cm || 0), r: cm(C.cap_cm || 1.5) / 2, crr: 0.03, tip: C.tip === 'sarhos' ? 'sarhos' : 'bilye', trail: cm(C.trail_cm ?? 1.2) };
    const com = M.agirlik_merkezi || {};
    const cx = this.caster ? this.caster.x : this.wheelX - 0.05;
    this.comX = com.x_cm != null && com.x_cm !== '' ? cm(com.x_cm) : cx + 0.8 * (this.wheelX - cx);
    this.comZ = cm(com.z_cm ?? 5);
    this.loadFrac = this.caster ? clamp((this.comX - this.caster.x) / ((this.wheelX - this.caster.x) || 1e-6), 0.05, 1) : 1;
    { const [xf, xr] = this.wheelCount === 4 ? this.axles : [this.wheelX, this.wheelX]; const ff = this.wheelCount === 4 ? clamp((this.comX - xr) / ((xf - xr) || 1e-6), 0.1, 0.9) : 1;
      this.axleLoad = this.wheelCount === 4 ? [ff, 1 - ff] : [1]; } // her dingile düşen ağırlık oranı (tekerlerdeki toplam yükün)
    this.motor = { name: Mo.model, vNom: mot.volt, w0: mot.rpm * 2 * Math.PI / 60 / Math.max(0.3, 1 - (mot.surt || 0) / (mot.tork || 1)), /* katalogdaki boşta devir sürtünme dahil ölçülür */ tStall: mot.tork * 0.0980665, tFric: mot.surt * 0.0980665, rpm: mot.rpm, iStall: mot.akim || 1.5 };
    // Redüktörlü motorun dönen iç parçaları (rotor) tekerleğe dişli oranının karesiyle yansır: robot daha ağır kalkar, boşta daha uzun kayar
    { const ratio = mot.oran || clamp(9000 / (mot.rpm || 200), 5, 300), J = (mot.rotorJ || (mot.tork > 5 ? 8e-7 : mot.tork > 2 ? 2.5e-7 : 6e-8)) * ratio * ratio; this.motor.jRefl = J; this.motor.ratio = ratio; }
    { const K0 = M.kalibrasyon || {}; const en = this.match && this.match.engineName; const K = (en && K0[en]) || K0; const hz = +K.hiz_carpani; const dn = +K.donus_direnci; this.calib = { hiz: isFinite(hz) && hz > 0 ? hz : 1, donus: isFinite(dn) ? Math.max(-4, Math.min(4, dn)) : 0 }; }
    { const Pl = M.pil || {}, volt = +Pl.volt || 7.4; const tip = BATTERIES[Pl.tip] ? Pl.tip : (Math.abs(volt - 9) < 0.6 ? 'pil9v' : 'liion'); const B = BATTERIES[tip];
      const n = Math.max(1, Math.round(volt / B.hucre)); const mah = +Pl.mah || B.mah;
      // nominal gerilimdeki hücre değeri (yaklaşık %50 dolu) = B.hucre; dolu/boş arası doğrusal model
      this.battery = { volt, mAh: mah, tip, n, dolu: B.dolu * n, bos: B.bos * n, nom: B.hucre * n, rIc: B.rIc * n + 0.03, soc: 1, I: 0, V: B.dolu * n, Imax: 0, Vmin: 99, usedAh: 0 }; }
    const side = (o) => { const r = {}; for (const [k, v] of Object.entries(o || {})) r[k] = pin(v); return r; };
    this.driver = { type: dkey, vBat: +((M.pil || {}).volt) || 7.4, drop: DRIVERS[dkey].dusum, d0: DRIVERS[dkey].d0 ?? DRIVERS[dkey].dusum, rd: DRIVERS[dkey].rd ?? 0, sonum: DRIVERS[dkey].sonum || 'yavas', maxA: DRIVERS[dkey].maxA, L: side(Dr.sol), R: side(Dr.sag), invL: !!Dr.sol_ters, invR: !!Dr.sag_ters, stby: pin(Dr.stby), raw: Dr };
    this.parts = (M.parcalar || []).map(p => ({
      name: p.ad || 'parça', x: cm(p.x), y: cm(p.y), hx: cm(p.uzunluk) / 2, hy: cm(p.genislik ?? p.uzunluk) / 2,
      z0: cm(p.z0 ?? 0), z1: cm(p.z1 ?? 5), ang: (p.aci || 0) * Math.PI / 180, color: p.renk || '#6b7280', shape: p.sekil || 'kutu',
      servoPin: pin(p.servo_pin), pivot: p.pivot ? [cm(p.pivot[0]), cm(p.pivot[1])] : null, angOff: p.aci_ofset || 0, dir: p.yon ?? 1, len: cm(p.uzunluk), solid: p.kati ?? true,
      /* görsel ayrıntı: fiziğe/çarpışmaya girmez, 3B'de tam opak çizilir; eksen: silindirin yönü (x/y/z); malzeme: metal, plastik, kaucuk, led, pcb */
      gorsel: !!p.gorsel, axis: p.eksen || 'z', mat: p.malzeme || null,
      /* tek_yon: [x, y] robot ekseninde 'dışarı' yönü. Yumurta dışarıdan gelirken parçadan geçer, içeri girdikten sonra dışarı çıkamaz (tek yönlü kapakçık) */
      tekYon: Array.isArray(p.tek_yon) ? (() => { const L = Math.hypot(+p.tek_yon[0] || 0, +p.tek_yon[1] || 0) || 1; return [(+p.tek_yon[0] || 0) / L, (+p.tek_yon[1] || 0) / L]; })() : null, ...(p.gorsel ? { solid: false } : {}),
    }));
    const auto = [];
    for (const ax of this.axles) for (const sy of [1, -1]) auto.push({ name: (sy > 0 ? 'Sol' : 'Sağ') + (this.axles.length > 1 ? (ax > this.wheelX ? ' ön' : ' arka') : '') + ' teker', x: ax, y: sy * this.track / 2, hx: this.wheelR, hy: this.wheelW / 2, z0: 0, z1: this.wheelR * 2, ang: 0, color: '#1f2937', auto: 'wheel', solid: true });
    if (this.caster) auto.push({ name: 'Sarhoş teker', x: this.caster.x, y: this.caster.y, hx: this.caster.r, hy: this.caster.r, z0: 0, z1: this.caster.r * 2, ang: 0, color: '#9ca3af', auto: 'caster', solid: true });
    this.parts = auto.concat(this.parts);
    /* görsel ayrıntılar fizik döngüsüne girmez (yüzlerce kablo/vida her adımda dolaşılırsa simülasyon yavaşlar); sadece çizimde kullanılır */
    this.visualParts = this.parts.filter(p => p.gorsel); this.parts = this.parts.filter(p => !p.gorsel);
    this.sensors = (D.sensorler || []).map(s => Object.assign({}, s, {
      type: String(s.tip || '').toUpperCase(), name: s.ad || s.tip, x: cm(s.x), y: cm(s.y), z: cm(s.z ?? 2), ang: (s.aci || 0) * Math.PI / 180,
      range: cm(s.menzil_cm || (String(s.tip).toUpperCase() === 'TCS3200' ? 1.5 : 15)),
      pin: pin(s.pin), trig: pin(s.trig), echo: pin(s.echo), dpin: pin(s.dijital_pin), s0: pin(s.s0), s1: pin(s.s1), s2: pin(s.s2), s3: pin(s.s3), out: pin(s.out),
    }));
    this.servos = (D.servolar || []).map(s => ({ name: s.ad || 'servo', pin: pin(s.pin), speed: s.hiz_derece_s || 450, angle: s.baslangic_aci ?? 90 }));
    { // İç hazne / ayıklayıcı (ör. ağza giren yumurtayı tokat servosuyla bölmelere ayıran robotlar)
      const Hz = M.hazne; this.hazne = null;
      if (Hz && Hz.var !== false && Hz.agiz) { const A = Hz.agiz, rng = (r) => r ? { min: r.min ?? 0, max: r.max ?? 180 } : null;
        this.hazne = { agiz: { x0: cm(Math.min(A.x0, A.x1)), x1: cm(Math.max(A.x0, A.x1)), y0: cm(Math.min(A.y0, A.y1)), y1: cm(Math.max(A.y0, A.y1)) },
          kurallar: (Hz.kurallar || []).map(k => ({ servo: pin(k.servo), r: rng(k), ve: k.ve ? { servo: pin(k.ve.servo), r: rng(k.ve) } : null, hedef: k.hedef || 'disari' })).filter(k => k.servo != null),
          bolmeler: (Hz.bolmeler || []).map(bm => ({ ad: bm.ad || 'bölme', kap: bm.kapasite ?? 5, kapak: pin(bm.kapak), r: rng({ min: bm.acik_min ?? 60, max: bm.acik_max ?? 180 }), cx: cm(bm.cikis ? bm.cikis.x : -12), cy: cm(bm.cikis ? bm.cikis.y : 0), aralik: bm.aralik_ms ?? 250, icerik: [], sonCikis: -9 })),
          disari: { x: cm(Hz.disari ? Hz.disari.x : 0), y: cm(Hz.disari ? Hz.disari.y : -14), v: (Hz.disari && Hz.disari.hiz_cms != null ? Hz.disari.hiz_cms : 40) / 100 } };
      }
    }
    const L = D.led; this.led = L ? { type: L.tip === 'NeoPixel' ? 'neo' : 'two', r: pin(L.kirmizi_pin), b: pin(L.mavi_pin), pin: pin(L.pin), x: cm(L.x || 0), y: cm(L.y || 0), z: cm(L.z ?? 9), lx: cm(L.uzunluk || 5), ly: cm(L.genislik || 1.2), n: L.adet || 0 } : null;
    this.circuit = (D.yerlesim || []).map(c => ({ name: c.ad, x: cm(c.x), y: cm(c.y), z: cm(c.z ?? 8), hx: cm(c.uzunluk) / 2, hy: cm(c.genislik) / 2, h: cm(c.kalinlik ?? 1.2), color: c.renk || '#0f766e' }));
    this.stop = M.acil_stop ? { x: cm(M.acil_stop.x), y: cm(M.acil_stop.y), z: cm(M.acil_stop.z ?? 8) } : null;
    this.model3d = Pf._stl ? Object.assign({}, M.model3d || {}, { bbox: Pf._stl.bbox, pos: Pf._stl.pos, objects: Pf._stl.objects }) : null;
    // kartlar arası teller
    this.links = new Map();
    for (const pair of (Pf.kart_baglantilari || [])) {
      const ks = (Array.isArray(pair) ? pair : String(pair).split(/<->|↔|-|,/)).map(x => pin(String(x).trim())).filter(k => k != null);
      if (ks.length < 2) continue; const g = new Set(ks); for (const k of ks) { const old = this.links.get(k); if (old) for (const o of old) g.add(o); }
      for (const k of g) this.links.set(k, g);
    }
    let minX = 1, maxX = -1, minY = 1, maxY = -1;
    for (const p of this.parts) if (p.servoPin == null) { minX = Math.min(minX, p.x - p.hx); maxX = Math.max(maxX, p.x + p.hx); minY = Math.min(minY, p.y - p.hy); maxY = Math.max(maxY, p.y + p.hy); }
    const drag = M.hava_cda_cm2;
    const height = Math.max(0.01, ...this.parts.map(p => p.z1 || 0));
    // CdA ölçümü yoksa dış ölçülerden elde edilen kaba bir ön alan tahmini kullanılır.
    this.dragArea = drag != null && drag !== '' && Number.isFinite(+drag) && +drag >= 0
      ? +drag / 10000 : Math.max(0, maxY - minY) * height;
    this.inertia = this.mass * ((maxX - minX) ** 2 + (maxY - minY) ** 2) / 12 || 0.005; this.boyut = { L: Math.max(0.05, maxX - minX), W: Math.max(0.05, maxY - minY), H: height };
    this.radius = 0.02 + Math.max(0.1, ...this.parts.map(p => p.servoPin != null && p.pivot ? Math.hypot(p.pivot[0], p.pivot[1]) + p.len : Math.hypot(Math.abs(p.x) + p.hx, Math.abs(p.y) + p.hy)));
  }
  reset(pose) {
    this.state = { x: pose.x, y: pose.y, th: pose.th, vx: 0, vy: 0, w: 0, z: this.wheelR, tilt: 0 };
    this.trail = []; this.servoAng = {}; this.servoVel = {}; for (const s of this.servos) this.servoAng[s.pin] = s.angle;
    this.wheelInfo = { L: { V: 0, F: 0, slip: false, rpm: 0, spin: 0 }, R: { V: 0, F: 0, slip: false, rpm: 0, spin: 0 } };
    this.serial = []; this.warnings = []; this.rts = []; this.stats = { slipT: 0, driveT: 0, stuckT: 0, wallHits: 0, maxTilt: 0, amp: 0, ampT: 0, ampPeak: 0, mAh: 0 };
  }
  compile() {
    const errs = [];
    this.rts = this.boards.map((b, bi) => {
      const rt = new Runtime(this.match, this, bi);
      try { const { prog, tr } = compile(b.kod || '', rt.api()); rt.prog = prog; rt.tr = tr; }
      catch (e) { rt.compileError = e; errs.push({ board: b.id, msg: e.message, js: e.js }); rt.out('✖ ' + e.message); }
      return rt;
    });
    return errs;
  }
  rtOf(key) { return this.rts[Math.floor(key / 100)] || null; }
  duty(key) { if (key == null) return 0; if (this.cut && this.cut.has(key)) return 0; const rt = this.rtOf(key); if (!rt) return 0; const s = rt.pins[key]; if (!s) return 0; if (s.pwm != null) return s.pwm; return s.mode === 1 ? s.v : 0; }
  servoTarget(key) { const rt = this.rtOf(key); return rt && key in rt.servoT ? rt.servoT[key] : null; }
  readDigital(k, rt) {
    if (this.cut && this.cut.has(k)) return RNG() < 0.5 ? 1 : 0;
    const r = Sensors.digital(this.match, this, k, rt); if (r != null) return r;
    const g = this.links.get(k); if (g) for (const o of g) { if (o === k) continue; const ort = this.rtOf(o); const os = ort && ort.pins[o]; if (os && (os.mode === 1 || os.pwm != null)) return os.pwm != null ? (os.pwm > 0.5 ? 1 : 0) : os.v; }
    const s = rt.pins[k]; if (s && s.mode === 1) return s.v; if (s && s.pull) return 1; return 0;
  }
  runPrograms(t) { for (const rt of this.rts) rt.runUntil(t); }
  // ---- geometri ----
  partPose(p) {
    if (p.servoPin != null && p.pivot) { const a = ((p.angOff + p.dir * (this.servoAng[p.servoPin] ?? 0)) * Math.PI) / 180; return { cx: p.pivot[0] + Math.cos(a) * p.len / 2, cy: p.pivot[1] + Math.sin(a) * p.len / 2, a, pivot: p.pivot, wS: p.dir * (this.servoVel[p.servoPin] || 0) * Math.PI / 180 }; }
    return { cx: p.x, cy: p.y, a: p.ang, pivot: null, wS: 0 };
  }
  toWorld(lx, ly) { const s = this.state, c = Math.cos(s.th), n = Math.sin(s.th); return [s.x + c * lx - n * ly, s.y + n * lx + c * ly]; }
  cachedParts(t) { if (this._cpT !== t || !this._cp) { this._cp = this.worldParts(); this._cpT = t; } return this._cp; }
  worldParts(list) {
    const out = [], th = this.state.th;
    for (const p of (list || this.parts)) {
      const pp = this.partPose(p); const [wx, wy] = this.toWorld(pp.cx, pp.cy); const a = th + pp.a, c = Math.cos(a), s = Math.sin(a);
      const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [wx + c * u * p.hx - s * v * p.hy, wy + s * u * p.hx + c * v * p.hy]);
      out.push({ p, wx, wy, a, c, s, corners, piv: pp.pivot ? this.toWorld(pp.pivot[0], pp.pivot[1]) : null, wS: pp.wS });
    }
    return out;
  }
  envelope(servoAt) {
    const saved = this.servoAng; if (servoAt) { this.servoAng = Object.assign({}, saved); for (const s of this.servos) this.servoAng[s.pin] = s.angle; }
    let minX = 1, maxX = -1, minY = 1, maxY = -1;
    for (const p of this.parts) { const pp = this.partPose(p), cc = Math.cos(pp.a), ss = Math.sin(pp.a);
      for (const [u, v] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const x = pp.cx + cc * u * p.hx - ss * v * p.hy, y = pp.cy + ss * u * p.hx + cc * v * p.hy; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); } }
    for (const c of this.circuit) { minX = Math.min(minX, c.x - c.hx); maxX = Math.max(maxX, c.x + c.hx); minY = Math.min(minY, c.y - c.hy); maxY = Math.max(maxY, c.y + c.hy); }
    if (this.model3d && this.model3d.bbox) { const b = this.model3d.bbox; minX = Math.min(minX, b[0]); maxX = Math.max(maxX, b[3]); minY = Math.min(minY, b[1]); maxY = Math.max(maxY, b[4]); }
    this.servoAng = saved; return { minX, maxX, minY, maxY };
  }
  height() { let h = Math.max(...this.parts.map(p => p.z1), ...this.circuit.map(c => c.z + c.h), this.stop ? this.stop.z + 0.038 : 0, this.led ? this.led.z + 0.008 : 0); if (this.model3d && this.model3d.bbox) h = Math.max(h, this.model3d.bbox[5]); return h; }
  sensorWorld(sn) { const [x, y] = this.toWorld(sn.x, sn.y); return { x, y, a: this.state.th + sn.ang, z: sn.z }; }
  pointVel(rx, ry) { const s = this.state; return [s.vx - s.w * ry, s.vy + s.w * rx]; }
  applyImp(rx, ry, jx, jy) { const s = this.state; s.vx += jx / this.mass; s.vy += jy / this.mass; s.w += (rx * jy - ry * jx) / this.inertia; }
  invMass(rx, ry, nx, ny) { const cr = rx * ny - ry * nx; return 1 / this.mass + cr * cr / this.inertia; }
  sideVoltage(side) {
    const D = this.driver, pins = side === 'L' ? D.L : D.R;
    const dig = (k) => k == null ? 0 : (this.duty(k) > 0.5 ? 1 : 0);
    const Vs = Math.max(0, D.vBat * (this.batFactor || 1) - this.surucuDusum(side)); let V = 0, mode = 'coast', d = 0, sonum = 'yavas';
    if (D.stby != null && !dig(D.stby)) return { V: 0, mode: 'coast', duty: 0 };
    const t = D.type;
    if (t === 'L9110' || t === 'DRV8833' || t === 'MX1508') {
      const a = this.duty(pins.ia), b = this.duty(pins.ib); d = Math.max(a, b);
      if (a === 0 && b === 0) mode = 'coast'; else if (Math.abs(a - b) < 1e-6) { mode = 'brake'; } else { mode = 'drive'; V = (a - b) * Vs; d = Math.abs(a - b); sonum = Math.min(a, b) === 0 ? 'hizli' : 'yavas'; /* bir giriş LOW iken diğerine PWM: kapalı anda serbest (hızlı sönüm); bir giriş HIGH iken: fren (yavaş) */ }
    } else if (t === 'BTS7960') {
      const en = pins.en == null ? 1 : this.duty(pins.en); const a = this.duty(pins.rpwm), b = this.duty(pins.lpwm);
      if (en <= 0.001) mode = 'coast'; else if (a === 0 && b === 0) { mode = 'brake'; d = 1; } else if (Math.abs(a - b) < 1e-6) { mode = 'brake'; d = a; } else { mode = 'drive'; V = (a - b) * Vs * (en < 0.999 ? en : 1); d = Math.abs(a - b) * (en < 0.999 ? en : 1); sonum = en < 0.999 ? 'hizli' : 'yavas'; /* R_EN/L_EN'e PWM verilirse kapalı anda köprü serbest kalır */ }
    } else {
      const ek = pins.en ?? pins.pwm; const en = ek == null ? 1 : this.duty(ek); const i1 = dig(pins.in1), i2 = dig(pins.in2); d = en;
      if (en <= 0) mode = 'coast'; else if (i1 === i2) mode = 'brake'; else { mode = 'drive'; V = (i1 ? 1 : -1) * Vs * en; sonum = t === 'TB6612' ? 'yavas' : 'hizli'; /* L298N/L293D: EN'e PWM → kapalı anda serbest; TB6612: PWM LOW → kısa fren */ }
    }
    if (side === 'L' ? D.invL : D.invR) V = -V;
    if (this.gain) V *= this.gain[side];
    if (this.calib && this.calib.hiz !== 1) V *= this.calib.hiz;
    return { V, mode, duty: d, sonum };
  }
  /* sürücünün gerilim düşümü: bir önceki adımdaki o yanın motor akımına göre (bipolar L298N'de akım arttıkça daha çok gerilim kaybolur) */
  surucuDusum(side) { const D = this.driver; const I = (this._Iyan && this._Iyan[side]) || 0; return D.d0 + D.rd * Math.min(I, (D.maxA || 2) * 1.5); }
  ledColor() {
    if (this._ledOverride !== undefined) return this._ledOverride;
    const L = this.led; if (!L) return null;
    if (L.type === 'neo') { const rt = L.pin != null && this.rtOf(L.pin); const px = rt && rt.neo[L.pin]; if (!px || !px.length) return null; let r = 0, b = 0; for (const c of px) { r += (c >> 16) & 255; b += c & 255; } r /= px.length; b /= px.length; if (r < 20 && b < 20) return null; return r > 2 * b ? 'red' : b > 2 * r ? 'blue' : 'mor'; }
    const r = L.r != null && this.duty(L.r) > 0.1, b = L.b != null && this.duty(L.b) > 0.1; return r && b ? 'mor' : r ? 'red' : b ? 'blue' : null;
  }
  // donanım pin listesi (kontrol ve monitör için)
  hardwarePins() {
    const out = []; const add = (k, role, kind) => { if (k != null) out.push({ key: k, role, kind }); };
    const D = this.driver; for (const [s, lab] of [['L', 'Sol motor'], ['R', 'Sağ motor']]) for (const [pk, k] of Object.entries(D[s])) add(k, `${lab} ${pk.toUpperCase()}`, 'out');
    add(D.stby, 'Sürücü STBY', 'out');
    for (const s of this.sensors) for (const pk of ['pin', 'dpin', 'trig', 'echo', 's0', 's1', 's2', 's3', 'out']) if (s[pk] != null) add(s[pk], `${s.name} ${pk === 'pin' ? '' : pk.toUpperCase()}`.trim(), ['trig', 's0', 's1', 's2', 's3'].includes(pk) ? 'out' : 'in');
    for (const s of this.servos) add(s.pin, s.name, 'servo');
    if (this.led) { if (this.led.type === 'neo') add(this.led.pin, 'NeoPixel LED', 'neo'); else { add(this.led.r, 'LED kırmızı', 'out'); add(this.led.b, 'LED mavi', 'out'); } }
    for (const [k] of this.links) add(k, 'Kartlar arası tel', 'link');
    return out;
  }
}

// =====================================================================================
//                                  SENSÖRLER
// =====================================================================================
function rayOBB(ox, oy, dx, dy, wp) { // ışın - döndürülmüş dikdörtgen
  const p = wp.p; const rx = ox - wp.wx, ry = oy - wp.wy;
  const lx = wp.c * rx + wp.s * ry, ly = -wp.s * rx + wp.c * ry, ldx = wp.c * dx + wp.s * dy, ldy = -wp.s * dx + wp.c * dy;
  let t0 = -Infinity, t1 = Infinity;
  for (const [o, d, h] of [[lx, ldx, p.hx], [ly, ldy, p.hy]]) {
    if (Math.abs(d) < 1e-12) { if (o < -h || o > h) return null; continue; }
    let a = (-h - o) / d, b = (h - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return null;
  }
  return t1 < 0 ? null : Math.max(0, t0);
}
// ışın - döndürülmüş kutu (3B: yatay doğrultu dx,dy; yükseklik z + t·tz). {t, ax, sg} ya da null; ax: 0/1 yan yüzler, 2 üst/alt, -1 içeride
function rayOBB3(ox, oy, oz, dx, dy, tz, wp, tol) {
  const p = wp.p, rx = ox - wp.wx, ry = oy - wp.wy;
  const lx = wp.c * rx + wp.s * ry, ly = -wp.s * rx + wp.c * ry, ldx = wp.c * dx + wp.s * dy, ldy = -wp.s * dx + wp.c * dy;
  const zc = (p.z0 + p.z1) / 2, hz = (p.z1 - p.z0) / 2 + tol; let t0 = -Infinity, t1 = Infinity, ax = -1, sg = 0;
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? lx : k === 1 ? ly : oz - zc, d = k === 0 ? ldx : k === 1 ? ldy : tz, h = k === 0 ? p.hx : k === 1 ? p.hy : hz;
    if (Math.abs(d) < 1e-12) { if (o < -h || o > h) return null; continue; }
    let a = (-h - o) / d, b = (h - o) / d; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = k; sg = d > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 > t1) return null;
  }
  if (t1 < 0) return null; return t0 < 0 ? { t: 0, ax: -1, sg: 0 } : { t: t0, ax, sg };
}
const DEG = Math.PI / 180;
/* HC-SR04 huzmesi: merkez + 6° halka (6 ışın) + 12° halka (6 ışın) = 13 ışın [yatay sapma, dikey sapma, eksenden açı] */
const US_KONI = (() => { const a = [[0, 0, 0]]; for (let i = 0; i < 6; i++) { const f = i * Math.PI / 3; a.push([6 * DEG * Math.cos(f), 6 * DEG * Math.sin(f), 6 * DEG]); } for (let i = 0; i < 6; i++) { const f = i * Math.PI / 3 + Math.PI / 6; a.push([12 * DEG * Math.cos(f), 12 * DEG * Math.sin(f), 12 * DEG]); } return a; })();
const aciFark = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const ortamIsik = (m) => { const G = m && m.opts && m.opts.gercek; return G && G.ortam_isik ? clamp(+G.ortam_isik || 0, 0, 1) : 0; };
const sesHizi = (m) => { const G = m && m.opts && m.opts.gercek; return G && G.sicaklik_c != null && isFinite(+G.sicaklik_c) ? 331.3 + 0.606 * +G.sicaklik_c : 343; };
const CALKEY = { 'kırmızı': 'kirmizi', 'mavi': 'mavi', 'yeşil': 'yesil', 'beyaz': 'beyaz', 'boş': 'bos', 'robot': 'bos' };
const CAL_COLORS = [['kirmizi', 'Kırmızı yumurta'], ['mavi', 'Mavi yumurta'], ['yesil', 'Yeşil yumurta'], ['beyaz', 'Beyaz zemin / duvar'], ['bos', 'Önü boş']];
const Sensors = {
  calTCS(s, name) {
    const K = s.kalibrasyon; if (!K) return null; const get = (k) => { const a = K[k]; return Array.isArray(a) && a.slice(0, 3).every(v => v !== '' && v != null && isFinite(+v) && +v > 0) ? a.map(Number) : null; };
    let a = name === 'ceza' ? (get('kirmizi') && get('mavi') ? get('kirmizi').map((v, i) => (v + get('mavi')[i]) / 2) : null) : get(CALKEY[name]); if (!a) return null;
    return [a[0], a[1], a[2], a[3] > 0 ? a[3] : Math.min(a[0], a[1], a[2]) * 0.6];
  },
  // modelin bir yüzey için verdiği TCS3200 periyotları [R, G, B, C] (µs)
  tcsModel(s, surf) { const sc = (s.s0 == null && s.s1 == null) ? (s.olcek ?? 20) / 100 : 0.2; const per = (r) => 1e6 / (2 * 60000 * sc * (0.25 + 0.75 * r)); const [R, G, B] = surf.rgb; return [per(R), per(G), per(B), per((R + G + B) / 3 * 1.6)].map(v => Math.round(v)); },
  /* Işın izleme. opts.el: yukarı (+) / aşağı (−) eğim (rad). Dönen d: ışın boyunca gerçek uzaklık; n: çarpılan yüzeyin normali [x,y,z].
     Eğimli ışın zemine çarpabilir (hit 'zemin'). wallTol/eggTol/robotTol: eski tek ışınlı sensörlerin dikey hoşgörüsü (huzmeli sensörler 0 verir). */
  ray(m, rb, x, y, a, z, maxD, opts = {}) {
    const el = opts.el || 0, ce = Math.cos(el), tz = Math.tan(el);
    if (m.rayCast3D) { const r = m.rayCast3D(rb, x, y, z, a, maxD, el); if (r) {
      if (r.hit && r.hit.robot && !r.hit.part) r.hit = { robot: r.hit.robot, part: Sensors.partAt(m, r.hit.robot, x + Math.cos(a) * ce * r.d, y + Math.sin(a) * ce * r.d, z + Math.sin(el) * r.d) };
      if (tz < -1e-9) { const df = -z / tz / ce; if (df < r.d) return { d: df, hit: 'zemin', n: [0, 0, 1] }; } return r; } }
    const F = RULES.FIELD, dx = Math.cos(a), dy = Math.sin(a); let best = maxD * ce, hit = null, n = null;
    if (tz < -1e-9) { const tf = -z / tz; if (tf < best) { best = tf; hit = 'zemin'; n = [0, 0, 1]; } }
    const wTop = RULES.WALL_H + (opts.wallTol ?? 0.01);
    if (z <= wTop || tz < 0) {
      const w = (t, nx, ny) => { if (t >= 0 && t < best) { const h = z + t * tz; if (h <= wTop && h >= -1e-9) { best = t; hit = 'duvar'; n = [nx, ny, 0]; } } };
      if (dx > 1e-9) w((F - x) / dx, -1, 0); if (dx < -1e-9) w(-x / dx, 1, 0); if (dy > 1e-9) w((F - y) / dy, 0, -1); if (dy < -1e-9) w(-y / dy, 0, 1);
    }
    const eTop = RULES.EGG_H + (opts.eggTol ?? 0.012);
    if (z <= eTop || tz < 0) {
      const r = RULES.EGG_R;
      for (const e of m.eggs) { if (e.gone) continue; const ox = e.x - x, oy = e.y - y; const tc = ox * dx + oy * dy; if (tc < -r) continue; const d2 = ox * ox + oy * oy - tc * tc; if (d2 > r * r) continue;
        const hw = Math.sqrt(r * r - d2), t = tc - hw; if (t < 0 || t >= best) continue; const h = z + t * tz;
        if (h <= eTop && h >= 0) { best = t; hit = e; n = [(x + dx * t - e.x) / r, (y + dy * t - e.y) / r, 0]; }
        else if (tz < 0 && h > eTop) { const tt = (eTop - z) / tz; if (tt <= tc + hw && tt < best) { best = tt; hit = e; n = [0, 0, 1]; } } }
    }
    const rTol = opts.robotTol ?? 0.01;
    for (const o of opts.robots || m.robots) { if (o === rb) continue; if (Math.hypot(o.state.x - x, o.state.y - y) > maxD + (o.radius || 0.3)) continue;
      for (const wp of o.cachedParts(m.time)) { if (tz === 0 && (z < wp.p.z0 - rTol || z > wp.p.z1 + rTol)) continue; const q = rayOBB3(x, y, z, dx, dy, tz, wp, rTol); if (q && q.t < best) { best = q.t; hit = { robot: o, part: wp.p }; n = Sensors._kutuNormal(wp, q); } } }
    if (opts.self) for (const wp of rb.worldParts()) { if (wp.p.auto || !wp.p.solid) continue; if (tz === 0 && (z < wp.p.z0 || z > wp.p.z1)) continue; const q = rayOBB3(x, y, z, dx, dy, tz, wp, 0); if (q && q.t > 0.002 && q.t < best) { best = q.t; hit = { self: wp.p }; n = Sensors._kutuNormal(wp, q); } }
    return { d: best / ce, hit, n };
  },
  /* Huzme konisine (yarı açı ha, menzil L) girebilecek robotlar: her ışında bütün parçaları denememek için */
  _koniRobot(m, rb, w, ha, L) { const o = []; for (const r of m.robots) { if (r === rb) continue; const dx = r.state.x - w.x, dy = r.state.y - w.y, d = Math.hypot(dx, dy), R = r.radius || 0.3;
    if (d > L + R) continue; if (d > R && Math.abs(aciFark(Math.atan2(dy, dx) - w.a)) > ha + Math.asin(R / d)) continue; o.push(r); } return o; },
  _kutuNormal(wp, q) { return q.ax === 0 ? [wp.c * q.sg, wp.s * q.sg, 0] : q.ax === 1 ? [-wp.s * q.sg, wp.c * q.sg, 0] : q.ax === 2 ? [0, 0, q.sg] : null; },
  /* 3B ışın izleme sadece "robot" der; çarpma noktasından hangi parça olduğunu bulur (renk → IR yansıtma) */
  partAt(m, o, px, py, pz) { let best = null, bd = 0.012;
    for (const wp of o.cachedParts(m.time)) { const p = wp.p, rx = px - wp.wx, ry = py - wp.wy; const lx = wp.c * rx + wp.s * ry, ly = -wp.s * rx + wp.c * ry;
      const ex = Math.max(0, Math.abs(lx) - p.hx, Math.abs(ly) - p.hy, p.z0 - pz, pz - p.z1); if (ex < bd) { bd = ex; best = p; } } return best; },
  /* HC-SR04 (40 kHz): ~15° koni (13 ışın, yön kazancı −6 dB @ 7,5°); düz duvara geliş açısı ~42°'yi geçen ışından yankı dönmez (aynasal yansıma),
     saha köşeleri köşe yansıtıcıdır (her açıda yankı); yumurta küçük hedeftir (en çok ~0,9 m), robotun girintili yüzeyi ~65°'ye kadar yankı verir.
     En az 2 cm, en çok 4 m. olcum=true (gerçek pulseIn/NewPing) iken gürültü, menzil sınırında kaçan yankı ve başka sensörün sesi (karışma) eklenir;
     ekrana çizim için çağrılınca (olcum yok) RNG harcanmaz, gürültüsüz değer döner. */
  ultrasonic(m, rb, s, olcum) {
    const w = rb.sensorWorld(s), F = RULES.FIELD; let best = null, oran = 0;
    const cosDuvar = Math.cos((s.yansima_aci ?? 42) * DEG), cosRobot = Math.cos(65 * DEG), k0 = 0.6931 / Math.pow((s.huzme_der ?? 7.5) * DEG, 2);
    const op = { wallTol: 0, eggTol: 0, robotTol: 0, el: 0, robots: Sensors._koniRobot(m, rb, w, 16 * DEG, 4.0) };
    for (const [da, de, th] of US_KONI) {
      op.el = de; const r = Sensors.ray(m, rb, w.x, w.y, w.a + da, w.z, 4.0, op);
      if (!r.hit || r.hit === 'zemin') continue; /* zemine sıyırarak çarpan ses geri dönmez */
      const ce = Math.cos(de), ux = Math.cos(w.a + da) * ce, uy = Math.sin(w.a + da) * ce, uz = Math.sin(de);
      const cosI = r.n ? Math.abs(ux * r.n[0] + uy * r.n[1] + uz * r.n[2]) : 1; let Rmax;
      if (r.hit === 'duvar') { Rmax = 4.0; const px = w.x + ux * r.d, py = w.y + uy * r.d, kose = (px < 0.04 || px > F - 0.04) && (py < 0.04 || py > F - 0.04);
        if (!kose && cosI < cosDuvar) Rmax = 0.35 * cosI; } /* aynasal sınırın ötesinde yalnız yüzey pürüzünden dağılan zayıf yankı: çok yakında (60°'de ≲17 cm) */
      else if (r.hit.robot) { Rmax = 3.0; if (cosI < cosRobot) continue; }
      else continue; /* yumurtalar aşağıda tek tek hesaplanır (küçük hedef ışın aralığından kaçmasın) */
      const Reff = Rmax * Math.exp(-k0 * th * th); if (r.d > Reff) continue;
      if (best == null || r.d < best) { best = r.d; oran = r.d / Reff; }
    }
    /* Yumurta: Ø4×2 cm silindir. Yan yüzü her yönden yankı verir (düz üstü ayna gibidir, yankı vermez). Huzmenin içine giren en yakın noktası
       ve o noktanın eksenden açısı (sensör yumurtadan yüksekse aşağı bakma açısı dahil) hesaplanır; arada başka cisim varsa görülmez. */
    const rE = RULES.EGG_R, hE = RULES.EGG_H, zc = clamp(w.z, 0, hE);
    for (const e of m.eggs) { if (e.gone) continue; const ex = e.x - w.x, ey = e.y - w.y, D = Math.hypot(ex, ey); if (D <= rE || D > 0.95) continue;
      const Dh = D - rE, yol = Math.hypot(Dh, w.z - zc); if (best != null && yol >= best) continue;
      const yat = Math.max(0, Math.abs(aciFark(Math.atan2(ey, ex) - w.a)) - Math.asin(rE / D)), dik = Math.atan2(Math.abs(w.z - zc), Dh), th2 = yat * yat + dik * dik;
      if (th2 > (15 * DEG) ** 2) continue; const Reff = 0.9 * Math.exp(-k0 * th2); if (yol > Reff) continue;
      const el = Math.atan2(zc - w.z, Dh), r = Sensors.ray(m, rb, w.x, w.y, Math.atan2(ey, ex), w.z, yol + 0.03, { el, wallTol: 0, eggTol: 0.001, robotTol: 0 });
      if (r.hit && r.hit !== e && r.d < yol - 0.005) continue; best = yol; oran = yol / Reff; }
    if (olcum) {
      if (best != null && oran > 0.85 && RNG() < (oran - 0.85) / 0.15 * 0.5) best = null; /* zayıf yankı: menzil sınırında bazen kaçar */
      best = Sensors._karisma(m, rb, s, w, best);
    }
    if (best == null) return null;
    if (best < 0.02) return olcum ? 0.02 + RNG() * 0.01 : 0.02;
    return olcum ? best + (RNG() + RNG() - 1) * 0.003 + best * 0.004 * (RNG() - 0.5) : best;
  },
  /* Karışma: son 40 ms içinde başka bir HC-SR04 (rakibin ya da kendi robotunun) bu sensöre doğru ses gönderdiyse ve bu sensör ona bakıyorsa,
     doğrudan gelen ses kendi yankısından önce ulaşırsa daha kısa (yanlış) mesafe okunur. */
  _karisma(m, rb, s, w, best) {
    const L0 = m._usPing; if (!L0 || !L0.length) return best; const c = sesHizi(m), k0 = 0.6931 / Math.pow(7.5 * DEG, 2);
    for (const p of L0) { if (p.s === s) continue; const dtp = m.time - p.t; if (dtp < 0 || dtp > 0.04) continue;
      const vx = w.x - p.x, vy = w.y - p.y, L = Math.hypot(vx, vy); if (L < 0.03) continue;
      const a1 = aciFark(Math.atan2(vy, vx) - p.a), a2 = aciFark(Math.atan2(-vy, -vx) - w.a); if (Math.abs(a1) > 15 * DEG || Math.abs(a2) > 15 * DEG) continue;
      if (L > 8 * Math.exp(-k0 * (a1 * a1 + a2 * a2) / 2)) continue;
      const tv = L / c - dtp; if (tv > 0.0002) { const dg = tv * c / 2; if (best == null || dg < best) best = dg; } }
    return best;
  },
  _pingKaydet(m, rb, s) { const w = rb.sensorWorld(s); const L = m._usPing || (m._usPing = []); L.push({ s, x: w.x, y: w.y, a: w.a, t: m.time }); if (L.length > 8) L.shift(); },
  irObstacle(m, rb, s) { if (s._mT === m.time && s._mR === rb) return s._mV; const v = Sensors._ir(m, rb, s); s._mT = m.time; s._mR = rb; s._mV = v; return v; },
  // eski yansıtma tablosu (geri uyumluluk için duruyor; IR modeli irRho kullanır)
  reflect(hit) { if (!hit) return 0; if (hit === 'duvar') return 1; if (hit.kind) return { red: 0.75, blue: 0.5, green: 0.6, penalty: 0.6 }[hit.kind] ?? 0.6;
    if (hit.robot) { const c = hit.part && hit.part.color; if (c && /^#[0-9a-f]{6}$/i.test(c)) { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); const L = 0.3 * v[0] + 0.55 * v[1] + 0.15 * v[2]; return clamp(0.25 + 0.75 * L, 0.25, 1); } return 0.55; } return 0.7; },
  /* Yakın kızılötesi (850–940 nm) yansıtma oranı: beyaz mat boya/sunta ~0,9 (menzil buna göre ayarlanır), boyalı yumurtalar 0,3–0,6,
     robot parçaları renginin parlaklığına göre (siyah plastik ~0,05). Zemin: beyaz 0,8, renkli köşeler daha az. */
  irRho(m, hit, px, py) { if (!hit) return 0; if (hit === 'duvar') return 0.9;
    if (hit === 'zemin') { const z = m.zoneOf ? m.zoneOf(px, py) : null; return z ? 0.35 : 0.8; }
    if (hit.kind) return { red: 0.6, blue: 0.3, green: 0.4, penalty: 0.45 }[hit.kind] ?? 0.45;
    if (hit.robot) { const c = hit.part && hit.part.color; if (c && /^#[0-9a-f]{6}$/i.test(c)) { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); const L = 0.3 * v[0] + 0.55 * v[1] + 0.15 * v[2]; return 0.05 + 0.85 * L; } return 0.35; }
    return 0.5; },
  /* Kızılötesi engel sensörü (MZ80/E18-D80NK, FC-51): menzil_cm beyaz yüzeye dik bakarken ayarlanan mesafedir. Alınan ışık ∝ ρ·cos(geliş)/d²
     olduğundan algılama mesafesi = menzil·√(ρ/0,9 · cos(geliş) · huzme kazancı). Huzme ±huzme_der (varsayılan 4°) 5 ışınla örneklenir.
     Karşılaştırıcıda histerezis (varsayılan %12: algıladıktan sonra bırakması için cismin biraz daha uzaklaşması gerekir) ve eşik çevresinde gürültü var.
     Ortam ışığı (gercek.ortam_isik 0–1) menzili kısaltır. Robot kendi parçalarını görmez. */
  _ir(m, rb, s) {
    const w = rb.sensorWorld(s), R = s.range, b = (s.huzme_der ?? 4) * DEG; let oran = Infinity;
    const amb = 1 - 0.25 * ortamIsik(m), op = { wallTol: 0, eggTol: 0, robotTol: 0, el: 0, robots: Sensors._koniRobot(m, rb, w, b * 1.2, R * 1.3) };
    for (let i = 0; i < 5; i++) {
      const da = i === 1 ? b : i === 2 ? -b : 0, de = i === 3 ? b : i === 4 ? -b : 0, g = i ? 0.5 : 1;
      op.el = de; const r = Sensors.ray(m, rb, w.x, w.y, w.a + da, w.z, R * 1.3, op); if (!r.hit) continue;
      const ce = Math.cos(de), ux = Math.cos(w.a + da) * ce, uy = Math.sin(w.a + da) * ce, uz = Math.sin(de);
      const kind = r.hit.kind && !r.hit.robot; /* yumurta yan yüzü silindir: ortalama cos = π/4 */
      const cosI = kind && r.n && r.n[2] < 0.5 ? 0.785 : r.n ? Math.abs(ux * r.n[0] + uy * r.n[1] + uz * r.n[2]) : 1;
      const rho = Sensors.irRho(m, r.hit, w.x + ux * r.d, w.y + uy * r.d);
      const Dmax = R * Math.sqrt(Math.max(0, rho / 0.9 * cosI * g)) * amb; if (Dmax <= 1e-4) continue;
      oran = Math.min(oran, r.d / Dmax);
    }
    let esik = s._irOn ? 1 + (s.histerezis ?? 0.12) : 1;
    if (oran > 0.85 && oran < 1.3) esik *= 1 + (RNG() - 0.5) * 0.06;
    const v = oran <= esik; s._irOn = v; return v;
  },
  surfaceAt(m, x, y) {
    const r = RULES.EGG_R;
    for (const e of m.eggs) { if (e.gone) continue; const dx = x - e.x, dy = y - e.y; if (dx * dx + dy * dy <= r * r) return Sensors.eggSurface(e, x, y); }
    const z = m.zoneOf(x, y); return z ? SURF[z] : SURF.white;
  },
  eggSurface(e, x, y) {
    if (e.kind !== 'penalty') return SURF[e.kind];
    const ang = Math.atan2(y - e.y, x - e.x) - e.phi; if (Math.hypot(x - e.x, y - e.y) < 0.004) return { ir: (SURF.red.ir + SURF.blue.ir) / 2, rgb: SURF.red.rgb.map((v, i) => (v + SURF.blue.rgb[i]) / 2), name: 'ceza' };
    return Math.sin(ang) >= 0 ? SURF.red : SURF.blue;
  },
  /* TCRT5000: ışık lekesi sensör yüksekliğinin ~%30'u yarıçapında; renk sınırında iki yüzeyin karışımını okur (merkez ağırlıklı 5 nokta). */
  tcrt(m, rb, s) { const w = rb.sensorWorld(s); const K = s.kalibrasyon;
    const val = (x, y) => { const sf = Sensors.surfaceAt(m, x, y); const ck = K && K[CALKEY[sf.name]]; return ck != null && ck !== '' && Number.isFinite(+ck) ? +ck : sf.ir; };
    const rs = clamp(0.3 * w.z, 0.0015, 0.01); let v = 2 * val(w.x, w.y) + val(w.x + rs, w.y) + val(w.x - rs, w.y) + val(w.x, w.y + rs) + val(w.x, w.y - rs); v /= 6;
    if (w.z > 0.03) v = v + (1010 - v) * Math.min(1, (w.z - 0.03) / 0.03); return clamp(Math.round(v + (RNG() - 0.5) * 16), 0, 1023); },
  colorTarget(m, rb, s) { return Sensors.colorHit(m, rb, s).surf; },
  /* TCS3200'ün baktığı yüzey ve yüzeye uzaklığı (h, m). Aşağı bakan: sensör yüksekliği (altında yumurta varsa yumurtanın üstüne). */
  colorHit(m, rb, s) {
    const w = rb.sensorWorld(s);
    if ((s.bakis || 'asagi') === 'asagi') { const sf = Sensors.surfaceAt(m, w.x, w.y), r2 = RULES.EGG_R * RULES.EGG_R; const ust = m.eggs.some(e => !e.gone && (e.x - w.x) ** 2 + (e.y - w.y) ** 2 <= r2) ? RULES.EGG_H : 0; return { surf: sf, h: Math.max(0.002, w.z - ust) }; }
    const r = Sensors.ray(m, rb, w.x, w.y, w.a, w.z, s.range, { wallTol: 0 }); if (!r.hit) return { surf: SURF.none, h: Infinity };
    if (r.hit === 'duvar') return { surf: SURF.white, h: r.d }; if (r.hit.robot) return { surf: SURF.robot, h: r.d };
    return { surf: Sensors.eggSurface(r.hit, w.x + Math.cos(w.a) * r.d, w.y + Math.sin(w.a) * r.d), h: r.d };
  },
  /* TCS3200 kendi 4 beyaz LED'iyle aydınlatır: yüzey ~1,2 cm'ye kadar tam sinyal, uzaklaştıkça ~1/(1+((h−1,2)/1,2)²) düşer
     (2,4 cm'de yarı, 3,6 cm'de beşte bir). Eski sürümle aynı kalsın diye 1,2 cm altı değişmez. tcs_ref_cm ile değiştirilebilir. */
  tcsYukseklik(s, h) { const h0 = (s.tcs_ref_cm ?? 1.2) / 100; if (!(h > h0)) return 1; if (!isFinite(h)) return 0; const q = (h - h0) / h0; return 1 / (1 + q * q); },
  tcsPeriod(m, rb, s) {
    const g = (k, def) => k == null ? def : (rb.duty(k) > 0.5 ? 1 : 0);
    /* S0/S1: frekans ölçekleme (L-L kapalı → çıkış yok, L-H %2, H-L %20, H-H %100); S2/S3: filtre (L-L kırmızı, L-H mavi, H-L filtresiz, H-H yeşil) */
    let sc; if (s.s0 == null && s.s1 == null) sc = (s.olcek ?? 20) / 100; else { const S0 = g(s.s0, 1), S1 = g(s.s1, 0); sc = (!S0 && !S1) ? 0 : (!S0 && S1) ? 0.02 : (S0 && !S1) ? 0.2 : 1; }
    if (sc === 0) return null;
    const S2 = g(s.s2, 0), S3 = g(s.s3, 0); const ht = Sensors.colorHit(m, rb, s), tgt = ht.surf;
    const fi = (!S2 && !S3) ? 0 : (!S2 && S3) ? 2 : (S2 && !S3) ? 3 : 1;
    const cal = Sensors.calTCS(s, tgt.name); if (cal) return cal[fi] * (1 + (RNG() - 0.5) * 0.04); /* kalibrasyon gerçek ölçümdür: öncelikli */
    const [R, G, B] = tgt.rgb;
    const rho = (!S2 && !S3) ? R : (!S2 && S3) ? B : (S2 && !S3) ? (R + G + B) / 3 * 1.6 : G;
    /* 0,25: modülün iç sızıntısı + karanlık akım; 0,75·ρ·yükseklik kazancı: LED'den yüzeye yansıyan ışık */
    let sig = 0.25 + 0.75 * rho * Sensors.tcsYukseklik(s, ht.h);
    const amb = ortamIsik(m); /* ortam ışığı: yüzeyden ve yandan sızar, şebeke 100 Hz titreşimiyle dalgalanır; yüzeye çok yakınken modül gölgeler */
    if (amb > 0) sig += amb * (0.12 + 0.6 * rho * Math.min(1, (isFinite(ht.h) ? ht.h : 0.05) / 0.03)) * (1 + 0.25 * Math.sin(2 * Math.PI * 100 * m.time));
    return 1e6 / (2 * 60000 * sc * sig * (1 + (RNG() - 0.5) * 0.04));
  },
  sharp(m, rb, s) { const w = rb.sensorWorld(s); const r = Sensors.ray(m, rb, w.x, w.y, w.a, w.z, 1.5); const d = (r.hit ? r.d : 1.5) * 100; let V = d < 7 ? 2.9 * d / 7 : 27.728 * Math.pow(d, -1.2045); V = clamp(V, 0.3, 3.1); return clamp(Math.round(V / 5 * 1023 + (RNG() - 0.5) * 8), 0, 1023); },
  digital(m, rb, k, rt) {
    for (const s of rb.sensors) {
      if ((s.type === 'IR_ENGEL' || s.type === 'IR' || s.type === 'MZ80') && s.pin === k) { const ob = Sensors.irObstacle(m, rb, s); return (s.ters ? ob : !ob) ? 1 : 0; }
      if (s.type === 'TCRT5000' && (s.dpin === k || (s.pin === k && s.dpin == null))) return Sensors.tcrt(m, rb, s) > (s.esik ?? 500) ? 1 : 0;
      if (s.type === 'BUTON' && s.pin === k) { const d = String(s.deger || 'HIGH').toUpperCase(); return d === 'KIRMIZIDA_HIGH' ? (rb.team === 'red' ? 1 : 0) : d === 'MAVIDE_HIGH' ? (rb.team === 'blue' ? 1 : 0) : (d === 'HIGH' || d === '1') ? 1 : 0; }
      if (s.type === 'TCS3200' && s.out === k) { const per = Sensors.tcsPeriod(m, rb, s); if (per == null) return 0; return Math.floor(rt.t * 1e6 / per) % 2; }
    }
    return null;
  },
  analog(m, rb, k) {
    if (rb.cut && rb.cut.has(k)) return Math.round(300 + (RNG() - 0.5) * 400);
    for (const s of rb.sensors) {
      if (s.type === 'TCRT5000' && s.pin === k) return Sensors.tcrt(m, rb, s);
      if ((s.type === 'SHARP_IR' || s.type === 'GP2Y0A21') && s.pin === k) return Sensors.sharp(m, rb, s);
      if ((s.type === 'IR_ENGEL' || s.type === 'MZ80') && s.pin === k) return Sensors.irObstacle(m, rb, s) ? 40 : 980;
    }
    return null;
  },
  *pulseIn(m, rb, rt, k, state, timeout) {
    const us = rb.sensors.find(s => s.type === 'HC-SR04' && s.echo === k);
    if (us) {
      const u = rt.ultraState[us.trig] || {};
      if (state && u.armed && rt.t - u.at < 0.06) { u.armed = false; const d = Sensors.ultrasonic(m, rb, us, true); Sensors._pingKaydet(m, rb, us); /* yankı yoksa modül ECHO'yu ~38 ms HIGH tutar */ const dur = d == null ? 38000 : d * 2 / sesHizi(m) * 1e6; yield 0.00045; if (dur > timeout) { yield timeout / 1e6; return 0; } yield dur / 1e6; return Math.round(dur); }
      yield timeout / 1e6; return 0;
    }
    const tcs = rb.sensors.find(s => s.type === 'TCS3200' && s.out === k);
    if (tcs) { const per = Sensors.tcsPeriod(m, rb, tcs); const bekleme = per * 2;
      // pulseIn zaman aşımında olmayan bir darbe üretmez: uzun ya da geçersiz periyot 0 döndürür.
      if (!Number.isFinite(per) || per <= 0 || bekleme > timeout) { yield timeout / 1e6; return 0; }
      yield bekleme / 1e6; return Math.round(per); }
    yield timeout / 1e6; return 0;
  },
  readouts(m, rb) {
    return rb.sensors.map(s => {
      let val = '';
      try {
        if (s.type === 'HC-SR04') { const d = Sensors.ultrasonic(m, rb, s); val = d == null ? 'menzil dışı' : (d * 100).toFixed(1) + ' cm'; }
        else if (s.type === 'IR_ENGEL' || s.type === 'MZ80') val = Sensors.irObstacle(m, rb, s) ? 'ENGEL' : 'boş';
        else if (s.type === 'TCRT5000') val = String(Sensors.tcrt(m, rb, s));
        else if (s.type === 'TCS3200') val = Sensors.colorTarget(m, rb, s).name;
        else if (s.type === 'SHARP_IR') val = String(Sensors.sharp(m, rb, s));
        else if (s.type === 'BUTON') val = Sensors.digital(m, rb, s.pin, { t: 0 }) ? 'HIGH' : 'LOW';
      } catch (e) { val = '?'; }
      return { name: s.name, val };
    });
  },
};

// =====================================================================================
//                                  MAÇ (2B fizik motoru)
// =====================================================================================
// Zemin her yerde aynı kaygan değildir (toz, el izi, sunta dokusu): ±%8 yumuşak değişen sürtünme alanı
// Hava durgun kabul edilir. Sürükleme itkisi hızın ters yönündedir.
function airImpulse(rb, vx, vy, dt) {
  const speed = Math.hypot(vx, vy);
  const f = Math.min(rb.mass, 0.5 * 1.2 * rb.dragArea * speed * dt);
  return { x: -vx * f, y: -vy * f };
}
function floorMu(m, x, y) { if (!m || !m.field || m.opts.gercek && m.opts.gercek.kusur === false) return 1; const s = (m.field.seed | 0) * 0.37;
  return 1 + 0.045 * Math.sin(x * 7.1 + s) * Math.cos(y * 5.3 - s * 0.7) + 0.035 * Math.sin((x + y) * 13.7 + s * 1.9); }
// Kalibrasyon: dönüş direnci (>0 yavaşlatır) ya da dönüş kolaylığı (<0, tekerlerin izin verdiği hızı geçmez). Açısal hız değişimini döndürür.
function calibYaw(rb, w, dt) {
  const c = rb.calib.donus, a = c * rb.mass * RULES.G * rb.track / 2 * dt / rb.inertia;
  if (c > 0) return Math.abs(w) < 1e-6 ? 0 : -Math.sign(w) * Math.min(Math.abs(w), a);
  const v = (sd) => ((rb.wheelInfo[sd] || {}).rpm || 0) * 2 * Math.PI / 60 * rb.wheelR; const wk = (v('R') - v('L')) / rb.track;
  if (Math.abs(wk) < 0.05 || Math.sign(wk) * w >= Math.abs(wk)) return 0; return Math.sign(wk) * Math.min(-a, Math.abs(wk - w));
}
/* ===================== ORTAK LASTİK + MOTOR ÇÖZÜCÜSÜ (V4.12) — 2B ve 3B aynı fonksiyonu kullanır =====================
   Her tekerin kendi dönüş hızı (w, rad/s, teker mili) vardır. Temas noktasında kayma hızı vektörü
     s = (teker noktasının ileri hızı − w·r , yanal hız)
   tek bir örtük (impuls) çözümle sıfırlanmaya çalışılır; gereken kuvvet sürtünme dairesini (μs·N) aşarsa teker kayar ve
   kuvvet μk(kayma hızı)·N'ye iner (Stribeck: yavaş kaymada μs'ye yakın, hızlı kaymada μk). Böylece:
   ileri itiş ile yana tutunma aynı daireyi paylaşır, 4 tekerli robotun yerinde dönerken tekerlerin yana sürtmesi kendiliğinden çıkar,
   motor teker hızına göre tork verir (zemine göre değil): patinajda teker hızlanır, frende kilitlenir.
   Motor örtük çözülür (kararlı): w ← (J·w + dt·kd·w_hedef) / (J + dt·kd); kd = tork/devir eğimi (sürüşte), frende kd·doluluk.
   P: düzlemsel gövde vekili {vx, vy, w, m, I}. C: temaslar [{key, side, ai, rx, ry, fx, fy, N, fm}] (rx, ry: ağırlık merkezinden temas noktası, dünya ekseni). */
const LASTIK = { vStribeck: 0.03, tekrar: 8, tauOran: 0.15 /* motor elektrik zaman sabiti L/R ≈ 0,3 ms ÷ PWM periyodu (490 Hz ≈ 2 ms) */ };
function lastikCoz(rb, P, C, dt) {
  const M = rb.motor, k = M.tStall / M.w0, r = rb.wheelR, T = rb._tek || (rb._tek = {});
  const Jw = (M.jRefl || 0) + 0.5 * 0.045 * r * r + 1e-7;
  const sv = {}; const gerilim = (sd) => sv[sd] || (sv[sd] = rb.sideVoltage(sd));
  for (const c of C) {
    const t = T[c.key] || (T[c.key] = { w: ((P.vx - P.w * c.ry) * c.fx + (P.vy + P.w * c.rx) * c.fy) / r, F: 0, Fl: 0, kayma: 0 });
    const { V, mode, duty, sonum } = gerilim(c.side); let kd = 0, wt = 0;
    if (mode === 'drive') { kd = k * (rb.kusur ? rb.kusur.tork[c.side] : 1); wt = (V / M.vNom) * M.w0;
      /* hızlı sönüm (L298N EN-PWM vb.): akım sadece PWM'in açık anında akar ve kapalı anda hemen söner. Motor tam gerilimi kısa süre görür:
         tork ≈ f(d)·k·(tam gerilimdeki devir − w). Yükte yavaş, boşta hızlı; düşük PWM'de akım yükselemediği için kalkış zorlaşır. */
      const d = duty ?? 1; if (sonum === 'hizli' && d > 0 && d < 0.999) { const a = LASTIK.tauOran; const f = Math.max(0, d - a * (1 - Math.exp(-d / a)) * (1 - d)); wt /= d; kd *= f; c.hizli = true; } } else if (mode === 'brake') kd = k * Math.max(duty ?? 1, 0.05);
    c.t = t; c.Jp = Jw + kd * dt; c.mode = mode; c.V = V;
    t.w = (Jw * t.w + dt * kd * wt) / c.Jp;
    if (mode === 'drive') { const tau = kd * (wt - t.w), Im = M.iStall * Math.min(1.2, Math.abs(tau) / M.tStall); rb._Iacc = (rb._Iacc || 0) + Im * (c.hizli ? 1 : (duty ?? 1)); c.tau = tau; c.Im = Im; } else { c.tau = mode === 'brake' ? -kd * t.w : 0; c.Im = 0; }
    /* redüktör sürtünmesi + lastiğin yuvarlanma direnci: teker milini yavaşlatan Coulomb torku (sıfırı geçmez) */
    const dw = (M.tFric + rb.crr * c.N * r) * dt / c.Jp; t.w = Math.abs(t.w) <= dw ? 0 : t.w - Math.sign(t.w) * dw;
    c.jf = 0; c.jl = 0;
  }
  const muS = rb.muS, muK = rb.muK, vS = LASTIK.vStribeck;
  for (let it = 0; it < LASTIK.tekrar; it++) for (const c of C) {
    if (c.N <= 0) continue; const t = c.t;
    const pvx = P.vx - P.w * c.ry, pvy = P.vy + P.w * c.rx; const sf = pvx * c.fx + pvy * c.fy - t.w * r, sl = -pvx * c.fy + pvy * c.fx;
    const crf = c.rx * c.fy - c.ry * c.fx, crl = c.rx * c.fx + c.ry * c.fy; /* r × f ve r × l (l = (−fy, fx)) */
    const Wff = 1 / P.m + crf * crf / P.I + r * r / c.Jp, Wll = 1 / P.m + crl * crl / P.I, Wfl = crf * crl / P.I, det = Wff * Wll - Wfl * Wfl;
    const df = -(Wll * sf - Wfl * sl) / det, dl = -(-Wfl * sf + Wff * sl) / det;
    let nf = c.jf + df, nl = c.jl + dl; const mag = Math.hypot(nf, nl), lim = muS * c.fm * c.N * dt;
    if (mag > lim) { /* kayıyor: kinetik sürtünme kayma hızının tam tersi yönünde (Coulomb); bir bileşende kaymayı ters çevirecek kadar ileri gitme (hafif teker milinde titreşmesin) */
      const ks = Math.hypot(sf, sl); const mu = muK + (muS - muK) * Math.exp(-(ks / vS) * (ks / vS)); const Fm = mu * c.fm * c.N * dt;
      let tf, tl; if (ks > 1e-5) { tf = -sf / ks * Fm; tl = -sl / ks * Fm; } else { tf = nf / mag * Fm; tl = nl / mag * Fm; }
      const kes = (hedef, eski, statik) => statik >= eski ? Math.min(Math.max(hedef, Math.min(eski, statik)), Math.max(eski, statik)) : Math.max(Math.min(hedef, Math.max(eski, statik)), Math.min(eski, statik));
      nf = kes(tf, c.jf, nf); nl = kes(tl, c.jl, nl); }
    const ef = nf - c.jf, el = nl - c.jl; c.jf = nf; c.jl = nl;
    const jx = ef * c.fx - el * c.fy, jy = ef * c.fy + el * c.fx; P.vx += jx / P.m; P.vy += jy / P.m; P.w += (c.rx * jy - c.ry * jx) / P.I; t.w -= ef * r / c.Jp;
  }
  const Iy = rb._Iyan || (rb._Iyan = { L: 0, R: 0 }); Iy.L = 0; Iy.R = 0; for (const c of C) Iy[c.side] += c.Im || 0;
  for (const c of C) { const t = c.t; t.F = c.jf / dt; t.Fl = c.jl / dt; const pvx = P.vx - P.w * c.ry, pvy = P.vy + P.w * c.rx; t.kayma = Math.hypot(pvx * c.fx + pvy * c.fy - t.w * r, -pvx * c.fy + pvy * c.fx); t.N = c.N; }
  return C;
}
/* Teker yükleri: duruşta ağırlık dağılımı + ivmeden doğan yük aktarımı (ağırlık merkezi yüksekliği h).
   İleri ivmede arka tekerlere, dönüşte dış tekerlere yük biner; bir teker yükü sıfıra inerse o teker havalanmış demektir (devrilme uyarısı). */
function tekerYukleri(rb, aF, aL) {
  const g = RULES.G, m = rb.mass, h = Math.max(0.005, rb.comZ || 0.05), NA = rb.axles.length, out = {};
  const Wt = m * g * rb.loadFrac;
  /* ileri-geri: 4 tekerde iki dingil arasında; 2 teker + sarhoşta tekerler ile sarhoş arasında (ivmede arka/öne) */
  let dLong = 0; if (NA > 1) dLong = m * aF * h / Math.max(0.03, rb.axles[0] - rb.axles[1]);
  let dCast = 0; if (rb.caster) dCast = m * aF * h / Math.max(0.03, Math.abs(rb.wheelX - rb.caster.x)) * Math.sign(rb.wheelX - rb.caster.x);
  const dLat = m * aL * h / Math.max(0.03, rb.track); /* sola ivme (aL > 0) → sağ tekerlere yük */
  let havada = false;
  for (let ai = 0; ai < NA; ai++) for (const [sd, sy] of [['L', 1], ['R', -1]]) {
    let N = (Wt - dCast) * rb.axleLoad[ai] / 2 + (NA > 1 ? (ai === 0 ? -dLong / 2 : dLong / 2) : 0) - sy * dLat / NA;
    if (N < 0) { havada = true; N = 0; } out[sd + ai] = N; }
  return { N: out, havada };
}
/* Tek yönlü kapakçık: d = yumurta merkezinin kapakçık düzleminden 'dışarı' yönündeki uzaklığı.
   Yumurta tamamen içeri geçince (d < −(r + kalınlık/2)) 'içeride' işaretlenir ve o andan sonra kapakçıkla çarpışır (dışarı çıkamaz).
   Tam geçmeden çarpışmayı açmak, kapakçığın içine gömülü yumurtayı sertçe itip robotu yalpalatıyordu. */
function tekYonIceride(e, rb, p, d) {
  const k = rb.team; e._ty = e._ty || {};
  if (d < -(RULES.EGG_R + p.hx * 0.5 + 0.002)) e._ty[k] = true;
  else if (d > RULES.EGG_R + p.hx + 0.01) e._ty[k] = false;
  return !!e._ty[k];
}
class Match {
  constructor(opts) {
    this.opts = opts || {}; const S = this.opts.saha || {};
    this.field = {
      eggMass: (S.yumurta_kutle_g || 25) / 1000, muEggFloor: S.mu_yumurta_zemin ?? 0.35, muRobotEgg: S.mu_robot_yumurta ?? 0.3, muWall: S.mu_duvar ?? 0.4,
      eRobotEgg: 0.2, eWall: 0.15, seed: S.tohum ?? 2026, refereeCollect: S.hakem_toplar ?? true,
      colors: Object.assign({ zemin: '#f6f5f1', kirmizi: '#c1121c', mavi: '#25356b', duvar: '#e2e2dc' }, S.renkler || {}),
    };
    this.rules = RULESETS[this.opts.kural] || RULESETS['2026']; this.ruleKey = RULESETS[this.opts.kural] ? this.opts.kural : '2026';
    this.field.colors.yesil = this.field.colors.yesil || '#2f8f46';
    const F = RULES.FIELD, Z = RULES.ZONE;
    this.zones = [{ kind: 'red', x0: 0, y0: 0, x1: Z, y1: Z }, { kind: 'blue', x0: F - Z, y0: F - Z, x1: F, y1: F }];
    if (this.rules.yesil) this.zones.push(this.opts.yesil_kose === 'sol_ust' ? { kind: 'green', x0: 0, y0: F - Z, x1: Z, y1: F } : { kind: 'green', x0: F - Z, y0: 0, x1: F, y1: Z });
    this.startPoses = this.opts.startPoses || {};
    this.reset();
  }
  get dt() { return 0.001; }
  get engineName() { return '2B'; }
  get matchTime() { return this.rules.sure; }
  isOver() { return this.time >= this.matchTime; }
  defaultPose(team) { const F = RULES.FIELD; return team === 'red' ? { x: 0.25, y: 0.25, th: Math.PI / 4 } : { x: F - 0.25, y: F - 0.25, th: Math.PI * 5 / 4 }; }
  reset() {
    this._rng = mulberry32(((this.field.seed | 0) * 7919 + 17) | 0);
    this.time = 0; this.ended = false; this.banked = { red: [], blue: [], green: [] }; this.firstDrop = null; this.events = [];
    this.placeEggs();
    this.robots = [];
    for (const team of ['red', 'blue']) { const p = (this.opts.profiles || {})[team]; if (!p) continue; const rb = new Robot(p, team, this); rb.reset(this.startPoses[team] || this.defaultPose(team));
      const G = this.opts.gercek || {}; const fark = (G.motor_farki ?? 0) / 100; rb.gain = { L: 1, R: 1 - fark };
      // Üretim kusurları (her robota sabit, tohumlu): motorlar ve teker çapları birebir aynı olmaz → aynı PWM'de bile hafif sapar
      if (G.kusur !== false) { const rr = mulberry32(((this.field.seed | 0) * 131 + (team === 'red' ? 7 : 13)) | 0); const j = () => (rr() - 0.5) * 2; rb.gain.L *= 1 + 0.025 * j(); rb.gain.R *= 1 + 0.025 * j(); rb.kusur = { tork: { L: 1 + 0.04 * j(), R: 1 + 0.04 * j() } }; } else rb.kusur = null; const lvl = clamp((G.pil ?? 100) / 100, 0, 1); rb.battery.soc = lvl; rb.battery.V = rb.battery.bos + (rb.battery.dolu - rb.battery.bos) * lvl; rb.batFactor = rb.battery.V / rb.driver.vBat; rb._Iacc = 0; rb.cut = new Set(G.kesik && G.kesik[team] || []);
      this.robots.push(rb); }
    if (this.afterReset) this.afterReset();
  }
  placeEggs() {
    const oz = (this.opts.saha || {}).ozel; if (Array.isArray(oz)) { const F = RULES.FIELD, r = RULES.EGG_R; this.eggs = oz.filter(o => ['red', 'blue', 'green', 'penalty'].includes(o.kind)).map((o, i) => ({ id: i, kind: o.kind, x: clamp(+o.x, r, F - r), y: clamp(+o.y, r, F - r), vx: 0, vy: 0, phi: i * 1.7, still: 0, gone: false, z: RULES.EGG_H / 2 })); return; }
    const rnd = mulberry32(this.field.seed | 0), F = RULES.FIELD, Z = RULES.ZONE; const eggs = [], kinds = [];
    for (let i = 0; i < 10; i++) kinds.push('red'); for (let i = 0; i < 10; i++) kinds.push('blue'); if (this.rules.ceza) kinds.push('penalty'); for (let i = 0; i < this.rules.yesil; i++) kinds.push('green');
    for (const k of kinds) for (let tries = 0; tries < 2000; tries++) {
      const x = 0.06 + rnd() * (F - 0.12), y = 0.06 + rnd() * (F - 0.12);
      if (this.zones.some(zn => x > zn.x0 - 0.1 && x < zn.x1 + 0.1 && y > zn.y0 - 0.1 && y < zn.y1 + 0.1)) continue; if (eggs.some(e => Math.hypot(e.x - x, e.y - y) < 0.09)) continue;
      eggs.push({ id: eggs.length, kind: k, x, y, vx: 0, vy: 0, phi: rnd() * Math.PI * 2, still: 0, gone: false, z: RULES.EGG_H / 2 }); break;
    }
    this.eggs = eggs;
  }
  compileAll() { const errs = []; for (const rb of this.robots) for (const e of rb.compile()) errs.push(Object.assign({ robot: rb.name, team: rb.team }, e)); return errs; }
  robotByTeam(t) { return this.robots.find(r => r.team === t); }
  updateServos(rb, dt, cmdStore) {
    for (const sv of rb.servos) {
      const tgt = rb.servoTarget(sv.pin); const cur = cmdStore[sv.pin] ?? sv.angle;
      if (tgt == null) { if (cmdStore === rb.servoAng) rb.servoVel[sv.pin] = 0; continue; }
      /* V4.12 hobi servosu: ölü bant (~1°; hedef bu kadar az değişirse kıpırdamaz), hedefe son ~8°'de yavaşlayarak yaklaşır (iç P denetleyici) */
      const e = tgt - cur, st = sv._st || (sv._st = { hareket: false }); if (!st.hareket && Math.abs(e) < 1) { if (cmdStore === rb.servoAng) rb.servoVel[sv.pin] = 0; continue; }
      const v = Math.min(sv.speed, Math.abs(e) * sv.speed / 8 + 20), md = v * dt, d = clamp(e, -md, md); st.hareket = Math.abs(e - d) > 0.3;
      cmdStore[sv.pin] = cur + d; if (cmdStore === rb.servoAng) rb.servoVel[sv.pin] = d / dt;
    }
  }
  stepStats(rb, dt) {
    const st = rb.stats, wi = rb.wheelInfo; const driving = Math.abs(wi.L.V) > 1 || Math.abs(wi.R.V) > 1;
    if (driving) { st.driveT += dt; if (wi.L.slip || wi.R.slip) st.slipT += dt; const sp = Math.hypot(rb.state.vx, rb.state.vy), w = Math.abs(rb.state.w); if (sp < 0.01 && w < 0.1) st.stuckT += dt; }
    st.maxTilt = Math.max(st.maxTilt, rb.state.tilt || 0);
    const M = rb.motor; let I = 0.12; for (const k of ['L', 'R']) { const w = wi[k]; if (w.mode === 'drive' || w.mode === 'brake') { const tau = Math.abs(w.F || 0) * rb.wheelR; I += 0.08 + M.iStall * Math.min(1.5, tau / M.tStall); } }
    I += 0.15 * Object.values(rb.servoVel || {}).filter(v => Math.abs(v) > 1).length;
    st.amp += I * dt; st.ampT += dt; st.ampPeak = Math.max(st.ampPeak, I); st.mAh += I * dt / 3.6;
  }
  useRng() { RNG = this._rng || (this._rng = mulberry32(((this.field.seed | 0) * 7919 + 17) | 0)); }
  step(dt) {
    this.useRng();
    for (const rb of this.robots) rb.runPrograms(this.time);
    for (const rb of this.robots) { this.updateServos(rb, dt, rb.servoAng); this.drive2D(rb, dt);
      const j = airImpulse(rb, rb.state.vx, rb.state.vy, dt);
      rb.applyImp(0, 0, j.x, j.y);
    }
    const E = this.field, g = RULES.G;
    for (const rb of this.robots) { const s = rb.state; s.x += s.vx * dt; s.y += s.vy * dt; s.th += s.w * dt; }
    for (const e of this.eggs) { if (e.gone) continue; const sp = Math.hypot(e.vx, e.vy); if (sp > 0) { const dv = Math.min(sp, E.muEggFloor * g * dt); e.vx -= e.vx / sp * dv; e.vy -= e.vy / sp * dv; } e.x += e.vx * dt; e.y += e.vy * dt; }
    for (let it = 0; it < 3; it++) { for (const rb of this.robots) { rb._wp = rb.worldParts(); this.collideRobotWalls(rb); this.collideRobotEggs(rb); } this.collideRobots(); this.collideEggsWalls(); this.collideEggs(); }
    for (const rb of this.robots) rb._wp = null;
    this.time += dt; this.afterStep(dt);
  }
  // İç hazne: ağızdaki yumurtayı servo açısına göre bölmeye alır / dışarı atar; bölme kapağı açılınca bırakır
  servoNow(rb, k) { const st = rb.servoCmd || rb.servoAng; const v = st && st[k]; if (v != null) return v; const sv = rb.servos.find(s => s.pin === k); return sv ? sv.angle : null; }
  hopper(dt) {
    for (const rb of this.robots) { const Hz = rb.hazne; if (!Hz) continue; const s = rb.state, c = Math.cos(s.th), n = Math.sin(s.th);
      const inR = (k, r) => { const a = this.servoNow(rb, k); return a != null && a >= r.min && a <= r.max; };
      const toW = (lx, ly) => [s.x + c * lx - n * ly, s.y + n * lx + c * ly];
      for (const e of this.eggs) { if (e.gone) continue; const dx = e.x - s.x, dy = e.y - s.y; const lx = c * dx + n * dy, ly = -n * dx + c * dy;
        if (lx < Hz.agiz.x0 || lx > Hz.agiz.x1 || ly < Hz.agiz.y0 || ly > Hz.agiz.y1) continue;
        const k = Hz.kurallar.find(k => inR(k.servo, k.r) && (!k.ve || inR(k.ve.servo, k.ve.r))); if (!k) continue;
        if (k.hedef === 'disari') { const [wx, wy] = toW(Hz.disari.x, Hz.disari.y); const L = Math.hypot(Hz.disari.x, Hz.disari.y) || 1; this.placeEgg(e, wx, wy, (c * Hz.disari.x - n * Hz.disari.y) / L * Hz.disari.v, (n * Hz.disari.x + c * Hz.disari.y) / L * Hz.disari.v); e.toucher = rb.team; this.events.push({ t: this.time, txt: `${rb.name}: ağızdaki yumurtayı dışarı attı` }); continue; }
        const bm = Hz.bolmeler.find(b => b.ad === k.hedef); if (!bm) continue;
        if (bm.icerik.length >= bm.kap) { if (!bm._doluT || this.time - bm._doluT > 3) { bm._doluT = this.time; this.events.push({ t: this.time, txt: `${rb.name}: '${bm.ad}' bölmesi dolu (${bm.kap}), yumurta ağızda kaldı` }); } continue; }
        this.storeEgg(e, rb, bm); this.events.push({ t: this.time, txt: `${rb.name}: yumurta '${bm.ad}' bölmesine alındı (${bm.icerik.length}/${bm.kap})` });
      }
      for (const bm of Hz.bolmeler) { if (!bm.icerik.length || bm.kapak == null || !inR(bm.kapak, bm.r) || this.time - bm.sonCikis < bm.aralik / 1000) continue;
        const e = bm.icerik.shift(); bm.sonCikis = this.time; const [wx, wy] = toW(bm.cx, bm.cy); const L = Math.hypot(bm.cx, bm.cy) || 1;
        this.placeEgg(e, wx, wy, (c * bm.cx - n * bm.cy) / L * 0.15, (n * bm.cx + c * bm.cy) / L * 0.15); e.toucher = rb.team; e.stored = null; this.events.push({ t: this.time, txt: `${rb.name}: '${bm.ad}' bölmesinden yumurta bıraktı` }); }
    }
  }
  storeEgg(e, rb, bm) { e.gone = true; e.stored = { team: rb.team, bolme: bm.ad }; e.vx = e.vy = 0; bm.icerik.push(e); }
  placeEgg(e, x, y, vx, vy) { const F = RULES.FIELD, r = RULES.EGG_R; e.x = clamp(x, r, F - r); e.y = clamp(y, r, F - r); e.vx = vx; e.vy = vy; e.gone = false; e.still = 0; e.stored = null; }
  // Pil: açık devre gerilimi şarja göre düşer, çekilen akım iç dirençte gerilim kaybettirir (motorlar zorlanınca gerilim çöker)
  updateBattery(rb, dt) { const B = rb.battery; if (!B) return; const I = (rb._Iacc || 0) + 0.12 * (rb.boards ? rb.boards.length : 1); rb._Iacc = 0;
    B.I = B.I * 0.7 + I * 0.3; B.soc = Math.max(0, B.soc - B.I * dt / 3.6 / B.mAh); B.usedAh += B.I * dt / 3600;
    const voc = B.bos + (B.dolu - B.bos) * B.soc; B.V = Math.max(0, voc - B.I * B.rIc); B.Imax = Math.max(B.Imax, B.I); B.Vmin = Math.min(B.Vmin, B.V);
    rb.batFactor = B.V / rb.driver.vBat;
    if (B.V < B.nom * 0.68 && !rb._brownWarn) { rb._brownWarn = true; this.events.push({ t: this.time, txt: `${rb.name}: pil gerilimi ${B.V.toFixed(1)} V'a düştü (${B.I.toFixed(1)} A çekiliyor) — Arduino resetlenebilir, motorlar güçsüz kalır` }); } }
  afterStep(dt) {
    for (const rb of this.robots) this.updateBattery(rb, dt);
    if (this.rules.ledCeza) for (const rb of this.robots) { if (rb.ledColor() === rb.team) { rb.ledOffT = 0; rb.ledPenActive = false; } else { rb.ledOffT = (rb.ledOffT || 0) + dt; if (rb.ledOffT > 5 && !rb.ledPenActive) { rb.ledPenActive = true; rb.ledPens = (rb.ledPens || 0) + 1; this.events.push({ t: this.time, txt: `${rb.name}: köşe LED'i 5 sn'den uzun yanmadı → −10 ceza` }); } } }
    for (const rb of this.robots) { const s = rb.state; this.stepStats(rb, dt); if (rb.trail.length === 0 || this.time - rb.trail[rb.trail.length - 1][2] > 0.05) { rb.trail.push([s.x, s.y, this.time, s.th]); if (rb.trail.length > 4000) rb.trail.shift(); } }
    this.hopper(dt);
    this.referee(dt);
  }
  drive2D(rb, dt) {
    const s = rb.state, g = RULES.G; const c = Math.cos(s.th), n = Math.sin(s.th), fx = c, fy = n;
    /* ivme (bir önceki adımdan, süzülmüş) → yük aktarımı */
    const v0 = rb._vPrev || [s.vx, s.vy]; const ax = (s.vx - v0[0]) / dt, ay = (s.vy - v0[1]) / dt; rb._vPrev = null;
    const aLim = 1.5 * g; rb._aF = clamp((rb._aF || 0) * 0.8 + (ax * fx + ay * fy) * 0.2, -aLim, aLim); rb._aL = clamp((rb._aL || 0) * 0.8 + (-ax * fy + ay * fx) * 0.2, -aLim, aLim);
    const Y = tekerYukleri(rb, rb._aF, rb._aL); rb.havada = Y.havada;
    const C = []; const NA = rb.axles.length;
    for (let ai = 0; ai < NA; ai++) for (const [side, sy] of [['L', 1], ['R', -1]]) {
      const wxL = rb.axles[ai], wyL = sy * rb.track / 2, rx = c * wxL - n * wyL, ry = n * wxL + c * wyL;
      C.push({ key: side + ai, side, ai, rx, ry, fx, fy, N: Y.N[side + ai], fm: floorMu(this, s.x + rx, s.y + ry) });
    }
    const P = { vx: s.vx, vy: s.vy, w: s.w, m: rb.mass, I: rb.inertia }; lastikCoz(rb, P, C, dt); s.vx = P.vx; s.vy = P.vy; s.w = P.w;
    for (const side of ['L', 'R']) { const cs = C.filter(q => q.side === side); const wi = rb.wheelInfo[side];
      wi.V = cs[0].V; wi.F = cs.reduce((a, q) => a + q.t.F, 0); wi.slip = cs.some(q => q.t.kayma > 0.03); wi.rpm = cs.reduce((a, q) => a + q.t.w, 0) / cs.length * 60 / (2 * Math.PI); wi.mode = cs[0].mode; wi.spin = (wi.spin || 0) + wi.rpm * 2 * Math.PI / 60 * dt;
      (rb._Fw || (rb._Fw = {})); for (const q of cs) rb._Fw[q.key] = q.t.F; }
    const Nc = Math.max(0, rb.mass * g * (1 - rb.loadFrac) + (rb.caster ? rb.mass * rb._aF * Math.max(0.005, rb.comZ || 0.05) / Math.max(0.03, Math.abs(rb.wheelX - rb.caster.x)) * Math.sign(rb.wheelX - rb.caster.x) : 0));
    if (rb.caster && Nc > 0) { const rx = c * rb.caster.x - n * rb.caster.y, ry = n * rb.caster.x + c * rb.caster.y; const [qx, qy] = rb.pointVel(rx, ry); const sp = Math.hypot(qx, qy);
      if (rb.caster.tip === 'sarhos') {
        // döner (sarhoş) teker: tekerin yönü harekete geç döner; ters yöne geçerken robotu yana iter (gerçek robotlardaki "kuyruk sallama")
        const C = rb.caster; if (C.phi == null) C.phi = s.th; const hx = Math.cos(C.phi), hy = Math.sin(C.phi); const vAlong = qx * hx + qy * hy, vLat = -qx * hy + qy * hx;
        if (sp > 0.005) C.phi += clamp(vLat / Math.max(0.004, C.trail), -40, 40) * dt; // tekerin dönme ekseni ile değme noktası arası (trail) kadar geride kalır
        const lx2 = -Math.sin(C.phi), ly2 = Math.cos(C.phi); const jl = clamp(-vLat / rb.invMass(rx, ry, lx2, ly2), -0.6 * Nc * dt, 0.6 * Nc * dt); rb.applyImp(rx, ry, jl * lx2, jl * ly2);
        const ja = -Math.sign(vAlong) * Math.min(C.crr * Nc * dt, Math.abs(vAlong) / rb.invMass(rx, ry, hx, hy)); rb.applyImp(rx, ry, ja * hx, ja * hy);
      } else if (sp > 1e-6) { const ux = qx / sp, uy = qy / sp; const j = Math.min(rb.caster.crr * Nc * dt, sp / rb.invMass(rx, ry, ux, uy)); rb.applyImp(rx, ry, -j * ux, -j * uy); } }
    if (rb.calib && rb.calib.donus) s.w += calibYaw(rb, s.w, dt);
    rb._vPrev = [s.vx, s.vy];
  }
  collideRobotWalls(rb) {
    const F = RULES.FIELD, s = rb.state, E = this.field; const push = [0, 0, 0, 0]; let hit = false;
    const R0 = rb.radius || 0.3; if (s.x > R0 && s.y > R0 && s.x < F - R0 && s.y < F - R0) return;
    for (const wp of rb._wp || rb.worldParts()) {
      if (!wp.p.solid || wp.p.z0 >= RULES.WALL_H) continue;
      for (const [cx, cy] of wp.corners) for (const [h, nx, ny, depth, idx] of [[cx < 0, 1, 0, -cx, 0], [cx > F, -1, 0, cx - F, 1], [cy < 0, 0, 1, -cy, 2], [cy > F, 0, -1, cy - F, 3]]) {
        if (!h) continue; hit = true; const rx = cx - s.x, ry = cy - s.y; let [vx, vy] = rb.pointVel(rx, ry);
        if (wp.piv && wp.wS) { vx += -wp.wS * (cy - wp.piv[1]); vy += wp.wS * (cx - wp.piv[0]); }
        const vn = vx * nx + vy * ny;
        if (vn < 0) { const j = -(1 + E.eWall) * vn / rb.invMass(rx, ry, nx, ny); rb.applyImp(rx, ry, j * nx, j * ny); const tx = -ny, ty = nx; const [a, b] = rb.pointVel(rx, ry); const vt = a * tx + b * ty; const jt = clamp(-vt / rb.invMass(rx, ry, tx, ty), -E.muWall * j, E.muWall * j); rb.applyImp(rx, ry, jt * tx, jt * ty); }
        push[idx] = Math.max(push[idx], depth);
      }
    }
    s.x += push[0] - push[1]; s.y += push[2] - push[3];
    if (hit) { if (!rb._wallHitT || this.time - rb._wallHitT > 0.4) rb.stats.wallHits++; rb._wallHitT = this.time; }
  }
  collideRobotEggs(rb) {
    const s = rb.state, E = this.field, r = RULES.EGG_R, me = E.eggMass, F = RULES.FIELD; const parts = rb._wp || rb.worldParts();
    for (const e of this.eggs) {
      if (e.gone) continue; if (Math.abs(e.x - s.x) > (rb.radius || 0.3) + 0.03 || Math.abs(e.y - s.y) > (rb.radius || 0.3) + 0.03) continue;
      for (const wp of parts) {
        const p = wp.p; if (!p.solid || p.z0 >= RULES.EGG_H) continue; const dx = e.x - wp.wx, dy = e.y - wp.wy; if (dx * dx + dy * dy > (p.hx + p.hy + r) ** 2) continue;
        if (p.tekYon) { const ct = Math.cos(s.th), st = Math.sin(s.th); if (!tekYonIceride(e, rb, p, dx * (ct * p.tekYon[0] - st * p.tekYon[1]) + dy * (st * p.tekYon[0] + ct * p.tekYon[1]))) continue; } /* dış taraftaki yumurta kapakçığı itip geçer */
        const lxx = wp.c * dx + wp.s * dy, lyy = -wp.s * dx + wp.c * dy; const qx = clamp(lxx, -p.hx, p.hx), qy = clamp(lyy, -p.hy, p.hy);
        const ddx = lxx - qx, ddy = lyy - qy; const dist = Math.hypot(ddx, ddy); if (dist >= r) continue;
        let nlx, nly, pen, cqx = qx, cqy = qy;
        if (dist > 1e-9) { nlx = ddx / dist; nly = ddy / dist; pen = r - dist; } else { const px = p.hx - Math.abs(lxx), py = p.hy - Math.abs(lyy); if (px < py) { nlx = Math.sign(lxx) || 1; nly = 0; pen = px + r; cqx = nlx * p.hx; } else { nlx = 0; nly = Math.sign(lyy) || 1; pen = py + r; cqy = nly * p.hy; } }
        const nx = wp.c * nlx - wp.s * nly, ny = wp.s * nlx + wp.c * nly; const cpx = wp.wx + wp.c * cqx - wp.s * cqy, cpy = wp.wy + wp.s * cqx + wp.c * cqy;
        const rx = cpx - s.x, ry = cpy - s.y; let [vrx, vry] = rb.pointVel(rx, ry); if (wp.piv && wp.wS) { vrx += -wp.wS * (cpy - wp.piv[1]); vry += wp.wS * (cpx - wp.piv[0]); }
        const pinned = (e.x - r < 0.001 && nx < -0.3) || (e.x + r > F - 0.001 && nx > 0.3) || (e.y - r < 0.001 && ny < -0.3) || (e.y + r > F - 0.001 && ny > 0.3); const invE = pinned ? 0 : 1 / me;
        const rvx = e.vx - vrx, rvy = e.vy - vry, vn = rvx * nx + rvy * ny;
        if (vn < 0) { if (!pinned && vn < -0.001) e.toucher = rb.team; const j = -(1 + E.eRobotEgg) * vn / (invE + rb.invMass(rx, ry, nx, ny)); e.vx += j * nx * invE; e.vy += j * ny * invE; rb.applyImp(rx, ry, -j * nx, -j * ny);
          const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty; const jt = clamp(-vt / (invE + rb.invMass(rx, ry, tx, ty)), -E.muRobotEgg * j, E.muRobotEgg * j); e.vx += jt * tx * invE; e.vy += jt * ty * invE; rb.applyImp(rx, ry, -jt * tx, -jt * ty); }
        if (pinned) { s.x -= nx * pen; s.y -= ny * pen; } else { const w = me / (me + rb.mass); e.x += nx * pen * (1 - w); e.y += ny * pen * (1 - w); s.x -= nx * pen * w; s.y -= ny * pen * w; }
      }
    }
  }
  collideRobots() {
    if (this.robots.length < 2) return; const [A, B] = this.robots; if (Math.hypot(A.state.x - B.state.x, A.state.y - B.state.y) > (A.radius || 0.3) + (B.radius || 0.3)) return; const pa = A._wp || A.worldParts(), pb = B._wp || B.worldParts();
    const test = (X, Y, px, py, sign) => {
      for (const a of px) { if (!a.p.solid) continue; for (const b of py) { if (!b.p.solid || a.p.z1 <= b.p.z0 || b.p.z1 <= a.p.z0) continue;
        for (const [cx, cy] of a.corners) {
          const dx = cx - b.wx, dy = cy - b.wy, lx = b.c * dx + b.s * dy, ly = -b.s * dx + b.c * dy; if (Math.abs(lx) >= b.p.hx || Math.abs(ly) >= b.p.hy) continue;
          const ox = b.p.hx - Math.abs(lx), oy = b.p.hy - Math.abs(ly); let nlx = 0, nly = 0, pen; if (ox < oy) { nlx = Math.sign(lx) || 1; pen = ox; } else { nly = Math.sign(ly) || 1; pen = oy; }
          const nx = b.c * nlx - b.s * nly, ny = b.s * nlx + b.c * nly; // Y'den X'e doğru
          const rxX = cx - X.state.x, ryX = cy - X.state.y, rxY = cx - Y.state.x, ryY = cy - Y.state.y;
          const [vax, vay] = X.pointVel(rxX, ryX), [vbx, vby] = Y.pointVel(rxY, ryY); const vn = (vax - vbx) * nx + (vay - vby) * ny;
          if (vn < 0) { const j = -1.1 * vn / (X.invMass(rxX, ryX, nx, ny) + Y.invMass(rxY, ryY, nx, ny)); X.applyImp(rxX, ryX, j * nx, j * ny); Y.applyImp(rxY, ryY, -j * nx, -j * ny); }
          X.state.x += nx * pen / 2; X.state.y += ny * pen / 2; Y.state.x -= nx * pen / 2; Y.state.y -= ny * pen / 2;
        } } }
    };
    test(A, B, pa, pb); test(B, A, B.worldParts(), A.worldParts());
  }
  collideEggsWalls() { const F = RULES.FIELD, r = RULES.EGG_R; for (const e of this.eggs) { if (e.gone) continue; if (e.x < r) { e.x = r; if (e.vx < 0) e.vx = -e.vx * 0.3; } if (e.x > F - r) { e.x = F - r; if (e.vx > 0) e.vx = -e.vx * 0.3; } if (e.y < r) { e.y = r; if (e.vy < 0) e.vy = -e.vy * 0.3; } if (e.y > F - r) { e.y = F - r; if (e.vy > 0) e.vy = -e.vy * 0.3; } } }
  collideEggs() {
    const r2 = RULES.EGG_R * 2, L = this.eggs;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.gone) continue; for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (b.gone) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy; if (d2 >= r2 * r2 || d2 < 1e-12) continue; const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = r2 - d;
      a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2; const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (vn < 0) { const jj = -1.4 * vn / 2; a.vx -= jj * nx; a.vy -= jj * ny; b.vx += jj * nx; b.vy += jj * ny; } } }
  }
  zoneOf(x, y, rad = 0) { for (const z of this.zones) if (x + rad >= z.x0 && x - rad <= z.x1 && y + rad >= z.y0 && y - rad <= z.y1) return z.kind; return null; }
  eggUnderRobot(e) {
    for (const rb of this.robots) {
      for (const wp of rb.worldParts()) { const dx = e.x - wp.wx, dy = e.y - wp.wy, lx = wp.c * dx + wp.s * dy, ly = -wp.s * dx + wp.c * dy; if (Math.abs(lx) < wp.p.hx + 0.004 && Math.abs(ly) < wp.p.hy + 0.004) return true; }
      const s = rb.state, dx = e.x - s.x, dy = e.y - s.y, c = Math.cos(s.th), n = Math.sin(s.th), lx = c * dx + n * dy, ly = -n * dx + c * dy; const env = rb.envelope();
      if (lx > env.minX && lx < env.maxX && ly > env.minY && ly < env.maxY) return true;
    }
    return false;
  }
  referee(dt) {
    if (!this.field.refereeCollect) return;
    for (const e of this.eggs) {
      if (e.gone) continue; const z = this.zoneOf(e.x, e.y, RULES.EGG_R);
      if (z && Math.hypot(e.vx, e.vy, e.vz || 0) < 0.005 && !this.eggUnderRobot(e)) { e.still += dt; if (e.still >= 1) { e.gone = true; e.zone = z; e.by = e.toucher || null; (this.banked[z] = this.banked[z] || []).push(e); if (!this.firstDrop && e.by) this.firstDrop = { t: this.time, by: e.by, zone: z }; this.events.push({ t: this.time, txt: `${{ penalty: 'Ceza', red: 'Kırmızı', blue: 'Mavi', green: 'Yeşil' }[e.kind]} yumurta ${{ red: 'kırmızı', blue: 'mavi', green: 'yeşil' }[z]} köşede — hakem aldı` }); } }
      else e.still = 0;
    }
  }
  result() {
    const sc = this.score(), teams = this.robots.map(r => r.team); const ok = (t) => sc.detail[t].self > 0;
    if (teams.length < 2) { const t = teams[0]; return { sc, winner: t && ok(t) ? t : null, reason: t && ok(t) ? 'tek robot' : 'kendi rengi yok' }; }
    const [a, b] = teams; let w = null, reason = '';
    if (ok(a) && !ok(b)) { w = a; reason = 'rakip kendi rengini bırakamadı'; } else if (ok(b) && !ok(a)) { w = b; reason = 'rakip kendi rengini bırakamadı'; }
    else if (!ok(a) && !ok(b)) { reason = 'iki robot da kendi rengini bırakamadı'; }
    else if (sc[a] !== sc[b]) { w = sc[a] > sc[b] ? a : b; reason = 'daha çok puan'; } else { w = this.firstDrop?.by || null; if (w !== a && w !== b) w = null; reason = 'eşitlik — ilk yumurtayı bırakan'; }
    return { sc, winner: w, reason };
  }
  snapshot() {
    return { t: this.time, sc: this.score(), r: this.robots.map(rb => ({ x: rb.state.x, y: rb.state.y, z: rb.state.z, th: rb.state.th, q: rb.state.q ? Object.assign({}, rb.state.q) : null, sa: Object.assign({}, rb.servoAng), sp: [rb.wheelInfo.L.spin, rb.wheelInfo.R.spin], led: rb.ledColor() })),
      e: this.eggs.map(e => e.gone ? null : [e.x, e.y, e.z, e.phi, e.q ? [e.q.x, e.q.y, e.q.z, e.q.w] : null]), b: Object.fromEntries(Object.entries(this.banked).map(([k, v]) => [k, v.length])) };
  }
  applySnapshot(s) {
    this.robots.forEach((rb, i) => { const r = s.r[i]; if (!r) return; Object.assign(rb.state, { x: r.x, y: r.y, z: r.z, th: r.th, q: r.q }); rb.servoAng = Object.assign({}, r.sa); rb.wheelInfo.L.spin = r.sp[0]; rb.wheelInfo.R.spin = r.sp[1]; rb._ledOverride = r.led; });
    this.eggs.forEach((e, i) => { const v = s.e[i]; e._hidden = !v; if (v) { e.x = v[0]; e.y = v[1]; e.z = v[2]; e.phi = v[3]; e.q = v[4] ? { x: v[4][0], y: v[4][1], z: v[4][2], w: v[4][3] } : e.q; } });
  }
  score() {
    const sc = { red: 0, blue: 0, detail: { red: { own: 0, self: 0, wrong: 0, pen: 0, green: 0, led: 0 }, blue: { own: 0, self: 0, wrong: 0, pen: 0, green: 0, led: 0 } } };
    const add = (zone, e) => {
      if (zone === 'green') { if (e.kind === 'green' && e.by && sc.detail[e.by]) { sc[e.by] += 2; sc.detail[e.by].green++; } return; }
      const d = sc.detail[zone]; if (!d) return; if (e.kind === 'penalty') { sc[zone] -= 3; d.pen++; } else if (e.kind === zone) { sc[zone] += 1; d.own++; if (e.by === zone) d.self++; } else if (!e.by || e.by === zone) { sc[zone] -= 2; d.wrong++; } else { d.planted = (d.planted || 0) + 1; }
    };
    for (const z of Object.keys(this.banked)) for (const e of this.banked[z]) add(z, e);
    for (const e of this.eggs) { if (e.gone) continue; const z = this.zoneOf(e.x, e.y, RULES.EGG_R); if (z && Math.hypot(e.vx, e.vy, e.vz || 0) < 0.005 && !this.eggUnderRobot(e)) add(z, Object.assign({ by: e.toucher }, e)); }
    for (const rb of this.robots) if (rb.ledPens) { sc[rb.team] -= 10 * rb.ledPens; sc.detail[rb.team].led = rb.ledPens; }
    return sc;
  }
}
// Profil düzenleyicisi ve hızlı testler aynı doğrulamayı kullanır.
function hazneTaslagi(hazne) {
  const H = deepCopy(hazne || {});
  H.var = !!hazne && H.var !== false;
  H.agiz = { x0: 9, x1: 15, y0: -4, y1: 4, ...H.agiz };
  H.bolmeler = (H.bolmeler || []).map(b => ({
    kapasite: 5, acik_min: 60, acik_max: 180, aralik_ms: 250, ...b,
    cikis: { x: -12, y: 0, ...b.cikis },
  }));
  const acilar = k => ({ ...k, min: k.min ?? 0, max: k.max ?? 180 });
  H.kurallar = (H.kurallar || []).map(k => ({
    ...acilar(k), hedef: k.hedef || 'disari', ve: k.ve ? acilar(k.ve) : null,
  }));
  H.disari = { x: 0, y: -14, hiz_cms: 40, ...H.disari };
  return H;
}

function hazneDogrula(H, profile) {
  if (!H.var) return;
  const A = H.agiz;
  if (![A.x0, A.x1, A.y0, A.y1].every(Number.isFinite) || A.x0 === A.x1 || A.y0 === A.y1)
    throw new Error('Ağız için sıfırdan büyük en ve boy gir.');
  const boards = profile.kartlar || [];
  const pins = new Set((profile.devre?.servolar || []).map(s => resolvePin(s.pin, boards)));
  pins.delete(null);
  const servo = pin => pins.has(resolvePin(pin, boards));
  const aci = (min, max) => Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max <= 180 && min <= max;
  const adlar = new Set(['disari']);
  for (const b of H.bolmeler) {
    if (!b.ad?.trim() || adlar.has(b.ad)) throw new Error('Her bölmeye farklı bir ad ver.');
    adlar.add(b.ad);
    if (!Number.isInteger(b.kapasite) || b.kapasite < 1 || !Number.isFinite(b.aralik_ms) || b.aralik_ms < 0)
      throw new Error(b.ad + ' bölmesinin kapasitesini ve çıkış aralığını kontrol et.');
    if ((b.kapak != null && !servo(b.kapak)) || !aci(b.acik_min, b.acik_max))
      throw new Error(b.ad + ' bölmesinin kapak servosunu ve açılarını kontrol et.');
    if (![b.cikis.x, b.cikis.y].every(Number.isFinite)) throw new Error(b.ad + ' bölmesinin çıkış konumunu gir.');
  }
  for (const [i, k] of H.kurallar.entries()) {
    if (!adlar.has(k.hedef) || [k, k.ve].filter(Boolean).some(s => !servo(s.servo) || !aci(s.min, s.max)))
      throw new Error((i + 1) + '. kuralın servosunu, açılarını ve hedefini kontrol et.');
  }
  if (![H.disari.x, H.disari.y, H.disari.hiz_cms].every(Number.isFinite) || H.disari.hiz_cms < 0)
    throw new Error('Dışarı atma konumunu ve hızını kontrol et.');
}

function sensorOlcumPlani(profile, index) {
  const s = profile.devre?.sensorler?.[index];
  const t = String(s?.tip || '').toUpperCase();
  const renk = t === 'TCS3200';
  if (!renk && t !== 'TCRT5000') throw new Error('Bu sensörün ölçüm kalibrasyonu desteklenmiyor.');
  const boards = profile.kartlar?.length ? profile.kartlar : [{ id: 'ana', tip: 'Uno' }];
  const olcekli = renk && [s.s0, s.s1].some(v => v != null && v !== '');
  const alanlar = renk ? ['s2', 's3', 'out', ...(olcekli ? ['s0', 's1'] : [])] : ['pin'];
  const keys = alanlar.map(k => {
    const key = resolvePin(s[k], boards);
    if (key == null || !Number.isInteger(key) || key < 0) throw new Error(k.toUpperCase() + ' pinini Devre bölümünde kontrol et.');
    return key;
  });
  const bi = Math.floor(keys[0] / 100);
  const kart = boards[bi];
  const pinler = keys.map(k => k % 100);
  const B = boardOf(kart?.tip);
  if (!kart || keys.some(k => Math.floor(k / 100) !== bi)) throw new Error('Ölçüm için sensör pinleri aynı Arduino kartında olmalı.');
  if (pinler.some(n => !(renk ? B.digital : B.analog).includes(n) || (renk && n < 2)) || new Set(pinler).size !== pinler.length)
    throw new Error('Sensör pinlerini kontrol et. Seri bağlantı için D0 ve D1 boş kalmalı.');
  const yuzeyler = CAL_COLORS.filter(([k]) => renk || k !== 'bos');
  const etiket = [t, index + 1, bi + 1, ...pinler].join(':');
  const [a, b, c, d, e] = pinler;
  const hazirlik = renk
    ? ['pinMode(' + a + ', OUTPUT);', 'pinMode(' + b + ', OUTPUT);', 'pinMode(' + c + ', INPUT);',
      ...(olcekli ? ['pinMode(' + d + ', OUTPUT);', 'pinMode(' + e + ', OUTPUT);', 'digitalWrite(' + d + ', HIGH);', 'digitalWrite(' + e + ', LOW);'] : [])]
    : [];
  const okuma = renk
    ? [[0, 0], [1, 1], [0, 1], [1, 0]].flatMap(([s2, s3], i) => [
      'digitalWrite(' + a + ', ' + (s2 ? 'HIGH' : 'LOW') + ');',
      'digitalWrite(' + b + ', ' + (s3 ? 'HIGH' : 'LOW') + ');',
      'delay(20);',
      'unsigned long v' + i + ' = pulseIn(' + c + ', LOW, 30000);',
    ])
    : ['int v0 = analogRead(A' + (a - B.A0) + ');'];
  const degerler = renk ? [0, 1, 2, 3] : [0];
  const kod = [
    '// Sensör ölçümü. Seri Monitör: 9600 baud.',
    'void setup() {', '  Serial.begin(9600);', ...hazirlik.map(l => '  ' + l), '}',
    'void loop() {',
    '  if (!Serial.available()) return;',
    '  int i = Serial.read() - \'1\';',
    '  if (i < 0 || i >= ' + yuzeyler.length + ') return;',
    '  for (int ornek = 0; ornek < 5; ornek++) {',
    ...okuma.map(l => '    ' + l),
    ...(renk ? ['    if (!v0 || !v1 || !v2 || !v3) { Serial.println("Sinyal yok"); continue; }'] : []),
    '    Serial.print("MEBOLCUM ' + etiket + ' ");',
    '    Serial.print(i + 1);',
    ...degerler.flatMap(j => ['    Serial.print(\' \');', '    Serial.print(v' + j + ');']),
    '    Serial.println();',
    '    delay(50);',
    '  }',
    '}',
  ].join('\n');
  return { kart, renk, yuzeyler, etiket, kod };
}

function sensorOlcumleriniOku(metin, plan) {
  const gruplar = new Map();
  for (const satir of metin.split(/\r?\n/)) {
    const parca = satir.match(/\bMEBOLCUM\s+(\S+)\s+(\d+)\s+([\d ]+)\s*$/);
    if (!parca || parca[1] !== plan.etiket) continue;
    const yuzey = plan.yuzeyler[Number(parca[2]) - 1];
    const v = parca[3].trim().split(/\s+/).map(Number);
    const gecerli = v.length === (plan.renk ? 4 : 1) && v.every(n =>
      Number.isInteger(n) && (plan.renk ? n > 0 && n <= 30000 : n >= 0 && n <= 1023));
    if (!yuzey || !gecerli) continue;
    const [k] = yuzey;
    if (!gruplar.has(k)) gruplar.set(k, []);
    gruplar.get(k).push(v);
  }
  if (!gruplar.size) throw new Error('Bu sensör için geçerli ölçüm bulunamadı. Kodun Seri Monitör çıktısını yapıştır.');
  const medyan = arr => {
    arr.sort((a, b) => a - b);
    const i = Math.floor(arr.length / 2);
    return arr.length % 2 ? arr[i] : Math.round((arr[i - 1] + arr[i]) / 2);
  };
  return Object.fromEntries([...gruplar].map(([k, rows]) => [
    k, plan.renk ? [0, 1, 2, 3].map(i => medyan(rows.map(r => r[i]))) : medyan(rows.map(r => r[0])),
  ]));
}
// =====================================================================================
//            VİDEODAN HAREKET ÖLÇÜMÜ (yol haritası 1.1) — hesap kısmı, arayüzden bağımsız
// =====================================================================================
// Robotun üstündeki renkli etiket kare kare bulunur (renk eşleme + leke merkezi + ana eksen),
// görüntü koordinatları ölçek (2 nokta) ya da perspektif düzeltmesiyle (4 köşe, homografi) cm'ye çevrilir,
// iz düz gidiş mesafesine ve dönüş açısına dönüştürülüp simülasyonla karşılaştırılabilir metne çevrilir.

function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, mx ? d / mx : 0, mx];
}

// Etiket rengine uyan piksellerin istatistiği (kutu içinde). hedef: [h, s, v], tol: renk tonu toleransı (derece)
function renkLekesi(data, w, hgt, hedef, tol, kutu) {
  const x0 = Math.max(0, kutu ? Math.floor(kutu.x0) : 0), y0 = Math.max(0, kutu ? Math.floor(kutu.y0) : 0);
  const x1 = Math.min(w, kutu ? Math.ceil(kutu.x1) : w), y1 = Math.min(hgt, kutu ? Math.ceil(kutu.y1) : hgt);
  const sMin = Math.max(0.22, hedef[1] * 0.45), vMin = Math.max(0.18, hedef[2] * 0.35);
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, hc = 0, hs = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * w + x) * 4; const [hh, ss, vv] = rgb2hsv(data[i], data[i + 1], data[i + 2]);
    if (ss < sMin || vv < vMin) continue; let dh = Math.abs(hh - hedef[0]); if (dh > 180) dh = 360 - dh; if (dh > tol) continue;
    n++; hc += Math.cos(hh * Math.PI / 180); hs += Math.sin(hh * Math.PI / 180); sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
  }
  if (!n) return { n: 0 };
  const cx = sx / n, cy = sy / n, mxx = sxx / n - cx * cx, myy = syy / n - cy * cy, mxy = sxy / n - cx * cy;
  const aci = 0.5 * Math.atan2(2 * mxy, mxx - myy);                // ana eksen (görüntüde, radyan; 180° belirsiz)
  const iz = mxx + myy, fark = Math.sqrt(Math.max(0, (mxx - myy) ** 2 / 4 + mxy * mxy));
  const l1 = iz / 2 + fark, l2 = Math.max(1e-9, iz / 2 - fark);
  const hOrt = (Math.atan2(hs, hc) * 180 / Math.PI + 360) % 360; /* lekenin ortalama tonu: dokunulan kenar pikseli yerine bununla referans iyileştirilir */
  return { n, hOrt, x: cx, y: cy, aci, uzama: Math.sqrt(l1 / l2), boy: Math.sqrt(l1) * 4 };
}

// 4 noktadan homografi (DLT): kaynak [[x,y]x4] → hedef [[X,Y]x4]
function homografi(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) { const [x, y] = src[i], [X, Y] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); b.push(X); A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); b.push(Y); }
  const n = 8; for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]]; if (Math.abs(A[c][c]) < 1e-12) throw new Error('Köşe noktaları aynı doğru üzerinde: dört köşeye ayrı ayrı dokun.');
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } }
  const h = b.map((v, i) => v / A[i][i]); return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}
const homografiUygula = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };

// Ölçek: { tip: 'iki', a:[x,y], b:[x,y], cm } ya da { tip: 'dort', noktalar:[[x,y]x4] (sol üst, sağ üst, sağ alt, sol alt), en_cm, boy_cm }
// Dönen fonksiyon görüntü pikselini dünya cm'sine çevirir (y yukarı = görüntüde yukarı; tepeden çekimde sola dönüş pozitif açı)
function olcekKur(o) {
  if (o.tip === 'dort') { const W = +o.en_cm || 50, Hh = +o.boy_cm || W;
    const H = homografi(o.noktalar, [[0, Hh], [W, Hh], [W, 0], [0, 0]]); return (x, y) => homografiUygula(H, x, y); }
  const d = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]); if (d < 3) throw new Error('Ölçek için iki noktayı birbirinden uzağa koy.');
  const k = (+o.cm || 50) / d; return (x, y) => [x * k, -y * k];
}

// Ham iz → ölçüm: [{t, x, y, a}] (cm, a = etiket ekseni derece; null olabilir)
function iziAnalizEt(ham, opt = {}) {
  /* kısa boşlukları (≤ 6 kare; etiketin bulunamadığı ya da tarayıcının kareyi veremediği anlar) zamana göre doğrusal doldur: yoksa kare sırasıyla yapılan yumuşatma hızı bozuyor */
  const dolu = ham.map(q => q && Number.isFinite(q.x) && Number.isFinite(q.y) ? Object.assign({}, q) : null);
  const zaman = ham.map((q, i) => q && Number.isFinite(q.t) ? q.t : null); const dtOrt = (() => { const t = zaman.filter(v => v != null); return t.length > 1 ? (t.at(-1) - t[0]) / Math.max(1, zaman.lastIndexOf(t.at(-1)) - zaman.indexOf(t[0])) : 1 / 30; })();
  for (let i = 0; i < dolu.length; i++) if (!dolu[i]) { let a = i - 1, b = i + 1; while (b < dolu.length && !dolu[b]) b++; if (a < 0 || b >= dolu.length || b - a - 1 > 6 || !dolu[a]) { i = b; continue; }
    for (let j = a + 1; j < b; j++) { const f = (j - a) / (b - a), A0 = dolu[a], B0 = dolu[b]; let aci = null; if (A0.a != null && B0.a != null) { let d = B0.a - A0.a; while (d > 90) d -= 180; while (d < -90) d += 180; aci = A0.a + d * f; }
      dolu[j] = { t: A0.t + (zaman[j] != null ? zaman[j] - A0.t : (j - a) * dtOrt), x: A0.x + (B0.x - A0.x) * f, y: A0.y + (B0.y - A0.y) * f, a: aci, doldu: true }; } i = b; }
  const S = dolu.filter(Boolean); if (S.length < 5) throw new Error('Etiket yeterince karede bulunamadı (en az 5 kare gerekir). Renk toleransını artır ya da etikete yeniden dokun.');
  // açı sürekliliği: ana eksen 180° belirsiz → bir önceki açıya en yakın seçilir
  let onceki = null; for (const q of S) { if (q.a == null) continue; if (onceki == null) { onceki = q.a; q.au = q.a; continue; } let a = q.a; while (a - onceki > 90) a -= 180; while (a - onceki < -90) a += 180; q.au = a; onceki = a; }
  // yumuşatma (5 kare kayan ortalama)
  const yum = (arr, k) => arr.map((_, i) => { const a = Math.max(0, i - 2), b = Math.min(arr.length, i + 3); let s = 0, n = 0; for (let j = a; j < b; j++) if (arr[j][k] != null) { s += arr[j][k]; n++; } return n ? s / n : null; });
  const X = yum(S, 'x'), Y = yum(S, 'y'), A = yum(S, 'au');
  // hareketin başladığı an: ilk 0,6 cm'lik yer değiştirme (öncesi duruş)
  let i0 = 0; for (let i = 1; i < S.length; i++) { if (Math.hypot(S[i].x - S[0].x, S[i].y - S[0].y) > 0.6 || (S[i].au != null && S[0].au != null && Math.abs(S[i].au - S[0].au) > 2)) { i0 = Math.max(0, i - 1); break; } }
  /* başlangıç değerleri hareket öncesi duruş karelerinin ham ortalamasından (yumuşatılmış değer hareketin ilk karelerini de içerdiği için kayıyordu) */
  const ort = (k) => { let t = 0, n = 0; for (let i = 0; i <= i0; i++) if (S[i][k] != null) { t += S[i][k]; n++; } return n ? t / n : null; };
  const t0 = S[i0].t, x0 = ort('x'), y0 = ort('y'), a0 = ort('au');
  const son = S.length - 1; const yon = Math.atan2(Y[son] - y0, X[son] - x0); const ux = Math.cos(yon), uy = Math.sin(yon);
  const nokta = []; for (let i = i0; i < S.length; i++) nokta.push({ t: S[i].t - t0, mesafe: (X[i] - x0) * ux + (Y[i] - y0) * uy, yanal: -(X[i] - x0) * uy + (Y[i] - y0) * ux, aci: A[i] != null && a0 != null ? A[i] - a0 : null, x: X[i], y: Y[i] });
  const hiz = nokta.map((q, i) => { const a = nokta[Math.max(0, i - 2)], b = nokta[Math.min(nokta.length - 1, i + 2)]; return b.t > a.t ? (b.mesafe - a.mesafe) / (b.t - a.t) : 0; });
  const aw = nokta.map((q, i) => { const a = nokta[Math.max(0, i - 2)], b = nokta[Math.min(nokta.length - 1, i + 2)]; return b.t > a.t && a.aci != null && b.aci != null ? (b.aci - a.aci) / (b.t - a.t) : 0; });
  nokta.forEach((q, i) => { q.hiz = hiz[i]; q.donusHizi = aw[i]; });
  const enHiz = Math.max(...hiz.map(Math.abs)), t90 = (nokta.find(q => Math.abs(q.hiz) >= 0.9 * enHiz) || {}).t ?? null;
  const toplamAci = nokta.at(-1).aci, enDonus = Math.max(...aw.map(Math.abs));
  const kayip = ham.length - dolu.filter(q => q && !q.doldu).length;
  const tip = opt.tip || (Math.abs(nokta.at(-1).mesafe) < 4 && toplamAci != null && Math.abs(toplamAci) > 20 ? 'don' : 'duz');
  return { nokta, tip, sure: nokta.at(-1).t, mesafe: nokta.at(-1).mesafe, yanalKayma: nokta.at(-1).yanal, toplamAci, enHiz, t90, enDonus, kayip, kareSayisi: ham.length, aciVar: a0 != null };
}

// Karşılaştırma kartının beklediği "süre;değer" metni (0;0 ile başlar, 0,1 sn aralık, en çok 15 sn, 3–300 satır)
function izMetni(analiz, tip) {
  const N = analiz.nokta; const deger = (q) => tip === 'don' ? q.aci : q.mesafe; if (tip === 'don' && !analiz.aciVar) throw new Error('Dönüş ölçmek için etiketin uzun (şerit) olması gerekir: kare etiketin yönü belli olmaz.');
  const ara = (t) => { let i = N.findIndex(q => q.t >= t); if (i < 0) return deger(N.at(-1)); if (i === 0) return deger(N[0]); const a = N[i - 1], b = N[i]; const da = deger(a), db = deger(b); return da + (db - da) * (t - a.t) / (b.t - a.t); };
  const T = Math.min(15, analiz.sure); const adim = Math.max(0.1, Math.ceil(T / 290 * 10) / 10); const satir = ['0;0'];
  for (let t = adim; t <= T + 1e-9; t += adim) satir.push(`${t.toFixed(2).replace('.', ',')};${Math.abs(ara(t)).toFixed(1).replace('.', ',')}`);
  if (satir.length < 3) throw new Error('Ölçülen hareket çok kısa (en az 0,2 saniye gerekir).');
  return satir.join('\n');
}

// =====================================================================================
//                                  KONTROL RAPORU
// =====================================================================================
// Seviye: ok | info | warn | err
function obbOverlap(a, b, tol = 0.001) { // 2B dikdörtgen kesişimi (SAT), a/b: {x,y,hx,hy,a}
  const axes = [a.a, a.a + Math.PI / 2, b.a, b.a + Math.PI / 2];
  const corners = (o) => { const c = Math.cos(o.a), s = Math.sin(o.a); return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [o.x + c * u * o.hx - s * v * o.hy, o.y + s * u * o.hx + c * v * o.hy]); };
  const ca = corners(a), cb = corners(b);
  for (const t of axes) { const ux = Math.cos(t), uy = Math.sin(t); const pa = ca.map(([x, y]) => x * ux + y * uy), pb = cb.map(([x, y]) => x * ux + y * uy);
    if (Math.max(...pa) - tol <= Math.min(...pb) || Math.max(...pb) - tol <= Math.min(...pa)) return false; }
  return true;
}
function staticChecks(profile) {
  const out = []; const add = (cat, level, txt) => out.push({ cat, level, txt });
  let rb; try { rb = new Robot(profile, 'red', { robots: [], eggs: [], zoneOf: () => null }); rb.reset({ x: 1, y: 1, th: 0 }); } catch (e) { add('Genel', 'err', 'Profil okunamadı: ' + e.message); return { items: out }; }
  const cmS = (v) => (v * 100).toFixed(1) + ' cm';
  // --- Kod sağlığı: test modunda kalmış kod, hiç çağrılmayan fonksiyonlar ---
  for (const b of (profile.kartlar || [])) { const raw = String(b.kod || '');
    const govde = (ad) => { const m = raw.match(new RegExp(`void\\s+${ad}\\s*\\(\\s*\\)\\s*\\{`)); if (!m) return ''; let d = 0, i = m.index + m[0].length - 1; for (; i < raw.length; i++) { if (raw[i] === '{') d++; else if (raw[i] === '}' && --d === 0) break; } return raw.slice(m.index + m[0].length, i); };
    for (const ad of ['setup', 'loop']) { const g = govde(ad); if (!g) continue;
      const yorumlu = []; for (const c of g.matchAll(/\/\*[\s\S]*?\*\//g)) yorumlu.push(...c[0].split('\n')); for (const c of g.matchAll(/^\s*\/\/(.*)$/gm)) yorumlu.push(c[1]);
      const kodSatiri = yorumlu.filter(x => /[;{}]\s*$|\w+\s*\([^)]*\)\s*;/.test(x)).length;
      const canli = g.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').split('\n').filter(x => /\S/.test(x) && /[;{}]/.test(x)).length;
      if (kodSatiri >= 6 && kodSatiri > canli) add('Kod', 'warn', `[${b.id}] ${ad}() içinde ${kodSatiri} satır kod yorum satırına alınmış, çalışan ise sadece ${canli} satır. Kod test modunda mı kaldı? Yarışmadan önce oyun kodunu açtığından emin ol.`); }
    const src0 = raw.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\])*"/g, '""');
    const tanim = [...src0.matchAll(/(?<![\w.])(?:void|int|long|float|double|bool|boolean|byte|char|String|unsigned\s+long|unsigned\s+int|uint8_t|uint16_t|uint32_t)\s+(\w+)\s*\([^()]*\)\s*\{/g)].map(m => m[1]).filter(n => !['setup', 'loop', 'if', 'while', 'for', 'switch'].includes(n));
    const kullanilmayan = [...new Set(tanim)].filter(n => (src0.match(new RegExp(`(?<![\\w.])${n}\\b`, 'g')) || []).length <= tanim.filter(x => x === n).length);
    if (kullanilmayan.length) add('Kod', 'info', `[${b.id}] Tanımlı ama hiç çağrılmayan fonksiyon: ${kullanilmayan.slice(0, 8).join(', ')}${kullanilmayan.length > 8 ? ` ve ${kullanilmayan.length - 8} tane daha` : ''}.` + (kullanilmayan.length >= 3 ? ' Oyun mantığı yorum satırında kalmış olabilir.' : '')); }
  // --- Kod: Arduino'ya özgü sinsi hatalar ---
  for (const b of (profile.kartlar || [])) { const src = String(b.kod || '').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const ints = new Set(); for (const m of src.matchAll(/(?<![\w.])(?:(?:unsigned|signed|const|static|volatile)\s+)*(int|short|byte|word|int16_t|uint8_t|uint16_t|unsigned)\s+([\w\s,=\[\]]+?);/g)) { if (/unsigned\s+long/.test(m[0])) continue; for (const d of m[2].split(',')) { const n = (d.trim().match(/^(\w+)/) || [])[1]; if (n) ints.add(n); } }
    for (const m of src.matchAll(/(?<![\w.])(\w+)\s*=\s*(millis|micros)\s*\(\s*\)/g)) if (ints.has(m[1])) { add('Kod', 'warn', `[${b.id}] '${m[1]}' int/byte türünde ama ${m[2]}() değerini tutuyor: Arduino'da int en fazla 32767'dir, ${m[2] === 'millis' ? '32,7 saniye' : '33 milisaniye'} sonra taşar ve süre hesapları bozulur. 'unsigned long' kullan.`); break; }
    for (const m of src.matchAll(/(?<![\w.])(?:int|byte)\s+(\w+)\s*=\s*pulseIn\s*\(/g)) { add('Kod', 'info', `[${b.id}] '${m[1]}' = pulseIn(...): pulseIn uzun (unsigned long) döndürür; 32767 µs'yi aşan ölçümlerde int taşar. Mesafe sensöründe 'long' kullanmak daha güvenli.`); break; }
    if (/(?<![\w.])delay\s*\(\s*([3-9]\d{3}|\d{5,})\s*\)/.test(src.replace(/void\s+setup\s*\([^)]*\)\s*\{[\s\S]*?\n\}/, ''))) add('Kod', 'info', `[${b.id}] loop içinde 3 saniyeden uzun delay() var: bu sürede robot hiçbir sensöre bakmaz (yarışma 2 dakika).`);
  }
  // --- Kurallar ---
  const env = rb.envelope(true); const L = env.maxX - env.minX, W = env.maxY - env.minY, H = rb.height();
  add('Kurallar', L <= 0.3001 ? 'ok' : 'err', `Uzunluk ${cmS(L)} (en fazla 30 cm)`);
  add('Kurallar', W <= 0.3001 ? 'ok' : 'err', `Genişlik ${cmS(W)} (en fazla 30 cm)`);
  add('Kurallar', H <= 0.3001 ? 'ok' : 'err', `Yükseklik ${cmS(H)} (en fazla 30 cm)`);
  add('Kurallar', rb.mass <= 5 ? 'ok' : 'err', `Kütle ${rb.mass.toFixed(2)} kg (en fazla 5 kg)`);
  add('Kurallar', rb.led ? 'ok' : 'err', rb.led ? 'Köşe rengi LED\'i tanımlı' : 'Köşe renginde yanan üst LED tanımlı değil (zorunlu)');
  add('Kurallar', rb.stop ? 'ok' : 'warn', rb.stop ? 'Acil stop butonu var' : 'Acil stop butonu tanımlı değil (zorunlu, Mekanik → acil stop)');
  // --- Mekanik ---
  const M = rb.motor, D = rb.driver, g = RULES.G; const Vs = Math.max(0, D.vBat - D.drop);
  const Nw = rb.mass * g * rb.loadFrac / (2 * rb.axles.length); const Fmotor = M.tStall * (Vs / M.vNom) / rb.wheelR; const Ftr = rb.muS * Nw;
  const vmax = Math.max(0, (Vs / M.vNom) * M.w0 - M.w0 * M.tFric / M.tStall) * rb.wheelR; // sürtünme dahil boşta hız
  add('Mekanik', 'info', `Teorik en yüksek hız ≈ ${(vmax * 100).toFixed(0)} cm/s (pil ${D.vBat} V − sürücü kaybı ${D.drop} V = motora ${Vs.toFixed(1)} V)`);
  if (rb.hazne) { const H = rb.hazne, sv = new Set(rb.servos.map(s => s.pin)); const keys = [...H.kurallar.map(k => k.servo), ...H.kurallar.filter(k => k.ve).map(k => k.ve.servo), ...H.bolmeler.map(b => b.kapak)].filter(k => k != null);
    const miss = [...new Set(keys.filter(k => !sv.has(k)))]; if (miss.length) add('Mekanik', 'err', `İç hazne ${miss.map(k => keyLabel(k, rb.boards)).join(', ')} pinindeki servoyu kullanıyor ama Devre → Servolar'da o pinde servo yok.`);
    else add('Mekanik', 'ok', `İç hazne: ${H.bolmeler.map(b => `${b.ad} (${b.kap} yumurta)`).join(', ') || 'bölme yok'}; ${H.kurallar.length} ayırma kuralı.`);
    if (!H.bolmeler.some(b => b.kapak != null)) add('Mekanik', 'warn', 'İç haznede kapaklı bölme yok: alınan yumurtalar hiç bırakılamaz.');
    for (const b of H.bolmeler) if (!H.kurallar.some(k => k.hedef === b.ad)) add('Mekanik', 'warn', `'${b.ad}' bölmesine yumurta gönderen kural yok.`); }
  { const K = (profile.mekanik || {}).kalibrasyon || {}; if (!K['2B'] && !K['3B'] && !K.hiz_carpani) add('Mekanik', 'info', 'Gerçek robotla eşleştirilmemiş: Robotlar → Mekanik → "Gerçek robotla eşleştir" ile 1 dakikalık ölçüm yaparsan simülasyon gerçeğe çok daha yakın olur.'); else add('Mekanik', 'ok', 'Gerçek robot ölçümüyle eşleştirilmiş (kalibre).'); }
  if (Vs > M.vNom * 1.5) add('Mekanik', 'warn', `Motorlara ${Vs.toFixed(1)} V gidiyor, motor ${M.vNom} V'luk: çok aşırı gerilim, motor ısınır/ömrü kısalır.`);
  else if (Vs < M.vNom * 0.6) add('Mekanik', 'warn', `Motorlara sadece ${Vs.toFixed(1)} V gidiyor (motor ${M.vNom} V): robot yavaş ve güçsüz olur.`);
  const iSt = M.iStall * (Vs / M.vNom);
  if (iSt > D.maxA) add('Mekanik', 'warn', `Motor kilitlenince (duvara dayanınca) her motor ≈ ${iSt.toFixed(1)} A çeker; ${D.type} kanal başına ≈ ${D.maxA} A taşır. Sürücü ısınıp kapanabilir — uzun süre sıkışmaktan kaçın ya da daha güçlü sürücü kullan.`);
  else add('Mekanik', 'ok', `Motor kilitlenme akımı (≈ ${iSt.toFixed(1)} A) ${D.type} sınırının (${D.maxA} A) altında.`);
  if (Fmotor > Ftr) add('Mekanik', 'info', `Tam güçte kalkışta tekerler patinaj yapabilir (motor itişi ${Fmotor.toFixed(1)} N > tutunma ${Ftr.toFixed(1)} N). Lastik: ${rb.tire.ad || 'özel'}.`);
  const pwmMin = Math.ceil(((rb.crr * Nw * rb.wheelR + M.tFric) / (M.tStall * Vs / M.vNom)) * 255);
  add('Mekanik', pwmMin > 120 ? 'warn' : 'info', `Robot yaklaşık PWM ${Math.min(255, pwmMin)} altındaki değerlerde yerinden kıpırdamaz (sürtünme + motor iç direnci).`);
  const accel = Math.min(Fmotor, Ftr) * 2 * rb.axles.length / rb.mass; add('Mekanik', 'info', `En fazla ivme ≈ ${accel.toFixed(1)} m/s² → 0'dan tam hıza ≈ ${(vmax / Math.max(accel, 1e-3)).toFixed(2)} sn`);
  if (rb.wheelCount === 4) { const r = rb.wheelBase / rb.track; add('Mekanik', r > 1 ? 'warn' : 'info', `4 teker: ön-arka teker arası / iki yan teker arası = ${r.toFixed(2)}. ` + (r > 1 ? 'Bu oran 1\'den büyük: robot yerinde zor döner, tekerler çok kayar.' : r > 0.8 ? 'Dönerken tekerler belirgin kayar; dönüş süreleri iki tekerliye göre uzun olur.' : 'Dönüş için uygun oran.')); }
  else if (!rb.caster) add('Mekanik', 'err', 'Sarhoş teker yok: iki tekerli robot öne/arkaya devrilir.');
  else {
    const lo = Math.min(rb.caster.x, rb.wheelX), hi = Math.max(rb.caster.x, rb.wheelX);
    if (rb.comX <= lo || rb.comX >= hi) add('Mekanik', 'err', `Ağırlık merkezi (x=${cmS(rb.comX)}) teker ile sarhoş teker arasında değil: robot devrilir.`);
    else { const d = Math.min(rb.comX - lo, hi - rb.comX); const ratio = (Math.min(Fmotor, Ftr) * 2 / rb.mass) * rb.comZ / (g * d);
      if (ratio > 2) add('Mekanik', 'warn', `Sert kalkış/frende robot öne-arkaya kalkabilir: ağırlık merkezi ${cmS(rb.comZ)} yüksekte ve teker eksenine sadece ${cmS(d)} uzakta. Ağırlığı sarhoş tekere doğru kaydırmayı düşün.`);
      else if (ratio > 1) add('Mekanik', 'info', `Ani kalkış/frende robot hafifçe yalpalayabilir (ağırlık merkezi teker eksenine ${cmS(d)} yakın).`);
      else add('Mekanik', 'ok', 'Ağırlık merkezi tekerler ile sarhoş teker arasında, devrilme riski düşük.'); }
    if (rb.loadFrac < 0.5) add('Mekanik', 'warn', `Ağırlığın sadece ${yuzdeEk(rb.loadFrac * 100)} tekerlerde: tutunma zayıf, patinaj yapar.`);
  }
  const solid = rb.parts.filter(p => p.solid);
  for (const p of rb.parts) if (!p.auto && p.z0 < -0.0005) add('Mekanik', 'err', `'${p.name}' yerin altına iniyor (z0 = ${cmS(p.z0)}): zemine sürter.`);
  const fixedParts = rb.parts.filter(p => (p.servoPin == null || !p.pivot) && !p.gorsel);
  const box = (p) => ({ x: p.x, y: p.y, hx: p.hx, hy: p.hy, a: p.ang });
  let overlaps = 0;
  for (let i = 0; i < fixedParts.length; i++) for (let j = i + 1; j < fixedParts.length; j++) {
    const a = fixedParts[i], b = fixedParts[j]; if (a.auto && b.auto) continue; if (Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) <= 0.001) continue;
    if (obbOverlap(box(a), box(b))) { overlaps++; if (overlaps <= 8) add('Mekanik', a.auto || b.auto ? 'err' : 'warn', a.auto || b.auto ? `'${a.auto ? b.name : a.name}' ${a.auto ? a.name : b.name}e sürtüyor / içine giriyor.` : `'${a.name}' ile '${b.name}' iç içe geçiyor (aynı yeri kaplıyor).`); }
  }
  for (const c of rb.circuit) for (const p of fixedParts) { if (Math.min(c.z + c.h, p.z1) - Math.max(c.z, p.z0) <= 0.001) continue; if (obbOverlap({ x: c.x, y: c.y, hx: c.hx, hy: c.hy, a: 0 }, box(p))) { overlaps++; if (overlaps <= 12) add('Mekanik', 'warn', `Kart '${c.name}' ile '${p.name}' çakışıyor.`); } }
  if (!overlaps) add('Mekanik', 'ok', 'Parçalar ve kartlar birbirinin içine girmiyor.');
  for (const p of rb.parts.filter(p => p.servoPin != null && p.pivot)) {
    const bad = new Set();
    for (let a = 0; a <= 180; a += 15) { const ang = ((p.angOff + p.dir * a) * Math.PI) / 180; const b = { x: p.pivot[0] + Math.cos(ang) * p.len / 2, y: p.pivot[1] + Math.sin(ang) * p.len / 2, hx: p.len / 2, hy: p.hy, a: ang };
      for (const q of fixedParts) { if (Math.min(q.z1, p.z1) - Math.max(q.z0, p.z0) <= 0.001) continue; const qb = box(q); const near = Math.hypot(qb.x - p.pivot[0], qb.y - p.pivot[1]) < 0.012; if (!near && obbOverlap(b, qb, 0.003)) bad.add(`${q.name} (${a}°)`); } }
    add('Mekanik', bad.size ? 'warn' : 'ok', bad.size ? `'${p.name}' dönerken şunlara çarpıyor: ${[...bad].slice(0, 6).join(', ')}` : `'${p.name}' 0–180° arası serbestçe dönebiliyor.`);
  }
  for (const s of rb.sensors) {
    if (s.type === 'HC-SR04') { if (s.z > RULES.WALL_H + 0.01) add('Mekanik', 'warn', `'${s.name}' ${cmS(s.z)} yükseklikte: 8 cm'lik saha duvarını göremez.`); else if (s.z > RULES.EGG_H + 0.012) add('Mekanik', 'info', `'${s.name}' ${cmS(s.z)} yükseklikte: duvarı görür, yumurtaları (2 cm) görmez.`); }
    if ((s.type === 'IR_ENGEL' || s.type === 'MZ80') && s.z > RULES.EGG_H + 0.012) add('Mekanik', 'info', `'${s.name}' ${cmS(s.z)} yükseklikte: yumurtaları göremez.`);
    if (['HC-SR04', 'IR_ENGEL', 'MZ80', 'SHARP_IR'].includes(s.type)) {
      const fake = { robots: [rb], eggs: [], zoneOf: () => null }; const w = rb.sensorWorld(s); const r = Sensors.ray(fake, rb, w.x, w.y, w.a, w.z, 0.3, { self: true, wallTol: -1, eggTol: -1 });
      const lim = ['IR_ENGEL', 'MZ80'].includes(s.type) && s.range ? s.range : 0.3; if (r.hit && r.hit.self && r.d <= lim) add('Mekanik', 'warn', `'${s.name}' sensörünün önünü kendi parçası '${r.hit.self.name}' ${cmS(r.d)} mesafede kapatıyor.`);
    }
  }
  for (const s of rb.sensors.filter(x => x.type === 'TCS3200')) {
    const keys = ['kirmizi', 'mavi', 'yesil', 'beyaz', 'bos'], names = { kirmizi: 'kırmızı', mavi: 'mavi', yesil: 'yeşil', beyaz: 'beyaz', bos: 'boş' }; const surfOf = { kirmizi: SURF.red, mavi: SURF.blue, yesil: SURF.green, beyaz: SURF.white, bos: SURF.none };
    const vec = {}; for (const k of keys) { const cal = Sensors.calTCS(s, names[k] === 'yeşil' ? 'yeşil' : names[k]); vec[k] = cal || Sensors.tcsModel(s, surfOf[k]); }
    const usedCal = ['kirmizi', 'mavi', 'yesil'].some(k => Sensors.calTCS(s, { kirmizi: 'kırmızı', mavi: 'mavi', yesil: 'yeşil' }[k])); const close = [];
    if (s.formul) { try { const fn = new Function('r', 'g', 'b', 'c', 'return (' + s.formul + ');'); add('Devre', 'info', `'${s.name}' formülü (${s.formul}) → ` + ['kirmizi', 'mavi', 'yesil', 'beyaz', 'bos'].map(k => `${names[k]} ${(+fn(...vec[k])).toFixed(1)}`).join(', ') + (usedCal ? '' : ' (model değerleriyle; gerçek ölçümlerini girersen daha doğru olur)')); } catch (e) { add('Devre', 'warn', `'${s.name}' formülü hatalı: ${e.message}`); } }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < keys.length; j++) { const a = vec[keys[i]], b = vec[keys[j]]; const d = Math.max(...[0, 1, 2].map(k => Math.abs(a[k] - b[k]) / Math.max(a[k], b[k]))); if (d < 0.12) close.push(`${names[keys[i]]}–${names[keys[j]]}`); }
    add('Devre', close.length ? 'warn' : 'ok', close.length ? `'${s.name}' ${usedCal ? 'senin ölçümlerinde' : 'modelde'} şu renkleri zor ayırt eder: ${close.join(', ')} (fark %12'den az).` : `'${s.name}' kırmızı, mavi ve yeşil yumurtayı ${usedCal ? 'senin ölçümlerine göre' : 'modele göre'} net ayırt edebiliyor.`);
  }
  // --- Devre ---
  const hw = rb.hardwarePins(); const byKey = new Map();
  for (const h of hw) { if (h.kind === 'link') continue; const l = byKey.get(h.key) || []; l.push(h); byKey.set(h.key, l); }
  for (const [k, l] of byKey) if (l.length > 1) { const uniq = new Set(l.map(x => x.role)); if (uniq.size > 1) add('Devre', 'err', `${keyLabel(k, rb.boards)} pinine birden fazla şey bağlı: ${[...uniq].join(', ')}`); }
  for (const h of hw) { const bi = Math.floor(h.key / 100), n = h.key % 100, B = boardOf((rb.boards[bi] || {}).tip); if (!B.digital.includes(n) && !B.analog.includes(n)) add('Devre', 'err', `${h.role}: ${B.ad} kartında ${n} numaralı pin yok.`); else if (!B.digital.includes(n) && h.kind !== 'in') add('Devre', 'err', `${h.role}: ${keyLabel(h.key, rb.boards)} sadece analog giriş, çıkış olarak kullanılamaz.`); else if (B.pwm.length && (h.role.endsWith(' EN') || h.role.endsWith(' PWM') || h.role.endsWith(' RPWM') || h.role.endsWith(' LPWM') || h.role.endsWith(' IA') || h.role.endsWith(' IB')) && !B.pwm.includes(n) && !(h.role.endsWith(' EN') && D.type === 'BTS7960')) add('Devre', 'warn', `${h.role} ${keyLabel(h.key, rb.boards)} pinine bağlı ama bu pin PWM desteklemiyor: hız ayarı yapılamaz.`); }
  const need = DRIVERS[D.type].pins; for (const [s, lab] of [['L', 'Sol'], ['R', 'Sağ']]) for (const pk of need) if (D[s][pk] == null && !(pk === 'en' && D.type !== 'BTS7960')) add('Devre', 'err', `${lab} motor ${pk.toUpperCase()} pini tanımlı değil (${D.type}).`);
  if (rb.servos.length >= 3 && rb.boards.length === 1) add('Devre', 'info', `${rb.servos.length} servo var: servoları Arduino'nun 5V'undan beslemek yetmez, ayrı 5V regülatör kullanın.`);
  if (rb.boards.length > 1 && rb.links.size === 0) add('Devre', 'warn', 'Birden fazla kart var ama kartlar arası tel tanımlı değil (Kod → kart bağlantıları).');
  // Fritzing netlist karşılaştırması
  const nl = (profile.devre || {}).netlist;
  if (nl && nl.baglantilar) {
    const conn = nl.baglantilar; let nOk = 0;
    for (const h of hw) { if (h.kind === 'link') continue; const lab = pinLabel(h.key % 100, (rb.boards[Math.floor(h.key / 100)] || {}).tip); const c = conn.find(x => x.pin === lab);
      if (!c || !c.parcalar.length) add('Devre', 'err', `Fritzing şemasında ${lab} pinine hiçbir şey bağlı değil, ama profilde '${h.role}' bu pinde.`); else nOk++; }
    const used = new Set(hw.map(h => pinLabel(h.key % 100, (rb.boards[Math.floor(h.key / 100)] || {}).tip)));
    for (const c of conn) if (!used.has(c.pin) && c.parcalar.length) add('Devre', 'warn', `Fritzing şemasında ${c.pin} → ${c.parcalar.join(', ')} bağlı ama profilde bu pin tanımlı değil.`);
    if (nOk) add('Devre', 'ok', `${nOk} pin Fritzing şemasıyla eşleşiyor.`);
  }
  if (!out.some(x => x.cat === 'Devre' && x.level !== 'ok' && x.level !== 'info')) add('Devre', 'ok', 'Pin çakışması yok, tüm pinler kartta mevcut.');
  return { items: out, robot: rb };
}

// Kısa deneme: robotu tek başına çalıştırıp davranışını özetler (asenkron, arayüzü kilitlemez)
// ---------- Gerçek robotla eşleştirme (kalibrasyon) ----------
// Kodu çalıştırmadan motorlara doğrudan sabit PWM verip robotu boş sahanın ortasında sürer.
function measureMotion(profile, MatchClass, test, calib) {
  const P = deepCopy(profile); P.mekanik = P.mekanik || {}; if (calib) P.mekanik.kalibrasyon = { hiz_carpani: calib.hiz_carpani, donus_direnci: calib.donus_direnci };
  const F = RULES.FIELD;
  const m = new MatchClass({ profiles: { red: P }, saha: { tohum: 1, ozel: [] }, startPoses: { red: { x: test.baslangicX ?? F / 2, y: F / 2, th: 0 } }, kural: '2025', gercek: { motor_farki: 0, pil: test.pil ?? 100, kusur: false } });
  const rb = m.robots[0]; rb.runPrograms = () => { }; rb.gain = { L: 1, R: 1 };
  const cmd = { L: 0, R: 0 }; const D = rb.driver;
  rb.sideVoltage = (side) => { const Vs = Math.max(0, D.vBat * (rb.batFactor || 1) - rb.surucuDusum(side)); const u = cmd[side]; if (!u) return { V: 0, mode: 'brake', duty: 1 }; const du = Math.min(1, Math.abs(u) / 255); return { V: Math.sign(u) * du * Vs * rb.calib.hiz, mode: 'drive', duty: du, sonum: du < 0.999 ? D.sonum : 'yavas' }; };
  const s0 = { x: rb.state.x, y: rb.state.y, th: rb.state.th }; const T = +test.sure || 1;
  cmd.L = test.tip === 'don' ? -test.pwm : test.pwm; cmd.R = test.pwm;
  const point = () => {
    const s = rb.state;
    return { sure: m.time, mesafe_cm: Math.hypot(s.x - s0.x, s.y - s0.y) * 100,
      ileri_cm: ((s.x - s0.x) * Math.cos(s0.th) + (s.y - s0.y) * Math.sin(s0.th)) * 100,
      aci_der: (s.th - s0.th) * 180 / Math.PI };
  };
  try {
    if (test.ornekler) {
      let previous = point();
      return test.ornekler.map(time => {
        while (m.time + 1e-10 < time) { previous = point(); m.step(m.dt); }
        const next = point();
        const k = next.sure > previous.sure ? clamp((time - previous.sure) / (next.sure - previous.sure), 0, 1) : 0;
        return test.tip === 'don'
          ? previous.aci_der + (next.aci_der - previous.aci_der) * k
          : previous.ileri_cm + (next.ileri_cm - previous.ileri_cm) * k;
      });
    }
    while (m.time < T) m.step(m.dt);
    cmd.L = cmd.R = 0;
    const tEnd = m.time;
    while (m.time < tEnd + 1) m.step(m.dt);
    return point();
  } finally {
    if (m.world) m.world.free();
  }
}

// Sabit komutla çekilmiş videodan zaman-konum veya zaman-açı örnekleri.
function hareketIziniOku(metin) {
  const iz = [];
  for (const [i, line] of metin.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const parts = line.trim().split(/[;\t]/).map(p => p.trim().replace(',', '.'));
    if (parts.length !== 2 || !parts.every(p => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(p)))
      throw new Error((i + 1) + '. satırda süre ve ölçüm yaz. Örnek: 0,5;18');
    const [sure, deger] = parts.map(Number);
    if (!Number.isFinite(deger) || !Number.isFinite(sure) || sure < 0 || sure > 15 || (iz.length && sure <= iz.at(-1).sure))
      throw new Error('Süreler 0–15 saniye arasında ve artan sırada olmalı.');
    iz.push({ sure, deger });
  }
  if (iz.length < 3 || iz.length > 300 || iz[0].sure !== 0 || iz[0].deger !== 0)
    throw new Error('0;0 ile başla ve toplam 3–300 ölçüm satırı gir.');
  return iz;
}

function hareketIziniKarsilastir(p, Engine, tip, pwm, iz, pil = 100) {
  if (!Number.isInteger(pwm) || pwm < 1 || pwm > 255 || !Number.isFinite(pil) || pil < 0 || pil > 100)
    throw new Error('PWM 1–255, pil %0–100 arasında olmalı.');
  const degerler = measureMotion(p, Engine, { tip, pwm, pil, baslangicX: tip === 'don' ? RULES.FIELD / 2 : 0.35,
    ornekler: iz.map(s => s.sure) });
  const sonuclar = iz.map(({ sure, deger }, i) => ({ sure, gercek: deger, sim: degerler[i] }));
  const rmse = Math.sqrt(sonuclar.reduce((toplam, s) => toplam + (s.sim - s.gercek) ** 2, 0) / sonuclar.length);
  const yari = sonuclar.at(-1).gercek / 2;
  const gecis = alan => {
    const yon = Math.sign(yari);
    if (!yon) return null;
    const i = sonuclar.findIndex(s => s[alan] * yon >= yari * yon);
    if (i < 1) return null;
    const a = sonuclar[i - 1], b = sonuclar[i];
    return a.sure + (b.sure - a.sure) * (yari - a[alan]) / (b[alan] - a[alan]);
  };
  const hatalar = sonuclar.map(s => s.sim - s.gercek);
  const ortalamaFark = hatalar.reduce((toplam, e) => toplam + e, 0) / hatalar.length;
  const enBuyukFark = Math.max(...hatalar.map(Math.abs));
  const sonFark = hatalar.at(-1);
  const gercekSon = sonuclar.at(-1).gercek;
  const sonYuzdeFark = Math.abs(gercekSon) > 1e-9 ? 100 * sonFark / Math.abs(gercekSon) : null;
  return { sonuclar, rmse, ortalamaFark, enBuyukFark, sonFark, sonYuzdeFark, yari, gercekYari: gecis('gercek'), simYari: gecis('sim') };
}
function autoCalibrate(profile, MatchClass, real) {
  const out = { hiz_carpani: real.hiz_carpani > 0 ? +real.hiz_carpani : 1, donus_direnci: 0, notlar: [] }; const bis = (lo, hi, f, target, inc) => { for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; const v = f(mid); if ((v < target) === inc) lo = mid; else hi = mid; } return (lo + hi) / 2; };
  if (real.duz && real.duz.olcum > 0) {
    const f = (h) => measureMotion(profile, MatchClass, { tip: 'duz', pwm: real.duz.pwm, sure: real.duz.sure }, { hiz_carpani: h, donus_direnci: 0 }).ileri_cm;
    const lo = f(0.2), hi = f(3); if (real.duz.olcum < lo) { out.hiz_carpani = 0.2; out.notlar.push('Gerçek robot çok yavaş: motor modelini, pil gerilimini ve tekerlek çapını kontrol et.'); }
    else if (real.duz.olcum > hi) { out.hiz_carpani = 3; out.notlar.push('Gerçek robot simülasyondan çok hızlı: motor devrini (rpm) ve tekerlek çapını kontrol et.'); }
    else out.hiz_carpani = +bis(0.2, 3, f, real.duz.olcum, true).toFixed(3);
  }
  if (real.don && real.don.olcum > 0) {
    const f = (d) => Math.abs(measureMotion(profile, MatchClass, { tip: 'don', pwm: real.don.pwm, sure: real.don.sure }, { hiz_carpani: out.hiz_carpani, donus_direnci: d }).aci_der);
    const a0 = f(-4), a1 = f(4); if (real.don.olcum >= a0) { out.donus_direnci = -4; if (real.don.olcum > a0 * 1.08) out.notlar.push(`Gerçek robot, tekerleklerin hızının izin verdiğinden bile hızlı dönüyor (en fazla ${Math.round(a0)}°, ölçülen ${real.don.olcum}°). İz genişliğini (iki teker arası), teker çapını ve motor devrini kontrol et.`); }
    else if (real.don.olcum <= a1) { out.donus_direnci = 4; out.notlar.push('Gerçek robot çok zor dönüyor: tekerlek kayıyor ya da sarhoş teker sıkışıyor olabilir.'); }
    else out.donus_direnci = +bis(-4, 4, f, real.don.olcum, false).toFixed(3);
  }
  return out;
}
// Gerçek robota yüklenecek ölçüm kodu (devredeki sürücü pinleriyle)
function calibSketch(profile, real) {
  const Dr = ((profile.devre || {}).surucu) || {}; const tip = String(Dr.tip || 'L298N').toUpperCase(); const boards = new Set(); const pn = (v) => { if (v == null || v === '') return null; const s = String(v); const i = s.indexOf(':'); if (i >= 0) boards.add(s.slice(0, i)); return i >= 0 ? s.slice(i + 1) : s; };
  const S = (o) => { const r = {}; for (const [k, v] of Object.entries(o || {})) r[k] = pn(v); return r; }; const L = S(Dr.sol), R = S(Dr.sag), stby = pn(Dr.stby);
  const d = real.duz || { pwm: 200, sure: 1 }, t = real.don || { pwm: 170, sure: 1 };
  const pins = [...Object.values(L), ...Object.values(R), stby].filter(x => x != null);
  const brake = (P) => tip === 'BTS7960' ? `  ${P.en != null ? `digitalWrite(${P.en}, HIGH); ` : ''}analogWrite(${P.rpwm}, 0); analogWrite(${P.lpwm}, 0);` : ['L9110', 'DRV8833', 'MX1508'].includes(tip) ? `  analogWrite(${P.ia}, 255); analogWrite(${P.ib}, 255);` : `  digitalWrite(${P.in1}, LOW); digitalWrite(${P.in2}, LOW);${(P.en ?? P.pwm) != null ? ` analogWrite(${P.en ?? P.pwm}, 255);` : ''}`;
  let side;
  if (tip === 'BTS7960') side = (P, inv) => `  { int p = abs(hiz); bool ileri = (hiz >= 0) ${inv ? '== false' : ''};\n    ${P.en != null ? `digitalWrite(${P.en}, HIGH);\n    ` : ''}analogWrite(${P.rpwm}, ileri ? p : 0); analogWrite(${P.lpwm}, ileri ? 0 : p); }`;
  else if (['L9110', 'DRV8833', 'MX1508'].includes(tip)) side = (P, inv) => `  { int p = abs(hiz); bool ileri = (hiz >= 0) ${inv ? '== false' : ''};\n    analogWrite(${P.ia}, ileri ? p : 0); analogWrite(${P.ib}, ileri ? 0 : p); }`;
  else side = (P, inv) => `  { bool ileri = (hiz >= 0) ${inv ? '== false' : ''};\n    digitalWrite(${P.in1}, ileri ? HIGH : LOW); digitalWrite(${P.in2}, ileri ? LOW : HIGH);\n    ${(P.en ?? P.pwm) != null ? `analogWrite(${P.en ?? P.pwm}, abs(hiz));` : '// EN pini jumper ile bağlı'} }`;
  return `// MEB Robot simülatörü — ölçüm kodu (${profile.ad || 'robot'}, sürücü ${tip})
// 1) Bu kodu robota yükle. 2) Robotu düz zemine koy, önüne bir işaret koy.
// 3) Açınca 3 sn bekler, ${d.sure} sn düz gider (PWM ${d.pwm}), durur.
//    Başlangıçtan durduğu yere kadar olan mesafeyi cm olarak ölç.
// 4) 5 sn sonra ${t.sure} sn yerinde SOLA döner (PWM ${t.pwm}), durur. Kaç derece döndüğünü ölç
//    (tam tur = 360). İki sayıyı uygulamadaki "Gerçek robotla eşleştir" kutusuna yaz.
${boards.size > 1 ? '// DİKKAT: motor pinleri birden çok kartta görünüyor; bu kodu motor sürücüsünün bağlı olduğu karta yükle.\n' : ''}
void sol(int hiz) {
${side(L, !!Dr.sol_ters)}
}
void sag(int hiz) {
${side(R, !!Dr.sag_ters)}
}
void dur() {   // fren: tekerlekleri kilitler (boşa bırakmaz)
${brake(L)}
${brake(R)}
}

void setup() {
${pins.map(p => `  pinMode(${p}, OUTPUT);`).join('\n')}
${stby != null ? `  digitalWrite(${stby}, HIGH);\n` : ''}  dur();
  delay(3000);
  sol(${d.pwm}); sag(${d.pwm});
  delay(${Math.round(d.sure * 1000)});
  dur();
  delay(5000);
  sol(-${t.pwm}); sag(${t.pwm});
  delay(${Math.round(t.sure * 1000)});
  dur();
}

void loop() { }
`;
}
function runTrial(profile, MatchClass, opts = {}) {
  const T = opts.sure || 15;
  return new Promise((resolve) => {
    const team = opts.team || 'red';
    const m = new MatchClass({ profiles: { red: team === 'red' ? profile : null, blue: team === 'blue' ? profile : null }, saha: opts.saha, startPoses: {}, kural: opts.kural, yesil_kose: opts.yesil_kose, gercek: opts.gercek });
    const rb = m.robots[0]; const errs = m.compileAll(); const items = []; const add = (cat, level, txt) => items.push({ cat, level, txt });
    for (const e of errs) add('Kod', 'err', `[${e.board}] ${e.msg}`);
    for (const b of rb.boards) for (const l of lint(b.kod).slice(0, 5)) add('Kod', 'err', `[${b.id}] Satır ${l.line}: ${l.msg} — Arduino IDE bu kodu derlemez.`);
    if (errs.length === rb.boards.length) { resolve({ items, path: [], robot: rb, match: m }); return; }
    const s0 = Object.assign({}, rb.state); const path = []; let firstMove = null; const eggs0 = m.eggs.map(e => [e.x, e.y]);
    const step = () => {
      const t0 = Date.now();
      while (m.time < T && Date.now() - t0 < 25) {
        m.step(m.dt);
        const s = rb.state; if (!path.length || m.time - path[path.length - 1][2] > 0.05) path.push([s.x, s.y, m.time, s.th]);
        if (!firstMove && Math.hypot(s.x - s0.x, s.y - s0.y) > 0.03) { const dx = s.x - s0.x, dy = s.y - s0.y; firstMove = { t: m.time, fwd: dx * Math.cos(s0.th) + dy * Math.sin(s0.th), side: -dx * Math.sin(s0.th) + dy * Math.cos(s0.th), dth: (s.th - s0.th) * 180 / Math.PI }; }
      }
      if (opts.onProgress) opts.onProgress(m.time / T);
      if (m.time < T) { setTimeout(step, 0); return; }
      // ---- değerlendirme ----
      let dist = 0; for (let i = 1; i < path.length; i++) dist += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      const turn = Math.abs(rb.state.th - s0.th) * 180 / Math.PI;
      for (const rt of rb.rts) if (rt.error) add('Kod', 'err', `[${rt.board.id}] Çalışırken hata: ${trError(rt.error.message)}`);
      if (dist < 0.05) { const surus = rb.stats.driveT || 0; const setupBitmedi = rb.rts.filter(r2 => !r2.compileError && !r2.error && !r2.setupDone);
        const neden = setupBitmedi.length ? ` Sebep: [${setupBitmedi.map(r2 => r2.board.id).join(', ')}] setup() ${T} sn boyunca bitmedi — başlangıç beklemesinde (örn. while(digitalRead(...)...)) takılı kaldı.` : surus < 0.05 ? ' Sebep: kod motorlara hiç güç vermedi (analogWrite/digitalWrite sürücü pinlerine gitmedi). loop() sadece ölçüm/test yapıyor olabilir.' : ' Motorlara güç gitti ama robot ilerleyemedi: güç yetmiyor, yön pinleri ters ya da robot sıkışmış olabilir.';
        add('Hareket', 'err', `${T} saniyede robot neredeyse hiç hareket etmedi (${(dist * 100).toFixed(1)} cm).` + neden); }
      else {
        add('Hareket', 'info', `${T} sn'de ${(dist * 100).toFixed(0)} cm yol aldı, toplam ${turn.toFixed(0)}° döndü; ortalama hız ${(dist / T * 100).toFixed(0)} cm/s.`);
        if (firstMove) { const dir = Math.abs(firstMove.fwd) > Math.abs(firstMove.side) ? (firstMove.fwd > 0 ? 'İLERİ' : 'GERİ') : (firstMove.side > 0 ? 'SOLA kayarak' : 'SAĞA kayarak');
          add('Hareket', dir === 'GERİ' ? 'warn' : 'info', `İlk hareket ${firstMove.t.toFixed(2)}. saniyede: robot ${dir} gitti${Math.abs(firstMove.dth) > 20 ? ` ve ${Math.abs(firstMove.dth).toFixed(0)}° ${firstMove.dth > 0 ? 'sola' : 'sağa'} döndü` : ''}.${dir === 'GERİ' ? ' Beklenen ileriyse motor yönü ters bağlanmış olabilir (Devre → sol/sağ ters).' : ''}`); }
      }
      const st = rb.stats;
      if (st.stuckT > 1.5) add('Hareket', 'warn', `Motorlar dönerken robot ${st.stuckT.toFixed(1)} sn boyunca yerinde saydı (duvara/yumurtaya sıkıştı ya da güç yetmedi).`);
      if (st.driveT > 0.5 && st.slipT / st.driveT > 0.2) add('Hareket', 'warn', `Sürüş süresinin ${yuzdeEk(st.slipT / st.driveT * 100, 'nda')} tekerler patinaj yaptı.`);
      if (st.wallHits) add('Hareket', st.wallHits > 4 ? 'warn' : 'info', `Duvara ${st.wallHits} kez çarptı.`);
      if (st.maxTilt > 25) add('Hareket', 'err', `Robot ${st.maxTilt.toFixed(0)}° eğildi — devrilme!`); else if (st.maxTilt > 8) add('Hareket', 'warn', `Robot hareket ederken ${st.maxTilt.toFixed(0)}° eğiliyor.`);
      const moved = m.eggs.filter((e, i) => e.gone || Math.hypot(e.x - eggs0[i][0], e.y - eggs0[i][1]) > 0.03).length; add('Hareket', 'info', `${moved} yumurtaya dokunup yerinden oynattı. Puan: ${m.score()[team]}.`); { const B = rb.battery; if (B) add('Devre', B.Vmin < B.nom * 0.7 ? 'warn' : 'info', `Pil: en yüksek akım ${B.Imax.toFixed(1)} A, en düşük gerilim ${B.Vmin.toFixed(2)} V (nominal ${B.nom.toFixed(1)} V), ${Math.round(B.usedAh * 1000)} mAh harcandı.` + (B.Vmin < B.nom * 0.7 ? ' Gerilim çok düşüyor: Arduino resetlenebilir, motorlar güçsüz kalır. Daha güçlü (düşük iç dirençli) pil kullan.' : '')); }
        for (const r2 of rb.rts) if ((r2.txBlock || 0) > 0.2) add('Kod', 'warn', `[${r2.board.id}] Serial yazdırma 15 sn'de ${r2.txBlock.toFixed(1)} sn bekletti (${r2.baud || 9600} baud). Bu sürede robot sensörlere bakamaz.`); if (rb.hazne) { const ev = m.events.map(e => e.txt); const al = ev.filter(t => /bölmesine alındı/.test(t)).length, at = ev.filter(t => /dışarı attı/.test(t)).length, bir = ev.filter(t => /bölmesinden yumurta bıraktı/.test(t)).length, dolu = ev.filter(t => /dolu/.test(t)).length;
        add('Hareket', 'info', `İç hazne: ${al} yumurta bölmeye alındı, ${at} dışarı atıldı, ${bir} bırakıldı${dolu ? `, ${dolu} kez bölme doluydu` : ''}. Şu an: ${rb.hazne.bolmeler.map(b => `${b.ad} ${b.icerik.length}/${b.kap}`).join(', ')}.`); }
      { const st2 = rb.stats; const avgI = st2.ampT ? st2.amp / st2.ampT : 0; const per2 = avgI * 120 / 3.6; const cap = rb.battery.mAh;
        add('Mekanik', per2 * 3 > cap ? 'warn' : 'info', `Akım: ortalama ≈ ${avgI.toFixed(2)} A, en yüksek ≈ ${st2.ampPeak.toFixed(1)} A. 2 dakikalık maç ≈ ${per2.toFixed(0)} mAh harcar; ${cap} mAh pil ≈ ${Math.floor(cap / Math.max(per2, 1))} maç dayanır (yaklaşık).`); }
      const led = rb.ledColor(), tn = team === 'red' ? 'Kırmızı' : 'Mavi'; const cn = { red: 'KIRMIZI', blue: 'MAVİ', mor: 'MOR' };
      add('Kurallar', led === team ? 'ok' : 'err', led === team ? `${tn} köşede LED doğru renkte yandı.` : `${tn} köşede LED ${led ? cn[led] + ' yandı' : 'hiç yanmadı'} — kural ihlali (köşe renginde yanmalı).`);
      // kod ↔ devre uyumu (çalışırken gerçekten kullanılan pinler)
      const hw = rb.hardwarePins(); const opsAll = new Map(); for (const rt of rb.rts) for (const [k, s] of rt.ops) opsAll.set(k, s);
      const deadBoards = new Set(rb.rts.filter(rt => rt.compileError).map(rt => rt.bi));
      if (deadBoards.size) add('Kod-Devre', 'info', 'Derlenemeyen kartın pinleri kontrol edilemedi; önce derleme hatasını düzelt.');
      for (const h of hw) { if (h.kind === 'link' || deadBoards.has(Math.floor(h.key / 100))) continue; const ops = opsAll.get(h.key); const lab = keyLabel(h.key, rb.boards);
        if (!ops) { add('Kod-Devre', 'warn', `${h.role} (${lab}) devrede var ama kod bu pine hiç dokunmadı.`); continue; }
        if (h.kind === 'in' && ops.has('pinMode:OUTPUT')) add('Kod-Devre', 'err', `${h.role} (${lab}) bir sensör çıkışı ama kod onu OUTPUT yapmış — sensör ve kart zarar görebilir.`);
        if (h.kind === 'out' && !ops.has('digitalWrite') && !ops.has('analogWrite') && (ops.has('digitalRead') || ops.has('analogRead'))) add('Kod-Devre', 'warn', `${h.role} (${lab}) bir çıkış ama kod sadece okuyor.`);
        if (h.kind === 'servo' && !ops.has('servo')) add('Kod-Devre', 'warn', `${h.role} (${lab}) için kodda servo.attach() yok.`); }
      const hwKeys = new Set(hw.map(h => h.key));
      for (const [k, ops] of opsAll) if (!hwKeys.has(k) && [...ops].some(o => o !== 'pinMode:INPUT')) add('Kod-Devre', 'warn', `Kod ${keyLabel(k, rb.boards)} pinini kullanıyor (${[...ops].join(', ')}) ama devrede bu pine bağlı bir şey yok.`);
      for (const w of rb.warnings) add('Kod-Devre', 'warn', `[${w.board}] ${w.msg}`);
      for (const rt of rb.rts) { const L = rt.loopStats; if (!L || !L.n) continue; const avg = L.sum / L.n * 1000, mx = L.max * 1000;
        add('Kod', mx > 150 ? 'warn' : 'info', `[${rt.board.id}] loop() ortalama ${avg.toFixed(1)} ms, en uzun ${mx.toFixed(0)} ms sürdü (${L.n} tur).` + (mx > 150 ? ' Bu sürede robot sensörlere bakmıyor; uzun delay() ve zaman aşımı olmayan pulseIn() en sık nedenler.' : '')); if (L.setup > 2) add('Kod', 'info', `[${rt.board.id}] setup() ${L.setup.toFixed(1)} sn sürdü; robot bu süre boyunca maça başlamaz.`); }
      if (!items.some(x => x.cat === 'Kod-Devre')) add('Kod-Devre', 'ok', 'Koddaki pinler devreyle uyumlu.');
      if (!items.some(x => x.cat === 'Kod')) add('Kod', 'ok', `Kod derlendi ve ${T} sn hatasız çalıştı (${rb.serial.length} seri satır).`);
      resolve({ items, path, robot: rb, match: m, eggs0 });
    };
    setTimeout(step, 0);
  });
}

// Fritzing "Dışa aktar → XML Netlist" dosyasını okur
function parseNetlist(xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml'); const nets = [...doc.getElementsByTagName('net')]; const res = new Map();
  for (const net of nets) {
    const conns = [...net.getElementsByTagName('connector')].map(c => { const p = c.getElementsByTagName('part')[0]; return { name: c.getAttribute('name') || c.getAttribute('id'), part: p ? (p.getAttribute('label') || p.getAttribute('title')) : '?', title: p ? p.getAttribute('title') || '' : '' }; });
    const ard = conns.filter(c => /arduino/i.test(c.title)); if (!ard.length) continue;
    for (const a of ard) { let pinN = String(a.name).toUpperCase().replace(/^PIN\s*/, '').replace(/^DIGITAL\s*/, 'D').replace(/^ANALOG\s*/, 'A'); const mm = pinN.match(/^(A\d+|D\d+|\d+)/); if (!mm) continue; pinN = mm[1]; if (/^\d+$/.test(pinN)) pinN = 'D' + pinN;
      const others = conns.filter(c => c !== a && !/arduino/i.test(c.title) && !/breadboard|wire/i.test(c.title)).map(c => `${c.part} ${c.name}`);
      const prev = res.get(pinN) || []; res.set(pinN, [...new Set(prev.concat(others))]); }
  }
  return { baglantilar: [...res.entries()].map(([pin, parcalar]) => ({ pin, parcalar })) };
}

// STL okuyucu (ikili ve ASCII) → Float32Array üçgen köşeleri
function parseSTL(buf) {
  const dv = new DataView(buf); const n = dv.getUint32(80, true);
  if (84 + n * 50 === buf.byteLength) { const out = new Float32Array(n * 9); for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let j = 0; j < 9; j++) out[i * 9 + j] = dv.getFloat32(o + j * 4, true); } return out; }
  const txt = new TextDecoder().decode(new Uint8Array(buf)); const v = []; const re = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g; let m; while ((m = re.exec(txt))) v.push(+m[1], +m[2], +m[3]);
  return new Float32Array(v);
}
// STL'yi robot çerçevesine taşır (mm→m, döndür, kaydır) ve sınır kutusunu verir
function transformSTL(raw, cfg) {
  const s = (cfg.olcek_mm ?? 1) * 0.001; const rx = (cfg.dx || 0) * Math.PI / 180, ry = (cfg.dy || 0) * Math.PI / 180, rz = (cfg.dz || 0) * Math.PI / 180;
  const cX = Math.cos(rx), sX = Math.sin(rx), cY = Math.cos(ry), sY = Math.sin(ry), cZ = Math.cos(rz), sZ = Math.sin(rz);
  const out = new Float32Array(raw.length); let bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < raw.length; i += 3) { let x = raw[i] * s, y = raw[i + 1] * s, z = raw[i + 2] * s; let t = y * cX - z * sX; z = y * sX + z * cX; y = t; t = x * cY + z * sY; z = -x * sY + z * cY; x = t; t = x * cZ - y * sZ; y = x * sZ + y * cZ; x = t; out[i] = x; out[i + 1] = y; out[i + 2] = z;
    bb = [Math.min(bb[0], x), Math.min(bb[1], y), Math.min(bb[2], z), Math.max(bb[3], x), Math.max(bb[4], y), Math.max(bb[5], z)]; }
  // otomatik: merkezi x/y'de ortala, tabanı z0'a koy
  const ox = cfg.ortala === false ? 0 : -(bb[0] + bb[3]) / 2, oy = cfg.ortala === false ? 0 : -(bb[1] + bb[4]) / 2, oz = cfg.ortala === false ? 0 : -bb[2];
  const tx = ox + (cfg.x_cm || 0) / 100, ty = oy + (cfg.y_cm || 0) / 100, tz = oz + (cfg.z_cm || 0) / 100;
  for (let i = 0; i < out.length; i += 3) { out[i] += tx; out[i + 1] += ty; out[i + 2] += tz; }
  bb = [bb[0] + tx, bb[1] + ty, bb[2] + tz, bb[3] + tx, bb[4] + ty, bb[5] + tz];
  return { pos: out, bbox: bb };
}


// ---------- 3B model okuyucular (parça adlarıyla) ----------
function parseOBJ(text) {
  const V = [], objs = []; let cur = null; const ensure = (n) => { cur = { name: n || 'model', tri: [] }; objs.push(cur); };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line[0] === '#') continue; const p = line.split(/\s+/);
    if (p[0] === 'v') V.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'o' || (p[0] === 'g' && !objs.some(o => o.fromO))) { ensure(p.slice(1).join(' ')); if (p[0] === 'o') cur.fromO = true; }
    else if (p[0] === 'f') { if (!cur) ensure('model'); const idx = p.slice(1).map(t => { let i = parseInt(t.split('/')[0], 10); return i < 0 ? V.length + i : i - 1; }); for (let k = 1; k + 1 < idx.length; k++) for (const i of [idx[0], idx[k], idx[k + 1]]) { const v = V[i] || [0, 0, 0]; cur.tri.push(v[0], v[1], v[2]); } }
  }
  return objs.filter(o => o.tri.length).map(o => ({ name: o.name, pos: new Float32Array(o.tri), color: null }));
}
function parseGLTF(buf) {
  const u8 = new Uint8Array(buf); let json, bin = null;
  if (u8[0] === 0x67 && u8[1] === 0x6c && u8[2] === 0x54 && u8[3] === 0x46) {
    const dv = new DataView(buf); let off = 12;
    while (off < buf.byteLength) { const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true); const chunk = buf.slice(off + 8, off + 8 + len); if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(chunk)); else if (type === 0x004E4942) bin = chunk; off += 8 + len; }
  } else json = JSON.parse(new TextDecoder().decode(u8));
  const buffers = (json.buffers || []).map((b, i) => { if (i === 0 && bin) return bin; if (b.uri && b.uri.startsWith('data:')) { const s = atob(b.uri.split(',')[1]); const a = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) a[k] = s.charCodeAt(k); return a.buffer; } return null; });
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const readAcc = (ai) => { const a = json.accessors[ai], bv = json.bufferViews[a.bufferView], b = buffers[bv.buffer]; if (!b) throw new Error('harici .bin dosyası desteklenmiyor — .glb olarak dışa aktar');
    const nc = comps[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array, 5122: Int16Array, 5120: Int8Array }[a.componentType];
    const stride = bv.byteStride || nc * T.BYTES_PER_ELEMENT, base = (bv.byteOffset || 0) + (a.byteOffset || 0), out = new Array(a.count * nc); const dv = new DataView(b);
    const get = { 5126: (o) => dv.getFloat32(o, true), 5125: (o) => dv.getUint32(o, true), 5123: (o) => dv.getUint16(o, true), 5121: (o) => dv.getUint8(o), 5122: (o) => dv.getInt16(o, true), 5120: (o) => dv.getInt8(o) }[a.componentType];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < nc; k++) out[i * nc + k] = get(base + i * stride + k * T.BYTES_PER_ELEMENT); return out; };
  const mul = (a, b) => { const r = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; };
  const trs = (n) => { if (n.matrix) return n.matrix.slice(); const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1]; };
  const objs = []; const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const visit = (ni, parentM, parentName) => { const n = json.nodes[ni]; const M = mul(parentM, trs(n)); const name = n.name || parentName;
    if (n.mesh != null) { const mesh = json.meshes[n.mesh]; const tri = []; let color = null;
      for (const pr of mesh.primitives) { if (pr.mode != null && pr.mode !== 4) continue; const P = readAcc(pr.attributes.POSITION); const idx = pr.indices != null ? readAcc(pr.indices) : P.map((_, i) => i).filter(i => i < P.length / 3);
        const mat = pr.material != null && json.materials ? json.materials[pr.material] : null; if (mat && mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorFactor && !color) { const c = mat.pbrMetallicRoughness.baseColorFactor; color = '#' + c.slice(0, 3).map(v => Math.round(Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255).toString(16).padStart(2, '0')).join(''); }
        for (const i of idx) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; tri.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]); } }
      if (tri.length) objs.push({ name: name || mesh.name || 'parça', pos: new Float32Array(tri), color }); }
    for (const c of n.children || []) visit(c, M, name); };
  const sc = json.scenes ? json.scenes[json.scene || 0] : { nodes: json.nodes.map((_, i) => i) }; for (const ni of sc.nodes) visit(ni, I, null);
  return objs;
}
function parseModel(buf, fileName) {
  const ext = String(fileName || '').toLowerCase().split('.').pop();
  if (ext === 'stl') return [{ name: (fileName || 'model').replace(/\.stl$/i, ''), pos: parseSTL(buf), color: null }];
  if (ext === 'obj') return parseOBJ(new TextDecoder().decode(new Uint8Array(buf)));
  if (ext === 'glb' || ext === 'gltf') return parseGLTF(buf);
  throw new Error('Desteklenen biçimler: STL, OBJ, GLB/GLTF');
}
// Tüm parçaları birlikte robot çerçevesine taşır; Y-yukarı modelleri (glTF/OBJ) Z-yukarıya çevirmek için dx=90 kullanılabilir.
function transformModel(objs, cfg) {
  const all = []; for (const o of objs) all.push(o.pos); const joined = new Float32Array(all.reduce((s, a) => s + a.length, 0)); let off = 0; for (const a of all) { joined.set(a, off); off += a.length; }
  const tr = transformSTL(joined, cfg); off = 0; const out = [];
  for (const o of objs) { const p = tr.pos.subarray(off, off + o.pos.length); off += o.pos.length; let bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i += 3) { bb = [Math.min(bb[0], p[i]), Math.min(bb[1], p[i + 1]), Math.min(bb[2], p[i + 2]), Math.max(bb[3], p[i]), Math.max(bb[4], p[i + 1]), Math.max(bb[5], p[i + 2])]; } out.push({ name: o.name, color: o.color, pos: p, bbox: bb }); }
  return { pos: tr.pos, bbox: tr.bbox, objects: out };
}
// Parça adından ne olduğunu tahmin et
function guessRole(name) {
  const n = String(name).toLowerCase();
  if (/arduino|uno|nano|mega|esp32/.test(n)) return 'kart'; if (/l298|l293|tb6612|bts|ibt|driver|sürücü|surucu|motor ?drive/.test(n)) return 'kart'; if (/pil|batar|battery|18650|lipo|li-ion/.test(n)) return 'kart'; if (/breadboard|regülat|regulat|buck|lm2596/.test(n)) return 'kart';
  if (/hc-?sr04|ultra|sonar/.test(n)) return 'sensor:HC-SR04'; if (/tcs|renk|colou?r/.test(n)) return 'sensor:TCS3200'; if (/tcrt|zemin|line/.test(n)) return 'sensor:TCRT5000'; if (/mz80|fc-?51|\bir\b|kizil|kızıl|goz|göz/.test(n)) return 'sensor:IR_ENGEL';
  if (/caster|sarhos|sarhoş|bilye|ball/.test(n)) return 'sarhos'; if (/wheel|teker|tire|lastik|jant/.test(n)) return 'teker';
  if (/neopixel|led/.test(n)) return 'led'; if (/stop|acil|mantar|emergency/.test(n)) return 'stop'; if (/servo/.test(n)) return 'gorsel'; if (/vida|screw|nut|somun|bolt|civata|cıvata/.test(n)) return 'yoksay';
  return 'govde';
}


/* Gerçekçi simülasyon için veri hazırlığını gösterir; bir doğruluk puanı üretmez.
   Kullanıcının girdiği değerlerin ölçüldüğünü doğrulayamaz. */
function gerceklikKontrolu(profile) {
  const M = profile.mekanik || {}, T = M.tekerlek || {}, D = profile.devre || {};
  const o = M.kalibrasyon?.olcum || {};
  const sayi = x => Number.isFinite(+x) && +x > 0 && x !== '' && x != null;
  const maddeler = [];
  const ekle = (ad, varMi, aciklama) => maddeler.push({ ad, varMi: !!varMi, aciklama });
  const govde = (M.parcalar || []).find(p => sayi(p.uzunluk) && sayi(p.genislik ?? p.uzunluk) && Number.isFinite(p.z0) && Number.isFinite(p.z1) && p.z1 > p.z0);
  ekle('Gövde ölçüleri ve kütle', !!govde && sayi(M.kutle_kg),
    'Gerçek gövdenin en/boy/yüksekliğini ve toplam kütlesini ölçüp Robotunu Tanıt bölümüne gir.');
  ekle('Teker ve motor geometrisi', sayi(T.cap_cm) && sayi(T.iz_cm) && (+T.adet !== 4 || sayi(T.dingil_cm)),
    'Teker çapını, merkezler arası iz genişliğini ve dört tekerliyse dingil aralığını ölç.');
  ekle('Gerçek düz sürüş testi', sayi(o.duz_cm) && sayi(o.duz_pwm) && sayi(o.duz_sure),
    'Yarışma zemininde gerçek robotla düz sürüş yapıp PWM, süre ve mesafeyi kaydet.');
  ekle('Gerçek dönüş testi', sayi(o.don_der) && sayi(o.don_pwm) && sayi(o.don_sure),
    'Yarışma zemininde yerinde dönüş açısını ve motor komutunu ölç.');
  ekle('2B hareket kalibrasyonu', !!M.kalibrasyon?.['2B'] && sayi(o.duz_cm) && sayi(o.don_der),
    'Gerçek ölçümleri kullanarak Otomatik eşleştir işlemini çalıştır.');
  const gereken = (D.sensorler || []).filter(s => ['TCS3200', 'TCRT5000'].includes(String(s.tip).toUpperCase()));
  if (gereken.length) {
    const tamam = gereken.filter(s => s.kalibrasyon && Object.keys(s.kalibrasyon).some(k => {
      const v = s.kalibrasyon[k]; return Array.isArray(v) ? v.length >= 3 && v.every(sayi) : sayi(v) || v === 0;
    })).length;
    ekle('Renk ve zemin sensör kalibrasyonu', tamam === gereken.length,
      gereken.length + ' sensörün ' + tamam + ' tanesinde kalibrasyon girdisi var. Gerçek yüzeyler için Seri Monitör ölçümlerini aktar.');
  }
  return { maddeler, eksik: maddeler.filter(x => !x.varMi).length, toplam: maddeler.length };
}
return { gerceklikKontrolu, airImpulse, hareketIziniOku, hareketIziniKarsilastir, hazneTaslagi, hazneDogrula, sensorOlcumPlani, sensorOlcumleriniOku, BATTERIES, floorMu, yuzdeEk, tekYonIceride, lastikCoz, tekerYukleri, LASTIK, rgb2hsv, renkLekesi, homografi, homografiUygula, olcekKur, iziAnalizEt, izMetni, calibYaw, measureMotion, autoCalibrate, calibSketch, lint, CAL_COLORS, CALKEY, SURF_EXPORT: SURF, parseOBJ, parseGLTF, parseModel, transformModel, guessRole, RULES, RULESETS, SURF, BOARDS, TIRES, MOTORS, DRIVERS, SENSOR_TYPES, Match, Robot, Runtime, Sensors, transpile, compile, trError, stripJsonComments, resolvePin, keyLabel, pinLabel, boardOf, staticChecks, runTrial, parseNetlist, parseSTL, transformSTL, deepCopy, clamp };
})();


const DEFAULT_PROFILES = [{"id":"rakip","ad":"Basit rakip","renk":"#2563eb","aciklama":"Rastgele dolaşan basit rakip robot.","kartlar":[{"id":"ana","tip":"Uno","kod":"// Basit rakip: dolaşır, duvar görünce döner\n#define ENA 5\n#define IN1 7\n#define IN2 8\n#define ENB 6\n#define IN3 9\n#define IN4 10\n#define TRIG 11\n#define ECHO 12\n#define LED_K A3\n#define LED_M A4\n#define KOSE A5   // köşe anahtarı: kırmızıda HIGH\n\nvoid motor(int sol, int sag) {\n  digitalWrite(IN1, sol >= 0); digitalWrite(IN2, sol < 0);\n  digitalWrite(IN3, sag >= 0); digitalWrite(IN4, sag < 0);\n  analogWrite(ENA, abs(sol)); analogWrite(ENB, abs(sag));\n}\n\nlong mesafe() {\n  digitalWrite(TRIG, LOW); delayMicroseconds(2);\n  digitalWrite(TRIG, HIGH); delayMicroseconds(10); digitalWrite(TRIG, LOW);\n  long t = pulseIn(ECHO, HIGH, 30000);\n  return t == 0 ? 999 : t / 58;\n}\n\nvoid setup() {\n  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);\n  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);\n  pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT); pinMode(LED_K, OUTPUT); pinMode(LED_M, OUTPUT); pinMode(KOSE, INPUT);\n  bool kirmizi = digitalRead(KOSE) == HIGH;\n  digitalWrite(LED_K, kirmizi); digitalWrite(LED_M, !kirmizi);\n}\n\nvoid loop() {\n  if (mesafe() < 25) { motor(-160, -160); delay(300); motor(170, -170); delay(random(300, 700)); }\n  else motor(170, 180);\n}\n"}],"kart_baglantilari":[],"mekanik":{"kutle_kg":0.9,"agirlik_merkezi":{"x_cm":null,"z_cm":4},"tekerlek":{"lastik":"kaucuk","cap_cm":6.5,"genislik_cm":2.6,"iz_cm":15,"x_cm":0},"sarhos_teker":{"x_cm":-8,"y_cm":0,"cap_cm":1.6},"motor":{"model":"TT 1:48 6V"},"pil":{"volt":7.4},"acil_stop":{"x":-3,"y":3,"z":7},"parcalar":[{"ad":"Şasi","x":0,"y":0,"uzunluk":20,"genislik":12,"z0":2.5,"z1":7,"renk":"#3b82f6"},{"ad":"Tampon","x":10.5,"y":0,"uzunluk":1,"genislik":16,"z0":0.5,"z1":5,"renk":"#1e3a8a"}],"model3d":null},"devre":{"surucu":{"tip":"L298N","sol":{"en":5,"in1":7,"in2":8},"sag":{"en":6,"in1":9,"in2":10}},"sensorler":[{"tip":"HC-SR04","ad":"Ultrasonik","trig":11,"echo":12,"x":9,"y":0,"z":6,"aci":0},{"tip":"BUTON","ad":"Köşe anahtarı","pin":"A5","deger":"KIRMIZIDA_HIGH"}],"servolar":[],"led":{"tip":"iki_pin","kirmizi_pin":"A3","mavi_pin":"A4","x":-4,"y":0,"z":7},"yerlesim":[{"ad":"Arduino Uno","x":-2,"y":0,"z":7,"uzunluk":6.9,"genislik":5.3,"kalinlik":1.3,"renk":"#0e7490"}]}},{"id":"video2026","ad":"Örnek robot (dört teker)","renk":"#eab308","aciklama":"Dört tekerli, temsilî bir robot. Kendi robotunun ölçülerini ve kodunu girebilirsin.","kartlar":[{"id":"ana","tip":"Uno","kod":"// Basit rakip: dolaşır, duvar görünce döner\n#define ENA 5\n#define IN1 7\n#define IN2 8\n#define ENB 6\n#define IN3 9\n#define IN4 10\n#define TRIG 11\n#define ECHO 12\n#define LED_K A3\n#define LED_M A4\n#define KOSE A5   // köşe anahtarı: kırmızıda HIGH\n\nvoid motor(int sol, int sag) {\n  digitalWrite(IN1, sol >= 0); digitalWrite(IN2, sol < 0);\n  digitalWrite(IN3, sag >= 0); digitalWrite(IN4, sag < 0);\n  analogWrite(ENA, abs(sol)); analogWrite(ENB, abs(sag));\n}\n\nlong mesafe() {\n  digitalWrite(TRIG, LOW); delayMicroseconds(2);\n  digitalWrite(TRIG, HIGH); delayMicroseconds(10); digitalWrite(TRIG, LOW);\n  long t = pulseIn(ECHO, HIGH, 30000);\n  return t == 0 ? 999 : t / 58;\n}\n\nvoid setup() {\n  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);\n  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);\n  pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT); pinMode(LED_K, OUTPUT); pinMode(LED_M, OUTPUT); pinMode(KOSE, INPUT);\n  bool kirmizi = digitalRead(KOSE) == HIGH;\n  digitalWrite(LED_K, kirmizi); digitalWrite(LED_M, !kirmizi);\n}\n\nvoid loop() {\n  if (mesafe() < 25) { motor(-160, -160); delay(300); motor(170, -170); delay(random(300, 700)); }\n  else motor(170, 180);\n}\n"}],"kart_baglantilari":[],"mekanik":{"video_on_rev":2,"kutle_kg":1.6,"agirlik_merkezi":{"x_cm":0,"z_cm":4.5},"tekerlek":{"lastik":"ozel","cap_cm":6.5,"genislik_cm":2.2,"iz_cm":17,"x_cm":0,"adet":4,"dingil_cm":12,"mu_statik":0.42,"mu_kinetik":0.32,"yuvarlanma":0.016},"sarhos_teker":null,"motor":{"model":"JGB37-520 12V 107"},"pil":{"volt":7.4},"acil_stop":{"x":-6,"y":0,"z":8},"parcalar":[{"ad":"Alçak açık şasi","x":0,"y":0,"uzunluk":19,"genislik":13,"z0":3.2,"z1":3.8,"renk":"#30343b"},{"ad":"Sol yan koruma","x":0,"y":6.6,"uzunluk":18,"genislik":0.6,"z0":2.6,"z1":4.7,"renk":"#eab308"},{"ad":"Sağ yan koruma","x":0,"y":-6.6,"uzunluk":18,"genislik":0.6,"z0":2.6,"z1":4.7,"renk":"#eab308"},{"ad":"Ön üst travers","x":9.5,"y":0,"uzunluk":0.8,"genislik":12.8,"z0":3.15,"z1":4,"renk":"#facc15"},{"ad":"Ön LED şeridi (sabit)","x":9.65,"y":0,"uzunluk":0.25,"genislik":10,"z0":4,"z1":4.3,"renk":"#ef4444","kati":false},{"ad":"Arka elektronik kafesi (görsel)","x":-5.8,"y":0,"uzunluk":5.5,"genislik":9,"z0":3.8,"z1":7,"renk":"#374151","kati":false}],"model3d":null},"devre":{"surucu":{"tip":"L298N","sol":{"en":5,"in1":7,"in2":8},"sag":{"en":6,"in1":9,"in2":10},"sol_ters":false,"sag_ters":false},"sensorler":[{"tip":"HC-SR04","ad":"Ön ultrasonik","trig":11,"echo":12,"x":8,"y":0,"z":4.4,"aci":0},{"tip":"IR_ENGEL","ad":"Sol IR","pin":2,"x":8,"y":7.5,"z":1.5,"aci":40,"menzil_cm":14},{"tip":"IR_ENGEL","ad":"Sağ IR","pin":4,"x":8,"y":-7.5,"z":1.5,"aci":-40,"menzil_cm":14},{"tip":"TCRT5000","ad":"Zemin","pin":"A0","x":2,"y":0,"z":1,"esik":500},{"tip":"TCS3200","ad":"Ön renk sensörü (temsili)","s2":"A1","s3":"A2","out":13,"olcek":20,"x":8.9,"y":0,"z":1.2,"aci":0,"bakis":"ileri","menzil_cm":2.5},{"tip":"BUTON","ad":"Köşe anahtarı","pin":"A5","deger":"KIRMIZIDA_HIGH"}],"servolar":[],"led":{"tip":"iki_pin","kirmizi_pin":"A3","mavi_pin":"A4","x":-7,"y":0,"z":8.9},"yerlesim":[{"ad":"Arduino Uno","x":-2,"y":1.5,"z":3.8,"uzunluk":6.9,"genislik":5.3,"kalinlik":1.3,"renk":"#0e7490"},{"ad":"Motor sürücüsü","x":4.5,"y":-1.2,"z":3.8,"uzunluk":4,"genislik":4,"kalinlik":2,"renk":"#b91c1c"},{"ad":"Pil grubu","x":-5.5,"y":-3,"z":3.8,"uzunluk":5,"genislik":3,"kalinlik":2.3,"renk":"#1d4ed8"}]}}];

// ===================== 3B FİZİK MOTORU (Rapier) — çok robotlu =====================
function makeMatch3D(R) {
  const { RULES, Match } = SIM;
  const G_WORLD = 0x0001, G_FLOOR = 0x0008;
  const grp = (m, f) => ((m & 0xffff) << 16) | (f & 0xffff);
  const qYaw = (a) => ({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) });
  const qMul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w });
  const qRot = (q, v) => { const { x, y, z, w } = q; const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
  const yawOf = (q) => Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
  const toi = (h) => (h.toi !== undefined ? h.toi : h.timeOfImpact);
  const MULT = R.CoefficientCombineRule ? R.CoefficientCombineRule.Multiply : undefined;
  const fr = (cd, mu, rest = 0) => { cd.setFriction(mu); if (MULT !== undefined) cd.setFrictionCombineRule(MULT); cd.setRestitution(rest); return cd; };

  return class Match3D extends Match {
    get dt() { return 1 / 500; }
    get engineName() { return '3B'; }
    afterReset() { this.build(); }
    build() {
      if (this.world) { try { this.world.free(); } catch (e) { } }
      const F = RULES.FIELD, E = this.field; const W = new R.World({ x: 0, y: 0, z: -RULES.G }); W.timestep = this.dt;
      try { if (W.integrationParameters && 'numSolverIterations' in W.integrationParameters) W.integrationParameters.numSolverIterations = (globalThis.ITERS || 2); /* Rapier 0.12'de çok yineleme + küçük adım kayma sürtünmesini zayıflatıyor (yumurtalar buz gibi kayıyordu) */ } catch (e) { }
      this.world = W; this.eggByCollider = new Map(); this.robotByCollider = new Map(); this.wallColliders = new Set();
      /* tek yönlü kapakçıklar: yumurta parçanın dış tarafındaysa temas yok sayılır (içeri girer), içerideyse normal çarpışır */
      this.tekYon = new Map(); this.evq = R.EventQueue ? new R.EventQueue(true) : null;
      this.hooks = { filterContactPair: (h1, h2) => { const f = this.tekYon.get(h1) || this.tekYon.get(h2); const ok = R.SolverFlags ? R.SolverFlags.COMPUTE_IMPULSE : 1; if (!f) return ok;
          /* NOT: adım sırasında Rapier gövdelerine (translation() vb.) erişmek "recursive use" hatası verir; bu yüzden JS tarafındaki son konumlar kullanılır */
          const e = this.eggByCollider.get(this.tekYon.get(h1) ? h2 : h1); if (!e) return ok; const s = f.rb.state, ct = Math.cos(s.th), st = Math.sin(s.th);
          const cx = s.x + ct * f.p.x - st * f.p.y, cy = s.y + st * f.p.x + ct * f.p.y, ox = ct * f.p.tekYon[0] - st * f.p.tekYon[1], oy = st * f.p.tekYon[0] + ct * f.p.tekYon[1];
          return SIM.tekYonIceride(e, f.rb, f.p, (e.x - cx) * ox + (e.y - cy) * oy) ? ok : null; },
        filterIntersectionPair: () => true };
      const fb = W.createRigidBody(R.RigidBodyDesc.fixed());
      this.floorCol = W.createCollider(fr(R.ColliderDesc.cuboid(F / 2 + 0.1, F / 2 + 0.1, 0.02).setTranslation(F / 2, F / 2, -0.02), 1.0).setCollisionGroups(grp(G_FLOOR, 0xffff)), fb);
      const t = 0.02, H = RULES.WALL_H;
      for (const [cx, cy, hx, hy] of [[-t / 2, F / 2, t / 2, F / 2 + t], [F + t / 2, F / 2, t / 2, F / 2 + t], [F / 2, -t / 2, F / 2 + t, t / 2], [F / 2, F + t / 2, F / 2 + t, t / 2]])
        this.wallColliders.add(W.createCollider(fr(R.ColliderDesc.cuboid(hx, hy, H / 2).setTranslation(cx, cy, H / 2), E.muWall, 0.15).setCollisionGroups(grp(G_WORLD, 0xffff)), fb).handle);
      const r = RULES.EGG_R, hh = RULES.EGG_H / 2, vol = Math.PI * r * r * RULES.EGG_H, qx90 = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
      for (const e of this.eggs) this.addEggBody(e);
      this.robots.forEach((rb, i) => this.buildRobot(rb, i));
    }
    buildRobot(rb, idx) {
      const W = this.world, E = this.field, s = rb.state, wr = rb.wheelR, yaw = qYaw(s.th);
      const bit = 0x0010 << idx, RG = grp(bit, 0xffff & ~bit); rb.colliders = new Set(); rb.servoCmd = Object.assign({}, rb.servoAng);
      const gates = rb.parts.filter(p => p.servoPin != null && p.pivot);
      // Tekerlekler ve kapaklar, profilde girilen toplam kütleye dahildir.
      const scale = Math.min(1, rb.mass * 0.5 / (rb.wheelCount * 0.045 + gates.length * 0.02));
      const mw = 0.045 * scale, mg = 0.02 * scale;
      const mBody = rb.mass - rb.wheelCount * mw - gates.length * mg;
      /* V4.12: 3B gövde ataleti 2B ile aynı olsun (lastik çözücüsü düzlemsel vekilde rb.inertia kullanıyor; farklı atalet 2B/3B dönüşünü ayırıyordu) */
      const B = rb.boyut || { L: 0.2, W: 0.17, H: 0.08 }, L = B.L, Wd = B.W, Hh = Math.min(0.15, B.H);
      const Iteker = (rb.axles || [rb.wheelX]).reduce((a, ax) => a + 2 * mw * (ax * ax + rb.track * rb.track / 4), 0);
      const Izz = Math.max(rb.inertia * 0.3, rb.inertia - Iteker - gates.length * mg * 0.01);
      const bd = R.RigidBodyDesc.dynamic().setTranslation(s.x, s.y, wr + 0.001).setRotation(yaw).setCanSleep(false)
        .setAdditionalMassProperties(mBody, { x: rb.comX, y: 0, z: rb.comZ - wr }, { x: mBody * (Wd * Wd + Hh * Hh) / 12, y: mBody * (L * L + Hh * Hh) / 12, z: Izz }, { x: 0, y: 0, z: 0, w: 1 });
      const ch = W.createRigidBody(bd); rb.body = ch;
      const addCol = (cd, body) => { const c = W.createCollider(cd.setCollisionGroups(RG), body); rb.colliders.add(c.handle); this.robotByCollider.set(c.handle, rb); return c; };
      for (const p of rb.parts) {
        if (p.auto || (p.servoPin != null && p.pivot) || !p.solid) continue;
        const hz = Math.max(0.002, (p.z1 - p.z0) / 2);
        const cdP = fr(R.ColliderDesc.cuboid(p.hx, p.hy, hz).setTranslation(p.x, p.y, (p.z0 + p.z1) / 2 - wr).setRotation(qYaw(p.ang)).setDensity(0), E.muRobotEgg, 0.2);
        if (p.tekYon && R.ActiveHooks) cdP.setActiveHooks(R.ActiveHooks.FILTER_CONTACT_PAIRS);
        const colP = addCol(cdP, ch); if (p.tekYon) this.tekYon.set(colP.handle, { rb, p });
      }
      if (rb.model3d && rb.model3d.carpisma && rb.model3d.pos && R.ColliderDesc.convexHull) {
        const src = rb.model3d.pos, step = Math.max(3, Math.floor(src.length / 3 / 3000) * 3), pts = [];
        for (let i = 0; i < src.length; i += step) pts.push(src[i], src[i + 1], Math.max(src[i + 2], 0.004) - wr);
        const cd = R.ColliderDesc.convexHull(new Float32Array(pts)); if (cd) addCol(fr(cd.setDensity(0), E.muRobotEgg, 0.2), ch);
      }
      if (rb.caster) { const cr = Math.max(0.004, rb.caster.r); addCol(fr(R.ColliderDesc.ball(cr).setTranslation(rb.caster.x, rb.caster.y, cr - wr).setDensity(0), rb.caster.crr ?? 0.03), ch); /* 2B'deki bilye yuvarlanma direnciyle aynı katsayı */ }
      rb.wheels = {}; rb.wheelList = [];
      for (const ax of (rb.axles || [rb.wheelX])) for (const [side, sy] of [['L', 1], ['R', -1]]) {
        const lp = [ax, sy * rb.track / 2, 0], wp = qRot(yaw, lp);
        const bdesc = R.RigidBodyDesc.dynamic().setTranslation(s.x + wp[0], s.y + wp[1], wr + 0.001).setRotation(yaw).setCanSleep(false);
        /* V4.12: rotor ataleti ve lastik sürtünmesi ortak çözücüde (SIM.lastikCoz); Rapier teker küresi sürtünmesiz, sadece yükü taşır */
        const body = W.createRigidBody(bdesc);
        // Lastik: zeminle tek noktadan (gerçek lastik izi gibi) değen küre + yumurta/duvar/robotla çarpışan ince silindir.
        // (Düz silindirin iki kenarı zemine ayrı ayrı sürtüp dönüşü olduğundan çok zorlaştırıyordu.)
        const wcol = W.createCollider(fr(R.ColliderDesc.ball(wr).setDensity(mw / (4 / 3 * Math.PI * wr * wr * wr)), 0, 0).setCollisionGroups(grp(bit, G_FLOOR)), body); rb.colliders.add(wcol.handle); this.robotByCollider.set(wcol.handle, rb);
        { const side = W.createCollider(fr(R.ColliderDesc.cylinder(rb.wheelW / 2, wr * 0.985).setDensity(0), E.muRobotEgg, 0.1).setCollisionGroups(grp(bit, 0xffff & ~bit & ~G_FLOOR)), body); rb.colliders.add(side.handle); this.robotByCollider.set(side.handle, rb); }
        const j = W.createImpulseJoint(R.JointData.revolute({ x: lp[0], y: lp[1], z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), ch, body, true);
        if (j.configureMotorModel && R.MotorModel) j.configureMotorModel(R.MotorModel.ForceBased);
        const wobj = { body, j, spin: 0, side, ax, col: wcol, mu0: (rb.muS + rb.muK) / 2 }; rb.wheelList.push(wobj); if (!rb.wheels[side]) rb.wheels[side] = wobj;
      }
      rb.gates = [];
      for (const p of gates) {
        const pp = rb.partPose(p), zc = (p.z0 + p.z1) / 2 - wr, wpv = qRot(yaw, [p.pivot[0], p.pivot[1], zc]);
        const body = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(s.x + wpv[0], s.y + wpv[1], wr + 0.001 + zc).setRotation(qYaw(s.th + pp.a)).setCanSleep(false));
        const hz = Math.max(0.002, (p.z1 - p.z0) / 2);
        addCol(fr(R.ColliderDesc.cuboid(p.len / 2, p.hy, hz).setTranslation(p.len / 2, 0, 0).setDensity(mg / (p.len * 2 * p.hy * 2 * hz)), E.muRobotEgg, 0.2), body);
        const j = W.createImpulseJoint(R.JointData.revolute({ x: p.pivot[0], y: p.pivot[1], z: zc }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }), ch, body, true);
        if (j.configureMotorModel && R.MotorModel) j.configureMotorModel(R.MotorModel.ForceBased);
        rb.gates.push({ p, body, j });
      }
      this.syncRobot(rb);
    }
    /* V4.12 ortak lastik modeli: teker yükü (N) Rapier'in bir önceki adımdaki teker–zemin temas itkisinden okunur (yük aktarımı ve devrilme gerçek geometriden),
       lastik ve motor kuvvetleri 2B ile aynı SIM.lastikCoz'dan gelir, şasiye temas noktasında uygulanır. */
    lastik3D(rb, dt) {
      const ch = rb.body, q = ch.rotation(), lv = ch.linvel(), av = ch.angvel(); const com = ch.worldCom ? ch.worldCom() : ch.translation();
      const fw = qRot(q, [1, 0, 0]); let fx = fw[0], fy = fw[1]; const fl = Math.hypot(fx, fy) || 1; fx /= fl; fy /= fl;
      /* yük: 2B ile aynı model (duruş dağılımı + ivmeden yük aktarımı). Katı 4 tekerli şasi hiperstatiktir; Rapier yükü çapraz tekerlere keyfi dağıtabiliyordu,
         gerçekte lastik esnekliği eşitler. Rapier'den sadece tekerin yere değip değmediği alınır (yumurtanın üstüne çıkma, havalanma). */
      const g = RULES.G, v0 = rb._vPrev3 || [lv.x, lv.y], ax = (lv.x - v0[0]) / dt, ay = (lv.y - v0[1]) / dt; rb._vPrev3 = [lv.x, lv.y]; const aLim = 1.5 * g;
      rb._aF = Math.max(-aLim, Math.min(aLim, (rb._aF || 0) * 0.8 + (ax * fx + ay * fy) * 0.2)); rb._aL = Math.max(-aLim, Math.min(aLim, (rb._aL || 0) * 0.8 + (-ax * fy + ay * fx) * 0.2));
      const Y = SIM.tekerYukleri(rb, rb._aF, rb._aL); const C = []; let topY = 0, topT = 0;
      for (const wh of rb.wheelList) { const key = wh.side + rb.axles.indexOf(wh.ax); const t = wh.body.translation();
        let temas = true; try { temas = false; this.world.contactPair(wh.col, this.floorCol, (man) => { if (man.numContacts() > 0) temas = true; }); } catch (e) { temas = t.z <= rb.wheelR + 0.003; }
        const N = temas ? Y.N[key] : 0; topY += Y.N[key]; topT += N; wh.N = N;
        C.push({ key, side: wh.side, ai: rb.axles.indexOf(wh.ax), wh, rx: t.x - com.x, ry: t.y - com.y, pz: t.z - rb.wheelR, fx, fy, N, fm: SIM.floorMu(this, t.x, t.y) }); }
      if (topT > 1e-6 && topT < topY) for (const c of C) c.N *= topY / topT; /* bir teker havadaysa ağırlık yerdekilere biner */
      const P = { vx: lv.x, vy: lv.y, w: av.z, m: rb.mass, I: rb.inertia }; SIM.lastikCoz(rb, P, C, dt);
      const axle = qRot(q, [0, 1, 0]);
      for (const c of C) { const jx = c.jf * c.fx - c.jl * c.fy, jy = c.jf * c.fy + c.jl * c.fx; const t = c.wh.body.translation();
        if (c.jf || c.jl) ch.applyImpulseAtPoint({ x: jx, y: jy, z: 0 }, { x: t.x, y: t.y, z: c.pz }, true);
        /* görünüş için teker gövdesini çözücüdeki hızla döndür (sürtünmesiz olduğundan kuvvet aktarmaz) */
        c.wh.j.configureMotorVelocity(c.t.w, 0.02); c.wh.mode = c.mode; c.wh.V = c.V; c.wh.w = c.t.w; c.wh.F = c.t.F; c.wh.kayma = c.t.kayma; }
      rb.havada = Y.havada || C.some(c => c.N <= 0);
    }
    step(dt) {
      this.useRng();
      for (const rb of this.robots) rb.runPrograms(this.time);
      for (const rb of this.robots) {
        this.updateServos(rb, dt, rb.servoCmd);
        for (const g of rb.gates) g.j.configureMotorPosition(((g.p.angOff + g.p.dir * (rb.servoCmd[g.p.servoPin] ?? 0)) * Math.PI) / 180, 1.5, 0.05);
        const velocity = rb.body.linvel();
        const air = SIM.airImpulse(rb, velocity.x, velocity.y, dt);
        rb.body.applyImpulse({ ...air, z: 0 }, true);
        this.lastik3D(rb, dt);
        if (rb.caster && rb.caster.tip === 'sarhos') { // döner (sarhoş) teker: 2B ile aynı model, şasiye yana itki olarak
          const C = rb.caster, q = rb.body.rotation(), cp = qRot(q, [C.x, C.y, 0]), t = rb.body.translation(), lv = rb.body.linvel(), av = rb.body.angvel();
          const vx = lv.x - av.z * cp[1], vy = lv.y + av.z * cp[0], sp = Math.hypot(vx, vy); if (C.phi == null) C.phi = rb.state.th;
          const hx = Math.cos(C.phi), hy = Math.sin(C.phi), vLat = -vx * hy + vy * hx; if (sp > 0.005) C.phi += Math.max(-40, Math.min(40, vLat / Math.max(0.004, C.trail))) * dt;
          const lx = -Math.sin(C.phi), ly = Math.cos(C.phi), cr = cp[0] * ly - cp[1] * lx, im = 1 / rb.mass + cr * cr / rb.inertia; const Nc = rb.mass * 9.81 * (1 - rb.loadFrac);
          const jl = Math.max(-0.6 * Nc * dt, Math.min(0.6 * Nc * dt, -vLat / im)); rb.body.applyImpulseAtPoint({ x: jl * lx, y: jl * ly, z: 0 }, { x: t.x + cp[0], y: t.y + cp[1], z: t.z + cp[2] }, true);
        }
        if (rb.calib && rb.calib.donus) { const q = rb.body.rotation(), up = qRot(q, [0, 0, 1]), av = rb.body.angvel(); const wu = av.x * up[0] + av.y * up[1] + av.z * up[2]; const dw = SIM.calibYaw(rb, wu, dt); if (dw) { const j = dw * rb.inertia; rb.body.applyTorqueImpulse({ x: up[0] * j, y: up[1] * j, z: up[2] * j }, true); } }
      }
      if (this.tekYon.size && this.evq) this.world.step(this.evq, this.hooks); else this.world.step();
      for (const rb of this.robots) this.syncRobot(rb);
      /* duvara çarpma sayacı (2B ile aynı: 0,4 sn'den sık gelenler tek çarpma); her 5 adımda bir bakılır */
      if (((this._dwN = (this._dwN || 0) + 1) % 5) === 0) { try { for (const h of this.wallColliders) { const wc = this.world.getCollider(h); this.world.contactPairsWith(wc, (o) => { const rb = this.robotByCollider.get(o.handle); if (!rb) return; let var_ = false; this.world.contactPair(wc, o, (man) => { if (man.numContacts() > 0) var_ = true; }); if (var_) { if (!rb._wallHitT || this.time - rb._wallHitT > 0.4) rb.stats.wallHits++; rb._wallHitT = this.time; } }); } } catch (e) { } }
      this.syncEggs();
      this.time += dt; this.afterStep(dt);
      for (const e of this.eggs) if (e.gone && e.body) { try { this.world.removeRigidBody(e.body); } catch (er) { } e.body = null; }
    }
    syncRobot(rb) {
      const c = rb.body, s = rb.state; const t = c.translation(), q = c.rotation(), lv = c.linvel(), av = c.angvel();
      s.x = t.x; s.y = t.y; s.z = t.z; { const yw = yawOf(q); s.th = s.th == null ? yw : s.th + Math.atan2(Math.sin(yw - s.th), Math.cos(yw - s.th)); } s.vx = lv.x; s.vy = lv.y; s.w = av.z; s.q = q;
      s.tilt = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (q.x * q.x + q.y * q.y)))) * 180 / Math.PI;
      const axle = qRot(q, [0, 1, 0]), fwd = qRot(q, [1, 0, 0]);
      for (const side of ['L', 'R']) { const ws = rb.wheelList.filter(w => w.side === side); let F = 0, rpm = 0, slip = false;
        for (const wh of ws) { wh.spin += (wh.w || 0) * this.dt; F += wh.F || 0; rpm += (wh.w || 0) * 60 / (2 * Math.PI) / ws.length; slip = slip || (wh.kayma || 0) > 0.03; }
        const wi = rb.wheelInfo[side], w0 = ws[0]; wi.V = w0.V || 0; wi.F = F; wi.slip = slip; wi.rpm = rpm; wi.mode = w0.mode; wi.spin = w0.spin;
      }
      for (const g of rb.gates) { let d = (yawOf(g.body.rotation()) - s.th) * 180 / Math.PI; d = ((d % 360) + 540) % 360 - 180; rb.servoAng[g.p.servoPin] = (d - g.p.angOff) / (g.p.dir || 1); rb.servoVel[g.p.servoPin] = 0; }
      if (s.z < -0.2) { rb.body.setTranslation({ x: s.x, y: s.y, z: 0.05 }, true); }
    }
    addEggBody(e) {
      const W = this.world, E = this.field, r = RULES.EGG_R, hh = RULES.EGG_H / 2, vol = Math.PI * r * r * RULES.EGG_H, qx90 = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
      const q = qMul(qYaw(e.phi || 0), qx90);
      const body = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(e.x, e.y, hh + 0.0005).setRotation(q).setCcdEnabled(true).setLinearDamping(0.05).setAngularDamping(0.2));
      if (e.vx || e.vy) body.setLinvel({ x: e.vx || 0, y: e.vy || 0, z: 0 }, true);
      const col = W.createCollider(fr(R.ColliderDesc.cylinder(hh, r).setDensity(E.eggMass / vol), E.muEggFloor, 0.2).setCollisionGroups(grp(G_WORLD, 0xffff)), body);
      e.body = body; e.collider = col; e.q = q; this.eggByCollider.set(col.handle, e);
    }
    placeEgg(e, x, y, vx, vy) { super.placeEgg(e, x, y, vx, vy); if (e.body) { try { this.world.removeRigidBody(e.body); } catch (er) { } e.body = null; } this.addEggBody(e); }
    syncEggs() {
      for (const e of this.eggs) {
        if (!e.body) continue; const p = e.body.translation(), v = e.body.linvel(), q = e.body.rotation();
        e.x = p.x; e.y = p.y; e.z = p.z; e.vx = v.x; e.vy = v.y; e.vz = v.z; e.q = q; const ax = qRot(q, [1, 0, 0]); e.phi = Math.atan2(ax[1], ax[0]);
        if (Math.hypot(v.x, v.y) >= 0.005) {
          let impulse = 0;
          this.world.contactPairsWith(e.collider, other => {
            const rb = this.robotByCollider.get(other.handle);
            if (!rb) return;
            this.world.contactPair(e.collider, other, manifold => {
              const normal = manifold.normal();
              if (Math.abs(normal.z) > 0.8) return;
              for (let i = 0; i < manifold.numContacts(); i++) {
                const j = manifold.contactImpulse(i);
                if (j > impulse) { impulse = j; e.toucher = rb.team; }
              }
            });
          });
        }
        if (p.z < -0.05 || p.x < -0.05 || p.y < -0.05 || p.x > RULES.FIELD + 0.05 || p.y > RULES.FIELD + 0.05) { e.body.setTranslation({ x: Math.min(RULES.FIELD - 0.03, Math.max(0.03, p.x)), y: Math.min(RULES.FIELD - 0.03, Math.max(0.03, p.y)), z: 0.02 }, true); e.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
      }
    }
    rayCast3D(rb, x, y, z, a, maxD, el = 0) { /* el: ışının eğimi (rad); n: çarpılan yüzeyin normali (sensör geliş açısı için) */
      try {
        const ce = Math.cos(el); const ray = new R.Ray({ x, y, z }, { x: Math.cos(a) * ce, y: Math.sin(a) * ce, z: Math.sin(el) }); let best = maxD, hit = null, n = null;
        this.world.intersectionsWithRay(ray, maxD, true, (h) => {
          const hd = h.collider.handle, d = toi(h); if (rb.colliders && rb.colliders.has(hd)) return true;
          if (d < best) { const e = this.eggByCollider.get(hd); const o = this.robotByCollider.get(hd); const k = e ? e : o ? { robot: o } : this.wallColliders.has(hd) ? 'duvar' : null; if (k) { best = d; hit = k; n = h.normal ? [h.normal.x, h.normal.y, h.normal.z] : null; } }
          return true;
        });
        return { d: best, hit, n };
      } catch (er) { this.rayCast3D = null; return null; }
    }
  };
}

// ===================== 3B GÖRÜNÜM (three.js) =====================
/* V4.12 görüntü: PMREM prosedürel salon ortamı, yumuşak gölgeler, paylaşılan malzemeler, birleştirilmiş robot geometrisi
   (statik parçalar ve kablolar malzeme türüne göre tek çizim), InstancedMesh yumurtalar + temas gölgeleri, şerit hareket izi,
   yumuşak kamera geçişleri. Düşük grafik: gölge haritası kapalı (yerine yumuşak leke gölgeler), piksel oranı 1, LED ışığı kapalı. */
function makeView3D(THREE, host) {
  const { RULES, Sensors } = SIM;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
  host.appendChild(renderer.domElement);
  let lowQ = false;
  const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; return t; };

  // ---- Salon: koyu lacivert (Kuzgun teması) tribünler, tavandan gelen ışık ----
  const BG = 0x0d1528;
  const scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#060a16'); gr.addColorStop(0.55, '#0b1326'); gr.addColorStop(1, '#16213d'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  scene.fog = new THREE.Fog(BG, 7, 24);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.005, 60); camera.up.set(0, 0, 1);
  { /* ortam haritası (PBR yansıma): kapalı salon, tavanda ızgara hâlinde aydınlatma panelleri, yanlarda tribün, mercan şerit */
    const env = new THREE.Scene(), B = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }), F2 = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const room = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 12), B(0x1a2238)); room.position.z = 5; env.add(room);
    const floorE = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), F2(0x3a4256)); floorE.position.z = -0.9; env.add(floorE);
    const panel = new THREE.PlaneGeometry(2.4, 0.8), pm1 = F2(0xffffff), pm2 = F2(0xfff1dc);
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const p = new THREE.Mesh(panel, (i + j) & 1 ? pm1 : pm2); p.position.set(i * 3.6, j * 3.4, 10.5); env.add(p); }
    for (const [x, y, rz] of [[0, 14.6, 0], [0, -14.6, 0], [14.6, 0, Math.PI / 2], [-14.6, 0, Math.PI / 2]]) {
      const st = new THREE.Mesh(new THREE.PlaneGeometry(22, 4), F2(0x2c3754)); st.position.set(x, y, 1.6); st.rotation.set(Math.PI / 2, rz, 0); env.add(st);
      const co = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.35), F2(0xff6f5e)); co.position.set(x * 0.99, y * 0.99, 4.2); co.rotation.set(Math.PI / 2, rz, 0); env.add(co);
    }
    try { const pg = new THREE.PMREMGenerator(renderer); scene.environment = pg.fromScene(env, 0.035).texture; pg.dispose(); } catch (e) { }
    env.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
  const hemi = new THREE.HemisphereLight(0xe4ecf7, 0x262c3c, 0.55); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e4, 1.9); sun.position.set(-0.35, 0.15, 3.7); sun.target.position.set(1.25, 1.25, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -1.75, right: 1.75, top: 1.75, bottom: -1.75, near: 1.2, far: 6.5 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.0025;
  const fill = new THREE.DirectionalLight(0xd6e2ff, 0.5); fill.position.set(3.8, 4.6, 2.6);
  const rim = new THREE.DirectionalLight(0xffd2c8, 0.35); rim.position.set(-2.5, 3.5, 1.2); /* hafif mercan arka ışık: robotların kenarları seçilsin */
  scene.add(sun, sun.target, fill, rim);
  const F = RULES.FIELD;

  // ---- Malzeme önbelleği: aynı renk/ayar tek malzeme (program ve durum değişimi azalır) ----
  const matCache = new Map();
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.75, metalness: 0.05 }, o));
  const M = (c, o = {}) => { const key = (typeof c === 'object' && c && c.isColor ? c.getHexString() : String(c)) + JSON.stringify(o); let m = matCache.get(key); if (!m) { m = std(c, o); matCache.set(key, m); } return m; };
  const matOf = kind => kind === 'metal' ? { metalness: 0.9, roughness: 0.28 } : kind === 'kaucuk' ? { roughness: 0.96, metalness: 0 } : kind === 'pcb' ? { roughness: 0.38, metalness: 0.12 } : kind === 'parlak' ? { roughness: 0.22, metalness: 0.02 } : { roughness: 0.58, metalness: 0.04 };
  // Geometri birleştirme (BufferGeometryUtils yok, elle): konum + normal (+ isteğe bağlı köşe rengi)
  const _v = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _c = new THREE.Color();
  function mergeGeos(items, withColor) {
    let nv = 0, ni = 0; for (const it of items) { const P = it.g.attributes.position; nv += P.count; ni += it.g.index ? it.g.index.count : P.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = withColor ? new Float32Array(nv * 3) : null, idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let vo = 0, io = 0;
    for (const { g, m, c } of items) {
      const P = g.attributes.position, N = g.attributes.normal; if (m) _n3.getNormalMatrix(m); if (withColor) _c.set(c);
      for (let i = 0; i < P.count; i++) { const o = (vo + i) * 3; _v.fromBufferAttribute(P, i); if (m) _v.applyMatrix4(m); pos[o] = _v.x; pos[o + 1] = _v.y; pos[o + 2] = _v.z;
        if (N) { _v.fromBufferAttribute(N, i); if (m) _v.applyMatrix3(_n3).normalize(); nor[o] = _v.x; nor[o + 1] = _v.y; nor[o + 2] = _v.z; }
        if (col) { col[o] = _c.r; col[o + 1] = _c.g; col[o + 2] = _c.b; } }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo; else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
      vo += P.count; if (it_dispose(g)) g.dispose();
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); return out;
  }
  const keepGeos = new Set(); const it_dispose = g => !keepGeos.has(g);
  const mtx = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  // yumuşak leke gölge dokusu (temas gölgesi; düşük grafikte asıl gölge bu)
  /* alphaMap yeşil kanalı okur: saydam değil, siyah zemin üzerine gri tonlu çizilir (saydam kenarda renk 0'a düşüp keskin kenar oluyordu) */
  const blobTex = canvasTex(64, 64, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, '#9a9a9a'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }, false);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: blobTex, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const glowTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });

  // ---- Saha ----
  // Yarışma masası: saha yerden ~75 cm yüksekte, yanları lacivert pano + mercan şerit; salon zemini (spor salonu parkesi, koyu)
  const TABLE_H = 0.75, WT = 0.018;
  { const floorTex = canvasTex(1024, 1024, (g, S) => { g.fillStyle = '#1a2133'; g.fillRect(0, 0, S, S);
      let sd = 777; const rnd = () => ((sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      for (let i = 0; i < 64; i++) { g.fillStyle = `rgba(255,255,255,${0.012 + rnd() * 0.02})`; g.fillRect(0, i * S / 64, S, S / 64 - 1); } /* parke şeritleri */
      g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3; g.strokeRect(S * 0.3, S * 0.3, S * 0.4, S * 0.4);
      g.strokeStyle = 'rgba(255,111,94,.45)'; g.lineWidth = 4; g.beginPath(); g.arc(S / 2, S / 2, S * 0.28, 0, Math.PI * 2); g.stroke(); });
    floorTex.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), std(0xffffff, { map: floorTex, roughness: 0.55, metalness: 0 })); ground.position.set(F / 2, F / 2, -TABLE_H); ground.receiveShadow = true; scene.add(ground);
    /* tribün basamakları: 24 kutu → tek birleştirilmiş çizim, sıralar iki lacivert tonda, ön kenarlarda mercan */
    const items = []; const box = (sx, sy, sz, x, y, z, c) => items.push({ g: new THREE.BoxGeometry(sx, sy, sz), m: mtx(x, y, z), c });
    for (let i = 0; i < 6; i++) for (const [cx, cy, sx, sy] of [[F / 2, F + 5 + i * 0.7, 16, 0.7], [F / 2, -5 - i * 0.7, 16, 0.7], [-5 - i * 0.7, F / 2, 0.7, 16], [F + 5 + i * 0.7, F / 2, 0.7, 16]]) {
      const hz = 0.45 * (i + 1); box(sx, sy, hz, cx, cy, -TABLE_H + hz / 2, i & 1 ? 0x1c2744 : 0x24315a);
      if (i === 0) box(sx > 1 ? sx : 0.04, sy > 1 ? sy : 0.04, 0.05, cx + (sx > 1 ? 0 : (cx < 0 ? 0.33 : -0.33)), cy + (sy > 1 ? 0 : (cy < 0 ? 0.33 : -0.33)), -TABLE_H + hz + 0.002, 0xff6f5e);
    }
    const stands = new THREE.Mesh(mergeGeos(items, true), std(0xffffff, { vertexColors: true, roughness: 0.8 })); stands.receiveShadow = true; scene.add(stands);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(F + 2 * WT + 0.01, F + 2 * WT + 0.01, TABLE_H - 0.004), std(0x16234f, { roughness: 0.5 })); skirt.position.set(F / 2, F / 2, -TABLE_H / 2 - 0.002); skirt.receiveShadow = true; scene.add(skirt);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(F + 2 * WT + 0.014, F + 2 * WT + 0.014, 0.014), std(0xff6f5e, { roughness: 0.45, emissive: 0xff6f5e, emissiveIntensity: 0.25 })); stripe.position.set(F / 2, F / 2, -0.06); scene.add(stripe);
    const tableShadow = new THREE.Mesh(new THREE.PlaneGeometry(F * 1.5, F * 1.5), blobMat.clone()); tableShadow.material.opacity = 0.7; tableShadow.position.set(F / 2, F / 2, -TABLE_H + 0.002); scene.add(tableShadow); }
  const fieldCanvas = document.createElement('canvas'); fieldCanvas.width = fieldCanvas.height = 1024;
  const fieldTex = new THREE.CanvasTexture(fieldCanvas); if ('colorSpace' in fieldTex) fieldTex.colorSpace = THREE.SRGBColorSpace; fieldTex.anisotropy = 8;
  /* pürüz haritası: melamin yüzeyde ince parlaklık değişimi (tavan ışıklarının yansıması hafif dalgalı görünür) */
  const roughTex = canvasTex(256, 256, (g, S) => { const id = g.createImageData(S, S), d = id.data; let sd = 4242; const rnd = () => ((sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < d.length; i += 4) { const v = 150 + rnd() * 40; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } g.putImageData(id, 0, 0);
    for (let i = 0; i < 40; i++) { const x = rnd() * S, y = rnd() * S, r = 8 + rnd() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rnd() < 0.5 ? '230,230,230' : '110,110,110'},.35)`); gr.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }, false);
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping; roughTex.repeat.set(5, 5);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(F, F), std(0xffffff, { map: fieldTex, roughnessMap: roughTex, roughness: 0.82, metalness: 0 })); /* beyaz sunta (melamin kaplı, yarı parlak) */ field.position.set(F / 2, F / 2, 0); field.receiveShadow = true; scene.add(field);
  { /* 8 cm beyaz duvarlar: 4 kutu → tek çizim; üst kenarda ince pah hissi için hafif koyu alt şerit (duvar dibi gölgesi) */
    const items = [];
    for (const [cx, cy, sx, sy] of [[-WT / 2, F / 2, WT, F + 2 * WT], [F + WT / 2, F / 2, WT, F + 2 * WT], [F / 2, -WT / 2, F, WT], [F / 2, F + WT / 2, F, WT]]) items.push({ g: new THREE.BoxGeometry(sx, sy, RULES.WALL_H), m: mtx(cx, cy, RULES.WALL_H / 2) });
    const walls = new THREE.Mesh(mergeGeos(items), std(0xf7f7f4, { roughness: 0.38 })); walls.castShadow = walls.receiveShadow = true; scene.add(walls);
    const aoItems = []; const A = 0.05; for (const [cx, cy, sx, sy] of [[A / 2, F / 2, A, F], [F - A / 2, F / 2, A, F], [F / 2, A / 2, F, A], [F / 2, F - A / 2, F, A]]) aoItems.push({ g: new THREE.PlaneGeometry(sx, sy), m: mtx(cx, cy, 0.0004) });
    const aoTex = canvasTex(64, 4, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
    /* duvar dibi temas karartması (ortam kapanması taklidi): kenara doğru koyulaşan şerit */
    const aoGeo = mergeGeos(aoItems); const uv = new Float32Array(aoGeo.attributes.position.count * 2);
    for (let i = 0; i < aoGeo.attributes.position.count; i++) { const x = aoGeo.attributes.position.getX(i), y = aoGeo.attributes.position.getY(i); const dEdge = Math.min(x, y, F - x, F - y); uv[i * 2] = Math.min(1, dEdge / A); uv[i * 2 + 1] = 0.5; }
    aoGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const ao = new THREE.Mesh(aoGeo, new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: aoTex, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); scene.add(ao); }
  let fieldColorsKey = '';
  function paintField(col, zones) {
    const key = JSON.stringify([col, zones, !!(view && view.grid)]); if (key === fieldColorsKey) return; fieldColorsKey = key;
    const g = fieldCanvas.getContext('2d'), S = 1024;
    g.fillStyle = col.zemin; g.fillRect(0, 0, S, S);
    // sunta dokusu: çok hafif gren, birkaç belirsiz leke/kir izi ve iki levhanın birleşim çizgisi (gerçek sahada ortada ek yeri var)
    let sd = 12345; const rnd = () => ((sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 26; i++) { const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 90, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(90,80,70,${0.018 + rnd() * 0.025})`); gr.addColorStop(1, 'rgba(90,80,70,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 70; i++) { /* tekerlek sürtünme izleri: çok soluk kısa yaylar */ const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 120, a = rnd() * 6.28; g.strokeStyle = `rgba(40,40,40,${0.012 + rnd() * 0.02})`; g.lineWidth = 2 + rnd() * 5; g.beginPath(); g.arc(x, y, r, a, a + 0.3 + rnd() * 0.6); g.stroke(); }
    const id = g.getImageData(0, 0, S, S), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 5; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(id, 0, 0);
    g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.stroke();
    if (view && view.grid) { g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 2; for (let i = 1; i < 10; i++) { const v = i * S / 10; g.beginPath(); g.moveTo(v, 0); g.lineTo(v, S); g.moveTo(0, v); g.lineTo(S, v); g.stroke(); } }
    const k = S / F; for (const z of zones || []) { const x = z.x0 * k, y = S - z.y1 * k, w = (z.x1 - z.x0) * k, h = (z.y1 - z.y0) * k; g.fillStyle = z.kind === 'red' ? col.kirmizi : z.kind === 'blue' ? col.mavi : col.yesil; g.fillRect(x, y, w, h);
      /* boyalı alanda hafif aşınma ve kenarda ince koyu çizgi (vinil/boya kenarı) */ for (let i = 0; i < 10; i++) { const r = 20 + rnd() * 50, cx = x + rnd() * w, cy = y + rnd() * h, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(255,255,255,.035)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(Math.max(x, cx - r), Math.max(y, cy - r), Math.min(x + w, cx + r) - Math.max(x, cx - r), Math.min(y + h, cy + r) - Math.max(y, cy - r)); }
      g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5); }
    fieldTex.needsUpdate = true;
  }

  // ---- Yumurtalar: tür başına bir InstancedMesh (40 yumurta → 3-4 çizim), altta temas gölgesi ----
  // yumurta: kenarları hafif yuvarlatılmış boyalı plastik silindir (çap 4 cm, yükseklik 2 cm)
  const eggGeo = (() => { const r = RULES.EGG_R, hh = RULES.EGG_H / 2, b = 0.0025, pts = [new THREE.Vector2(0, -hh)];
    for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, -hh + b + Math.sin(a) * b)); }
    for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(r - b + Math.cos(a) * b, hh - b + Math.sin(a) * b)); }
    pts.push(new THREE.Vector2(0, hh)); const g = new THREE.LatheGeometry(pts, 36); g.computeVertexNormals(); return g; })();
  keepGeos.add(eggGeo);
  let eggSets = [], eggMap = [], eggBlobs = null; const eggDummy = new THREE.Object3D(), zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  function buildEggs(sim) {
    for (const s of eggSets) { scene.remove(s.mesh); s.mesh.dispose(); if (s.geo !== eggGeo) s.geo.dispose(); } eggSets = []; eggMap = [];
    if (eggBlobs) { scene.remove(eggBlobs); eggBlobs.dispose(); eggBlobs = null; }
    const col = sim.field.colors; const byKind = {};
    sim.eggs.forEach((e, i) => { (byKind[e.kind] = byKind[e.kind] || []).push(i); });
    for (const kind in byKind) {
      let geo = eggGeo, mat;
      const plastic = { roughness: 0.42, metalness: 0 };
      if (kind === 'penalty') { /* ceza yumurtası: üst yarısı kırmızı, alt yarısı mavi (köşe rengiyle) */
        geo = eggGeo.clone(); const P = geo.attributes.position, c = new Float32Array(P.count * 3), cr = new THREE.Color(col.kirmizi), cb = new THREE.Color(col.mavi);
        for (let i = 0; i < P.count; i++) { const cc = P.getY(i) >= 0 ? cr : cb; c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
        mat = M(0xffffff, Object.assign({ vertexColors: true }, plastic));
      } else mat = M(kind === 'red' ? col.kirmizi : kind === 'blue' ? col.mavi : (col.yesil || '#2f8f46'), plastic);
      const list = byKind[kind], mesh = new THREE.InstancedMesh(geo, mat, list.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh); eggSets.push({ mesh, geo });
      list.forEach((ei, k) => { eggMap[ei] = { mesh, k }; });
    }
    eggBlobs = new THREE.InstancedMesh(blobGeo, eggBlobMat, Math.max(1, sim.eggs.length)); eggBlobs.frustumCulled = false; eggBlobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); eggBlobs.renderOrder = 1; scene.add(eggBlobs);
  }
  const blobGeo = new THREE.PlaneGeometry(1, 1); keepGeos.add(blobGeo);
  const eggBlobMat = blobMat.clone(); eggBlobMat.opacity = 0.42;
  const qx90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const tmpQ = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);

  // ---- Robotlar ----
  const robotViews = new Map();
  const labelTex = (txt, bg) => canvasTex(256, 128, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 256, 128); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 122);
    g.fillStyle = '#fff'; g.font = '600 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = txt.split(' '); if (words.length > 1 && txt.length > 10) { g.fillText(words.slice(0, Math.ceil(words.length / 2)).join(' '), 128, 44); g.fillText(words.slice(Math.ceil(words.length / 2)).join(' '), 128, 86); } else g.fillText(txt, 128, 64); });
  function partGeo(p) {
    const h = Math.max(0.002, p.z1 - p.z0); let geo;
    if (p.shape === 'silindir') {
      /* eksen x/y: yatay silindir (pil, motor, MZ80 göz); yarıçap yüksekliğin yarısı, boyu uzunluk/genişlik */
      if (p.axis === 'x') { geo = new THREE.CylinderGeometry(h / 2, h / 2, p.hx * 2, 20); geo.rotateZ(Math.PI / 2); }
      else if (p.axis === 'y') geo = new THREE.CylinderGeometry(h / 2, h / 2, p.hy * 2, 20);
      else { geo = new THREE.CylinderGeometry(p.hx, p.hx, h, 24); geo.rotateX(Math.PI / 2); }
    } else geo = new THREE.BoxGeometry(p.hx * 2, p.hy * 2, h);
    return geo;
  }
  function buildRobot(rb) {
    const v = { group: new THREE.Group(), parts: [], wheels: {}, wires: [], led: null, ledLight: null, stl: null, tireMats: [] };
    const robot = v.group; scene.add(robot); const wr = rb.wheelR;
    const hideBoxes = rb.model3d && rb.model3d.kutulari_gizle;
    // statik parçalar malzeme türüne göre tek geometride (köşe rengiyle); servo kolları ayrı (her karede döner)
    const groups = new Map(); let ext = [0.02, 0.02, -0.02, -0.02];
    for (const p of rb.parts.concat(rb.visualParts || [])) {
      if (p.auto) continue;
      const visible = !hideBoxes || p.servoPin != null; if (!visible) continue;
      const transparent = /şeffaf|seffaf|pleksi|akrilik/i.test(p.name);
      const cls = transparent ? 'seffaf' : (p.solid || p.gorsel ? 'opak' : 'yari');
      const kind = p.mat || '';
      const opt = cls === 'seffaf' ? { transparent: true, opacity: 0.5, roughness: 0.12, metalness: 0 } : cls === 'yari' ? Object.assign({ transparent: true, opacity: 0.85 }, matOf(kind)) : matOf(kind);
      if (kind === 'led' && cls !== 'seffaf') Object.assign(opt, { emissive: p.color, emissiveIntensity: 1.1, roughness: 0.3 });
      if (!p.gorsel || p.z0 < 0.03) ext = [Math.min(ext[0], p.x - p.hx), Math.min(ext[1], p.y - p.hy), Math.max(ext[2], p.x + p.hx), Math.max(ext[3], p.y + p.hy)];
      if (p.servoPin != null && p.pivot) { const m = new THREE.Mesh(partGeo(p), M(p.color, opt)); m.castShadow = m.receiveShadow = true; m.userData = { p, zc: (p.z0 + p.z1) / 2 - wr }; robot.add(m); v.parts.push(m); continue; }
      const key = cls + '|' + kind + (kind === 'led' ? '|' + p.color : ''); if (!groups.has(key)) groups.set(key, { opt, items: [] });
      groups.get(key).items.push({ g: partGeo(p), m: mtx(p.x, p.y, (p.z0 + p.z1) / 2 - wr, 0, 0, p.ang || 0), c: p.color });
    }
    for (const { opt, items } of groups.values()) {
      const vc = !opt.emissive; const m = new THREE.Mesh(mergeGeos(items, vc), M(vc ? 0xffffff : items[0].c, vc ? Object.assign({ vertexColors: true }, opt) : opt));
      m.castShadow = !opt.transparent || opt.opacity > 0.7; m.receiveShadow = true; robot.add(m);
    }
    v.ext = ext;
    if (rb.model3d && rb.model3d.pos) {
      const md = rb.model3d, roles = md.roller || {}; const list = md.objects && md.objects.length ? md.objects : [{ name: 'model', pos: md.pos, color: null }];
      v.stl = [];
      for (const o of list) { const role = roles[o.name]; if (role === 'yoksay' || role === 'teker' || role === 'sarhos') continue;
        const g = new THREE.BufferGeometry(); const pos = new Float32Array(o.pos); for (let i = 2; i < pos.length; i += 3) pos[i] -= wr;
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
        const col = o.color || (role === 'kart' ? (/arduino|uno|nano|mega/i.test(o.name) ? '#0e7490' : '#b91c1c') : role === 'teker' ? '#1f2937' : role && role.startsWith('sensor') ? '#1d4ed8' : role === 'stop' ? '#dc2626' : md.renk || '#9aa5b1');
        const m = new THREE.Mesh(g, M(col, { roughness: 0.55, metalness: 0.05, transparent: !!md.seffaf, opacity: md.seffaf ? 0.45 : 1, side: THREE.DoubleSide }));
        m.castShadow = m.receiveShadow = true; robot.add(m); v.stl.push(m); }
    }
    if ((rb.cables || []).length) { /* jumper kablolar: noktalardan geçen yumuşak boru; hepsi tek çizim (köşe rengi), hafif parlak PVC */
      const items = rb.cables.map(k => ({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(k.pts.map(q => new THREE.Vector3(q[0], q[1], q[2] - wr))), Math.max(10, k.pts.length * 6), Math.max(0.0005, k.r), 5, false), c: k.color }));
      const m = new THREE.Mesh(mergeGeos(items, true), M(0xffffff, { vertexColors: true, roughness: 0.35, metalness: 0 })); m.castShadow = true; robot.add(m); }
    // tekerler: lastik + dişler tek geometri (köşe rengi; kayınca kırmızı parlar), jant + kol boşlukları tek geometri; geometri tekerler arasında paylaşılır
    v.wheelG = [];
    const WL = rb.wheelLook || {}; const tireC = WL.lastik ? new THREE.Color(WL.lastik) : new THREE.Color(0x1b1c1f), treadC = WL.lastik ? new THREE.Color(WL.lastik).multiplyScalar(0.8) : new THREE.Color(0x111214);
    const tItems = [{ g: new THREE.CylinderGeometry(wr, wr, rb.wheelW, 40, 1), c: tireC }];
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; tItems.push({ g: new THREE.BoxGeometry(wr * 0.16, rb.wheelW * 0.92, 0.0016), m: mtx(Math.cos(a) * (wr + 0.0006), 0, Math.sin(a) * (wr + 0.0006), 0, -a + Math.PI / 2, 0), c: treadC }); } // diş deseni
    const tireGeo = mergeGeos(tItems, true); keepGeos.add(tireGeo); v.geos = [tireGeo];
    let hubGeo, hubMat, capGeo = null;
    if (WL.jant) { /* 6 kollu 3B baskı jant: kolların arası koyu boşluk, ortada metal göbek */
      const hItems = [{ g: new THREE.CylinderGeometry(wr * 0.8, wr * 0.8, rb.wheelW * 1.03, 32), c: new THREE.Color(WL.jant) }];
      for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * Math.PI * 2; hItems.push({ g: new THREE.BoxGeometry(wr * 0.34, rb.wheelW * 1.06, wr * 0.2), m: mtx(Math.cos(a) * wr * 0.5, 0, Math.sin(a) * wr * 0.5, 0, -a, 0), c: 0x2a2d33 }); }
      hubGeo = mergeGeos(hItems, true); hubMat = M(0xffffff, { vertexColors: true, roughness: 0.55 }); capGeo = new THREE.CylinderGeometry(wr * 0.16, wr * 0.16, rb.wheelW * 1.1, 16);
    } else { hubGeo = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, rb.wheelW * 1.04, 6); hubMat = M(0xf5c518, { roughness: 0.5 }); }
    keepGeos.add(hubGeo); v.geos.push(hubGeo); if (capGeo) { keepGeos.add(capGeo); v.geos.push(capGeo); }
    for (const ax of (rb.axles || [rb.wheelX])) for (const side of ['L', 'R']) {
      const g = new THREE.Group(); const tm = std(0xffffff, { vertexColors: true, roughness: 0.92, metalness: 0 }); v.tireMats.push(tm);
      const tire = new THREE.Mesh(tireGeo, tm); tire.castShadow = true; const hub = new THREE.Mesh(hubGeo, hubMat); hub.castShadow = true; g.add(tire, hub);
      if (capGeo) g.add(new THREE.Mesh(capGeo, M(0xc8ccd2, { metalness: 0.9, roughness: 0.25 })));
      robot.add(g); if (!v.wheels[side]) v.wheels[side] = g; v.wheelG.push({ g, side, ax, tm });
    }
    if (rb.caster) { const c = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.004, rb.caster.r), 16, 12), M(0xc0c4cc, { metalness: 0.9, roughness: 0.22 })); c.position.set(rb.caster.x, rb.caster.y, Math.max(0.004, rb.caster.r) - wr); c.castShadow = true; robot.add(c); }
    for (const c of (rb.detail ? [] : rb.circuit)) {
      const side = M(c.color, { roughness: 0.45, metalness: 0.1 }); const mats = [side, side, side, side, std(0xffffff, { map: labelTex(c.name, c.color), roughness: 0.45 }), side];
      const m = new THREE.Mesh(new THREE.BoxGeometry(c.hx * 2, c.hy * 2, c.h), mats); m.position.set(c.x, c.y, c.z + c.h / 2 - wr); m.castShadow = true; robot.add(m);
      c._top = [c.x, c.y, c.z + c.h - wr];
    }
    if (rb.detail) for (const c of rb.circuit) c._top = [c.x, c.y, c.z + c.h - wr];
    for (const s of rb.sensors) {
      if (s.type === 'BUTON' || rb.detail) continue;
      const g = new THREE.Group(); g.position.set(s.x, s.y, s.z - wr); g.rotation.z = s.ang;
      if (s.type === 'HC-SR04') { const b = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.045, 0.02), M(0x1d4ed8, { roughness: 0.4, metalness: 0.1 })); b.position.x = -0.006; g.add(b);
        for (const yy of [-0.013, 0.013]) { const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 18), M(0xd1d5db, { metalness: 0.8, roughness: 0.3 })); eye.rotation.z = Math.PI / 2; eye.position.set(0.005, yy, 0); g.add(eye); } }
      else if (s.type === 'TCS3200') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.028, 0.028), M(0x1e3a8a, { roughness: 0.4 }))); const led = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.01, 0.01), M(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.9 })); led.position.x = 0.003; g.add(led); }
      else { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.006), M(s.type === 'TCRT5000' ? 0x6d28d9 : 0x0f766e, { roughness: 0.4 }))); const ir = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.006, 10), M(0x111111, { roughness: 0.3 })); ir.rotation.z = Math.PI / 2; ir.position.x = 0.006; g.add(ir); }
      g.traverse(o => { if (o.isMesh) o.castShadow = true; }); robot.add(g);
    }
    if (rb.stop && !rb.detail) { const st = new THREE.Group(); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 20), M(0xf5c518, { roughness: 0.5 })); base.rotation.x = Math.PI / 2; base.position.z = 0.01; const cap = new THREE.Mesh(new THREE.SphereGeometry(0.018, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0xdc2626, { roughness: 0.3 })); cap.rotation.x = Math.PI / 2; cap.position.z = 0.02; st.add(base, cap); st.position.set(rb.stop.x, rb.stop.y, rb.stop.z - wr); st.traverse(o => { if (o.isMesh) o.castShadow = true; }); robot.add(st); }
    if (rb.led) {
      const L = rb.led; const lm = std(0x333333, { emissive: 0x000000, roughness: 0.3 }); let size = 0.05;
      if (L.n > 0) { /* NeoPixel şerit: koyu taşıyıcı + tek tek LED'ler (hepsi tek geometri, aynı malzeme; renk birlikte değişir) */
        const horiz = L.lx >= L.ly; const strip = new THREE.Mesh(new THREE.BoxGeometry(L.lx, L.ly, 0.0015), M(0x15171a, { roughness: 0.6 })); strip.position.set(L.x, L.y, L.z - wr); robot.add(strip);
        const items = []; for (let i = 0; i < L.n; i++) { const t = (i + 0.5) / L.n - 0.5; items.push({ g: new THREE.BoxGeometry(0.005, 0.005, 0.0016), m: mtx(L.x + (horiz ? t * L.lx : 0), L.y + (horiz ? 0 : t * L.ly), L.z - wr + 0.0015) }); }
        v.led = new THREE.Mesh(mergeGeos(items), lm); robot.add(v.led); size = Math.max(L.lx, L.ly);
      } else { v.led = new THREE.Mesh(new THREE.BoxGeometry(L.lx || 0.05, L.ly || 0.012, 0.008), lm); v.led.position.set(L.x, L.y, L.z - wr); robot.add(v.led); size = Math.max(L.lx || 0.05, L.ly || 0.012); }
      v.ledPos = new THREE.Vector3(L.x, L.y, L.z - wr + 0.006);
      v.ledLight = new THREE.PointLight(0xff0000, 0, 0.18, 2); v.ledLight.position.copy(v.ledPos); v.ledLight.position.z += 0.014; v.ledLight.visible = !lowQ; robot.add(v.ledLight);
      /* LED parıltısı: toplamalı karışımlı yumuşak hale (yanarken) */
      v.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff0000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.85 })); v.glow.scale.set(size * 1.8 + 0.03, size * 1.8 + 0.03, 1); v.glow.position.copy(v.ledPos); v.glow.visible = false; robot.add(v.glow);
    }
    const ard = rb.circuit.find(c => /arduino|uno|nano|mega/i.test(c.name)) || rb.circuit[0];
    const drv = rb.circuit.find(c => /l298|l293|tb6612|l9110|drv|bts|sürücü|surucu|driver/i.test(c.name));
    if (ard) {
      const add = (to, pin) => { const from = ard._top; const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, Math.max(from[2], to[2]) + 0.025];
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...from), new THREE.Vector3(...mid), new THREE.Vector3(...to));
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(14)), new THREE.LineBasicMaterial({ color: 0x94a3b8 })); line.userData.pin = pin; line.visible = false; robot.add(line); v.wires.push(line); };
      for (const s of rb.sensors) for (const k of ['pin', 'dpin', 'trig', 'echo', 's0', 's1', 's2', 's3', 'out']) if (s[k] != null) add([s.x, s.y, s.z - wr + 0.01], s[k]);
      for (const p of rb.parts) if (p.servoPin != null && p.pivot) add([p.pivot[0], p.pivot[1], p.z1 - wr], p.servoPin);
      if (rb.led) for (const k of ['r', 'b', 'pin']) if (rb.led[k] != null) add([rb.led.x, rb.led.y, rb.led.z - wr], rb.led[k]);
      if (drv) for (const k of ['L', 'R']) for (const val of Object.values(rb.driver[k])) if (val != null) add(drv._top, val);
    }
    { /* takım rozeti: iki robot aynı renkteyken hangisinin hangi köşe olduğu anlaşılsın diye robotun üstünde, kameraya dönük */
      const kir = rb.team === 'red';
      const tx = canvasTex(64, 64, (g) => { g.fillStyle = kir ? '#c1121c' : '#25356b'; g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
        g.fillStyle = '#fff'; g.font = 'bold 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kir ? 'K' : 'M', 32, 34); });
      v.badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true, sizeAttenuation: false })); v.badge.scale.set(0.045, 0.045, 1); v.badge.renderOrder = 10;
      v.badgeZ = Math.max(0.08, ...rb.parts.concat(rb.visualParts || []).map(q => q.z1 || 0)) + 0.05; scene.add(v.badge); }
    { /* robotun altında yumuşak temas gölgesi (düşük grafikte asıl gölge) */
      v.blob = new THREE.Mesh(blobGeo, robotBlobMat); v.blob.renderOrder = 1; v.blobC = [(ext[0] + ext[2]) / 2, (ext[1] + ext[3]) / 2]; v.blob.scale.set((ext[2] - ext[0]) * 1.5, (Math.max(ext[3] - ext[1], rb.track + rb.wheelW)) * 1.5, 1); scene.add(v.blob); }
    robotViews.set(rb, v);
  }
  const robotBlobMat = blobMat.clone(); robotBlobMat.opacity = 0.45;
  function clearRobots() {
    for (const v of robotViews.values()) {
      scene.remove(v.group); scene.remove(v.blob); if (v.badge) { scene.remove(v.badge); v.badge.material.map.dispose(); v.badge.material.dispose(); }
      if (v.glow) v.glow.material.dispose(); for (const m of v.tireMats) m.dispose();
      for (const g of v.geos || []) keepGeos.delete(g);
      v.group.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.material && !Array.isArray(o.material) && o.material.isLineBasicMaterial) o.material.dispose(); if (Array.isArray(o.material)) o.material.forEach(mm => { if (mm.map) { mm.map.dispose(); mm.dispose(); } }); if (o.material && o.material.emissive && o.material === (v.led && v.led.material)) o.material.dispose(); });
    }
    robotViews.clear();
  }

  // ---- Işınlar ve iz ----
  const rayGeo = new THREE.BufferGeometry(); rayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600), 3)); rayGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(600), 3));
  const rays = new THREE.LineSegments(rayGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 })); rays.frustumCulled = false; scene.add(rays);
  /* hareket izi: zemine yapışık 1 cm genişliğinde şerit, eski kısımlar soluklaşır (köşe rengi + alfa) */
  const TRAIL_N = 1200;
  const trailIdx = (() => { const a = new Uint16Array((TRAIL_N - 1) * 6); for (let i = 0; i < TRAIL_N - 1; i++) { const o = i * 6, v0 = i * 2; a.set([v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2], o); } return new THREE.BufferAttribute(a, 1); })();
  const trails = [0, 1].map(() => { const g = new THREE.BufferGeometry(); const buf = new Float32Array(TRAIL_N * 2 * 3), cb = new Float32Array(TRAIL_N * 2 * 4);
    g.setAttribute('position', new THREE.BufferAttribute(buf, 3)); g.setAttribute('color', new THREE.BufferAttribute(cb, 4)); g.setIndex(trailIdx);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.color.setUsage(THREE.DynamicDrawUsage);
    const l = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); l.frustumCulled = false; l.renderOrder = 2; l.visible = false; scene.add(l); return { g, buf, cb, l, n: -1, len: -1 }; });
  const trailCol = new THREE.Color();
  function updateTrail(T, tr, team) {
    const total = tr.length, lastP = tr[total - 1]; if (T.len === total && T.lastP === lastP && T.team === team) return; T.len = total; T.lastP = lastP; T.team = team;
    const step = Math.max(1, Math.ceil(total / TRAIL_N)), pts = []; for (let i = total % step; i < total; i += step) pts.push(tr[i]); if (total && pts[pts.length - 1] !== tr[total - 1]) pts.push(tr[total - 1]);
    while (pts.length > TRAIL_N) pts.shift();
    const n = pts.length, W = 0.005; trailCol.setHex(team === 'red' ? 0xff6f5e : 0x3b82f6);
    for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const p = pts[i], o = i * 6; T.buf[o] = p[0] - dy * W; T.buf[o + 1] = p[1] + dx * W; T.buf[o + 2] = 0.0012; T.buf[o + 3] = p[0] + dy * W; T.buf[o + 4] = p[1] - dx * W; T.buf[o + 5] = 0.0012;
      const al = 0.12 + 0.7 * Math.pow(i / Math.max(1, n - 1), 1.5), c = i * 8; T.cb[c] = T.cb[c + 4] = trailCol.r; T.cb[c + 1] = T.cb[c + 5] = trailCol.g; T.cb[c + 2] = T.cb[c + 6] = trailCol.b; T.cb[c + 3] = T.cb[c + 7] = al; }
    T.g.setDrawRange(0, Math.max(0, n - 1) * 6); T.g.attributes.position.needsUpdate = true; T.g.attributes.color.needsUpdate = true; T.n = n;
  }

  // ---- Kamera kontrolü (dokunmatik + fare) ----
  const cam = { target: new THREE.Vector3(F / 2, F / 2, 0), dist: 3.3, az: -Math.PI / 2, pol: 0.75, mode: 'serbest', goal: null };
  const ptrs = new Map(); let last = null;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => { if (view.onPick && view.onPick(e)) return; cam.goal = null; el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); last = null; });
  el.addEventListener('pointerup', e => { ptrs.delete(e.pointerId); last = null; });
  el.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); last = null; });
  el.addEventListener('pointermove', e => {
    if (view.onDrag && view.onDrag(e)) return;
    if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId); const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      if (p.b === 2 || e.shiftKey) pan(dx, dy); else { if (cam.mode === 'takip') cam.followOff = (cam.followOff || 0) - dx * 0.008; else cam.az -= dx * 0.008; cam.pol = Math.min(1.45, Math.max(0.02, cam.pol - dy * 0.006)); }
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (last) { cam.dist = Math.min(8, Math.max(0.12, cam.dist * last.d / d)); pan(cx - last.cx, cy - last.cy); } last = { d, cx, cy };
    }
  });
  el.addEventListener('wheel', e => { e.preventDefault(); cam.goal = null; cam.dist = Math.min(8, Math.max(0.12, cam.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  el.addEventListener('contextmenu', e => e.preventDefault());
  function pan(dx, dy) {
    if (cam.mode === 'takip') return; const k = cam.dist * 0.0012;
    const rx = Math.cos(cam.az + Math.PI / 2), ry = Math.sin(cam.az + Math.PI / 2); const fx = Math.cos(cam.az), fy = Math.sin(cam.az);
    cam.target.x += (-dx * rx + dy * -fx) * k * -1; cam.target.y += (-dx * ry + dy * -fy) * k * -1;
  }
  /* sahayı (yarıçap R) ekrana sığdıran uzaklık: dikey ve yatay görüş açısının dar olanına göre (telefon dikeyde de saha kesilmesin) */
  const fitDist = R => { const vf = camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * camera.aspect); return R / Math.sin(Math.min(vf, hf)); };
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  let curSim = null; const colTmp = new THREE.Color(); let lastT = 0, firstMode = true;
  const view = {
    renderer, camera, cam, onPick: null, onDrag: null, _dbg: () => ({ px: Array.from(fieldCanvas.getContext('2d').getImageData(512, 512, 1, 1).data), field: field.visible, fz: field.position.z, mat: field.material.color.getHexString() }),
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, programs: (renderer.info.programs || []).length, low: lowQ }),
    setSim(sim) { curSim = sim; paintField(sim.field.colors, sim.zones); buildEggs(sim); clearRobots(); for (const rb of sim.robots) buildRobot(rb); for (const T of trails) T.len = -1; },
    focus: null,
    setMode(m) {
      cam.mode = m; let g = null;
      if (m === 'ustten') g = { t: [F / 2, F / 2, 0], dist: fitDist(1.36), pol: 0.02, az: -Math.PI / 2 };
      if (m === 'serbest') g = { t: [F / 2, F / 2, 0], dist: fitDist(1.42), pol: 0.78, az: -Math.PI / 2 };
      if (m === 'seyirci') g = { t: [F / 2, F / 2 + 0.06, -0.04], dist: fitDist(camera.aspect < 1.15 ? 1.52 : 1.4), pol: 1.0, az: -Math.PI / 2 - 0.32 }; // masanın yanında ayakta duran seyircinin gözü (≈1,6 m)
      if (m === 'takip') { cam.dist = 0.75; cam.pol = 1.0; cam.followOff = 0; cam._init = false; }
      cam.goal = g;
      if (g && firstMode) { cam.target.set(...g.t); cam.dist = g.dist; cam.pol = g.pol; cam.az = g.az; cam.goal = null; } firstMode = false;
    },
    setQuality(q) { const lo = q === 'dusuk'; lowQ = lo; renderer.setPixelRatio(lo ? 1 : Math.min(2, window.devicePixelRatio || 1)); renderer.shadowMap.enabled = !lo; sun.castShadow = !lo;
      robotBlobMat.opacity = lo ? 0.6 : 0.45; eggBlobMat.opacity = lo ? 0.55 : 0.42; for (const v of robotViews.values()) if (v.ledLight) v.ledLight.visible = !lo;
      scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(mm => { mm.needsUpdate = true; }); } }); this.resize(); },
    resize() { const r = host.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); },
    // ekran → saha düzlemi (z=0)
    pick(e) {
      const r = el.getBoundingClientRect(); const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera); const t = -rc.ray.origin.z / rc.ray.direction.z; if (!(t > 0)) return null;
      return [rc.ray.origin.x + rc.ray.direction.x * t, rc.ray.origin.y + rc.ray.direction.y * t];
    },
    render(opts) {
      const sim = curSim; if (!sim) return; const pos = rayGeo.attributes.position.array, col = rayGeo.attributes.color.array; let n = 0;
      const now = performance.now(), dt = Math.min(0.1, Math.max(1 / 60, (now - (lastT || now)) / 1000)); lastT = now;
      const seg = (x1, y1, z1, x2, y2, z2, c) => { if (n >= 198) return; colTmp.setHex(c); pos.set([x1, y1, z1, x2, y2, z2], n * 6); col.set([colTmp.r, colTmp.g, colTmp.b, colTmp.r, colTmp.g, colTmp.b], n * 6); n++; };
      sim.robots.forEach((rb, ri) => {
        const v = robotViews.get(rb); if (!v) return; const robot = v.group; const s = rb.state;
        robot.position.set(s.x, s.y, s.z ?? rb.wheelR); if (v.badge) { v.badge.position.set(s.x, s.y, v.badgeZ); v.badge.visible = opts.rozet !== false; }
        if (s.q) robot.quaternion.set(s.q.x, s.q.y, s.q.z, s.q.w); else robot.quaternion.setFromAxisAngle(zAxis, s.th);
        { const c = Math.cos(s.th), sn = Math.sin(s.th), bx = v.blobC[0], by = v.blobC[1]; const lift = Math.max(0, (s.z ?? rb.wheelR) - rb.wheelR);
          v.blob.position.set(s.x + c * bx - sn * by, s.y + sn * bx + c * by, 0.0008); v.blob.rotation.set(0, 0, s.th); v.blob.visible = lift < 0.05; }
        for (const m of v.parts) { const pp = rb.partPose(m.userData.p); m.position.set(pp.cx, pp.cy, m.userData.zc); m.rotation.set(0, 0, pp.a); }
        for (const { g, side, ax, tm } of v.wheelG) { const sy = side === 'L' ? 1 : -1, wi = rb.wheelInfo[side]; g.position.set(ax, sy * rb.track / 2, 0); g.rotation.set(0, wi.spin || 0, 0); tm.emissive.setHex(opts.rays && wi.slip ? 0x7f1010 : 0x000000); }
        if (v.led) { const c = rb.ledColor(); const hex = c === 'red' ? 0xff2a2a : c === 'blue' ? 0x2f6bff : c === 'mor' ? 0xb84bff : 0x000000; v.led.material.emissive.setHex(hex); v.led.material.emissiveIntensity = c ? 2.4 : 0;
          if (v.ledLight) { v.ledLight.color.setHex(hex || 0xffffff); v.ledLight.intensity = c ? 0.012 : 0; } if (v.glow) { v.glow.visible = !!c; if (c) v.glow.material.color.setHex(hex); } }
        for (const l of v.wires) { l.visible = !!opts.circuit; if (!opts.circuit) continue; const k = l.userData.pin; const pw = rb.duty(k), on = pw > 0; const sv = rb.servoTarget(k) != null; l.material.color.setHex(sv || (pw > 0 && pw < 1) ? 0xf59e0b : on ? 0xef4444 : 0x94a3b8); }
        if (opts.rays) for (const s2 of rb.sensors) {
          const w = rb.sensorWorld(s2);
          if (s2.type === 'HC-SR04') { const d = Sensors.ultrasonic(sim, rb, s2); const L = d == null ? 1.2 : d; for (const da of [-0.26, 0, 0.26]) seg(w.x, w.y, w.z, w.x + Math.cos(w.a + da) * L, w.y + Math.sin(w.a + da) * L, w.z, d == null ? 0x4c7dff : 0x16a34a); }
          else if (s2.type === 'IR_ENGEL' || s2.type === 'MZ80' || s2.type === 'SHARP_IR') { const hit = s2.type !== 'SHARP_IR' && Sensors.irObstacle(sim, rb, s2); const L = s2.type !== 'SHARP_IR' ? s2.range : 0.8; seg(w.x, w.y, w.z, w.x + Math.cos(w.a) * L, w.y + Math.sin(w.a) * L, w.z, hit ? 0xff3b3b : 0xf3a3a3); }
        }
        const T = trails[ri]; if (T) { const tr = rb.trail || []; T.l.visible = !!opts.trail && tr.length > 1; if (T.l.visible) updateTrail(T, tr, rb.team); }
      });
      for (let i = sim.robots.length; i < trails.length; i++) trails[i].l.visible = false;
      rayGeo.setDrawRange(0, n * 2); rayGeo.attributes.position.needsUpdate = true; rayGeo.attributes.color.needsUpdate = true;
      { const hh = RULES.EGG_H / 2, bs = RULES.EGG_R * 2.5; let bi = 0;
        sim.eggs.forEach((e, i) => { const em = eggMap[i]; if (!em) return; const hid = e._hidden !== undefined ? e._hidden : e.gone;
          if (hid) { em.mesh.setMatrixAt(em.k, zeroM); return; }
          const z = e.z !== undefined ? e.z : hh; eggDummy.position.set(e.x, e.y, z);
          if (e.q) eggDummy.quaternion.set(e.q.x, e.q.y, e.q.z, e.q.w); else { tmpQ.setFromAxisAngle(zAxis, e.phi); eggDummy.quaternion.copy(tmpQ).multiply(qx90); }
          eggDummy.scale.set(1, 1, 1); eggDummy.updateMatrix(); em.mesh.setMatrixAt(em.k, eggDummy.matrix);
          const lift = z - hh; if (eggBlobs && lift < 0.03) { const k = 1 - lift / 0.03; eggDummy.position.set(e.x, e.y, 0.0007); eggDummy.quaternion.identity(); eggDummy.scale.set(bs * (1 + lift * 10), bs * (1 + lift * 10), k); eggDummy.updateMatrix(); eggBlobs.setMatrixAt(bi++, eggDummy.matrix); } });
        for (const s of eggSets) s.mesh.instanceMatrix.needsUpdate = true;
        if (eggBlobs) { eggBlobs.count = bi; eggBlobs.instanceMatrix.needsUpdate = true; } }
      const fr = (view.focus && sim.robots.includes(view.focus)) ? view.focus : sim.robots[0]; const pose = fr ? { p: [fr.state.x, fr.state.y], yaw: fr.state.th } : { p: [F / 2, F / 2], yaw: 0 };
      // kamera: kipler arası yumuşak geçiş; takipte kare hızından bağımsız yumuşatma ve hafif ileri bakış
      if (cam.mode === 'takip') {
        const tx = pose.p[0] + Math.cos(pose.yaw) * 0.05, ty = pose.p[1] + Math.sin(pose.yaw) * 0.05; const kT = 1 - Math.exp(-dt * 10), kA = 1 - Math.exp(-dt * 4.5);
        if (!cam._init) { cam.target.set(tx, ty, 0.05); cam.az = pose.yaw + Math.PI + (cam.followOff || 0); cam._init = true; } else { cam.target.x += (tx - cam.target.x) * kT; cam.target.y += (ty - cam.target.y) * kT; cam.target.z = 0.05; }
        const want = pose.yaw + Math.PI + (cam.followOff || 0); cam.az += angDiff(want, cam.az) * kA;
      } else {
        cam._init = false;
        if (cam.goal) { const g = cam.goal, k = 1 - Math.exp(-dt * 5);
          cam.target.x += (g.t[0] - cam.target.x) * k; cam.target.y += (g.t[1] - cam.target.y) * k; cam.target.z += (g.t[2] - cam.target.z) * k;
          cam.dist += (g.dist - cam.dist) * k; cam.pol += (g.pol - cam.pol) * k; cam.az += angDiff(g.az, cam.az) * k;
          if (Math.abs(g.dist - cam.dist) < 1e-3 && Math.abs(g.pol - cam.pol) < 1e-3 && Math.abs(angDiff(g.az, cam.az)) < 1e-3) cam.goal = null; }
      }
      const sp = Math.sin(cam.pol), cp = Math.cos(cam.pol);
      camera.position.set(cam.target.x + cam.dist * sp * Math.cos(cam.az), cam.target.y + cam.dist * sp * Math.sin(cam.az), cam.target.z + cam.dist * cp);
      camera.lookAt(cam.target);
      renderer.render(scene, camera);
    },
  };
  return view;
}

(() => {
const $ = (id) => document.getElementById(id);
const { RULES, Match, Sensors, TIRES, MOTORS, DRIVERS, SENSOR_TYPES, BOARDS, keyLabel, deepCopy } = SIM;
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function copyText(s) { const fb = () => { const ta = document.createElement('textarea'); ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } ta.remove(); toast(ok ? 'Kopyalandı' : 'Kopyalanamadı'); };
  try { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(() => toast('Kopyalandı'), fb); else fb(); } catch (e) { fb(); } }
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 2800); }
/* Tasarım jetonları (template3.html :root). getComputedStyle canlıdır; tema değişince yeni değer gelir. */
const tk = (() => { let cs = null; return (ad, yedek = '#888') => { if (!cs) cs = getComputedStyle(document.documentElement); return cs.getPropertyValue(ad).trim() || yedek; }; })();
function temaUygula(t) { const acik = t === 'acik'; if (acik) document.documentElement.setAttribute('data-theme', 'acik'); else document.documentElement.removeAttribute('data-theme');
  const b = document.getElementById('bTema'); if (b) { b.setAttribute('aria-pressed', String(acik)); b.setAttribute('aria-label', acik ? 'Koyu temaya geç' : 'Açık temaya geç'); }
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', acik ? '#f3f5fb' : '#0a1020'); }
function h(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (k === 'html') e.innerHTML = v; else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }

// ---------------- IndexedDB (STL dosyaları) ----------------
const idb = (() => { let dbp = null; const open = () => dbp || (dbp = new Promise((res, rej) => { try { const r = indexedDB.open('mebsim', 1); r.onupgradeneeded = () => r.result.createObjectStore('stl'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
  const mem = new Map();
  return { async put(k, v) { mem.set(k, v); try { const db = await open(); await new Promise((res, rej) => { const t = db.transaction('stl', 'readwrite'); t.objectStore('stl').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch (e) { } },
    async get(k) { if (mem.has(k)) return mem.get(k); try { const db = await open(); return await new Promise((res) => { const r = db.transaction('stl').objectStore('stl').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } },
    async del(k) { mem.delete(k); try { const db = await open(); db.transaction('stl', 'readwrite').objectStore('stl').delete(k); } catch (e) { } } }; })();

// ---------------- Profiller ----------------
let profiles; try { profiles = JSON.parse(LS.get('mebsim3_profiller') || 'null'); } catch (e) { profiles = null; }
if (!Array.isArray(profiles) || !profiles.length) profiles = deepCopy(DEFAULT_PROFILES);
else { for (const d of DEFAULT_PROFILES) if (!profiles.some(p => p.id === d.id)) profiles.push(deepCopy(d)); }
// Eski hazır Yum Yum kepçesini video düzenine taşı; kullanıcı tarafından değiştirilen mekanizmaya dokunma.
function eskiYumYumOnuDuzenle(p) {
  const M = p?.mekanik, ps = M?.parcalar;
  if (p?.id !== 'yumyum' || M.video_on_rev || !Array.isArray(ps)) return false;
  const parca = (ad, x) => ps.find(z => z.ad === ad && z.x === x);
  if (!parca('Kepçe arka', 10) || !parca('Sol kol', 14.25) || !parca('Sağ kol', 14.25) ||
      !parca('SG90 servo', 16.5) || !ps.some(z => z.ad === 'Kapak' && z.servo_pin === 3)) return false;
  M.parcalar = ps.filter(z => !['Kepçe arka', 'Sol kol', 'Sağ kol', 'SG90 servo', 'Kapak'].includes(z.ad));
  M.parcalar.push({ ad: 'Ön şasi kenarı', x: 9, y: 0, uzunluk: 0.7, genislik: 12,
    z0: 2.4, z1: 4.3, renk: '#64748b' });
  M.video_on_rev = 1;
  for (const s of p.devre?.sensorler || []) if (s.ad === 'Renk (kepçe)' && s.x === 10.6) {
    s.ad = 'Ön renk sensörü (temsili)'; s.x = 8.8;
  }
  return true;
}
if (profiles.some(eskiYumYumOnuDuzenle)) LS.set('mebsim3_profiller', JSON.stringify(profiles));
// Eski varsayılan video robotunun 2 cm'lik yumurta ön geçişini kapatan tamponunu düzelt.
// Yalnızca değişmemiş hazır parçayı güncelle; kullanıcının özel mekanik tasarımını koru.
function videoRobotOnunuGuncelle(p) {
  if (p?.id !== 'video2026' || !p.mekanik || (+p.mekanik.video_on_rev || 0) >= 2) return false;
  const part = (p.mekanik.parcalar || []).find(v => v.ad === 'Ön alçak tampon' && v.x === 9.5 && v.z0 === 1.5 && v.z1 === 3.8);
  if (!part) return false;
  Object.assign(part, { ad: 'Ön üst travers', z0: 3.15, z1: 4.0 });
  const led = p.mekanik.parcalar.find(v => v.ad === 'Ön LED şeridi (görsel)' && v.x === 9.65);
  if (led) Object.assign(led, { ad: 'Ön LED şeridi (sabit)', z0: 4.0, z1: 4.3 });
  const eskiOrnek = DEFAULT_PROFILES.find(v => v.id === 'yumyum')?.kartlar?.[0]?.kod;
  const yeniOrnek = DEFAULT_PROFILES.find(v => v.id === 'rakip')?.kartlar?.[0]?.kod;
  if (p.kartlar?.[0]?.kod === eskiOrnek && yeniOrnek) p.kartlar[0].kod = yeniOrnek;
  if (p.devre?.servolar?.length === 1 && p.devre.servolar[0].ad === 'Kapak servosu') p.devre.servolar = [];
  p.mekanik.video_on_rev = 2;
  return true;
}
if (profiles.some(videoRobotOnunuGuncelle)) LS.set('mebsim3_profiller', JSON.stringify(profiles));
// V4.8: Antalya robotu fotoğraflardan ayrıntılı modellendi. Kayıtlı eski profil kaybolmasın diye "(eski sürüm)" adıyla yedeklenir, yerine yenisi gelir.
{ const yeni = DEFAULT_PROFILES.find(d => d.id === 'eski2025'); const i = profiles.findIndex(p => p.id === 'eski2025');
  if (yeni && i >= 0 && !(+profiles[i].mekanik?.foto_rev >= 1)) { const eski = profiles[i]; eski.id = 'eski2025_' + Date.now().toString(36); eski.ad = (eski.ad || 'Antalya 2026 robotumuz') + ' (eski sürüm)'; profiles.splice(i, 0, deepCopy(yeni)); LS.set('mebsim3_profiller', JSON.stringify(profiles)); } }
const undoStack = []; let lastUndoT = 0, lastSaved = JSON.stringify(profiles);
function pushUndo() { const now = Date.now(); if (now - lastUndoT > 1500) { undoStack.push(lastSaved); if (undoStack.length > 40) undoStack.shift(); } lastUndoT = now; }
let saveT = null; function saveProfiles() { pushUndo(); clearTimeout(saveT); saveT = setTimeout(() => { lastSaved = JSON.stringify(profiles); LS.set('mebsim3_profiller', lastSaved); }, 300); dirty = true; }
function _unusedSave() { clearTimeout(saveT); saveT = setTimeout(() => LS.set('mebsim3_profiller', JSON.stringify(profiles)), 300); dirty = true; }
const byId = (id) => profiles.find(p => p.id === id);
const newId = () => 'p' + Math.random().toString(36).slice(2, 8);
async function attachSTL(p) {
  const setS = (v) => Object.defineProperty(p, '_stl', { value: v, writable: true, configurable: true, enumerable: false });
  const cfg = (p.mekanik || {}).model3d; if (!cfg || !cfg.var) { setS(null); return; }
  let raw = await idb.get(p.id); if (!raw) { setS(null); return; }
  const buf = raw.buf || raw, name = raw.name || cfg.dosya || 'model.stl';
  try { const objs = SIM.parseModel(buf, name); setS(SIM.transformModel(objs, cfg)); } catch (e) { setS(null); toast('3D model okunamadı: ' + e.message); }
}

// ---------------- Rehber ----------------
$('bGuide').onclick = () => { $('guide').classList.add('on'); $('bGuideClose').focus(); };
$('bGuideClose').onclick = () => $('guide').classList.remove('on');
$('guide').onclick = (e) => { if (e.target.id === 'guide') $('guide').classList.remove('on'); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('guide').classList.remove('on'); });
if (!LS.get('mebsim3_rehber')) { LS.set('mebsim3_rehber', '1'); setTimeout(() => $('guide').classList.add('on'), 600); }
// ---------------- Tema (koyu varsayılan, seçim hatırlanır) ----------------
temaUygula(LS.get('mebsim3_tema') === 'acik' ? 'acik' : 'koyu');
$('bTema').onclick = () => { const t = document.documentElement.getAttribute('data-theme') === 'acik' ? 'koyu' : 'acik'; LS.set('mebsim3_tema', t); temaUygula(t); serialDirty = true; toast(t === 'acik' ? 'Açık tema' : 'Koyu tema'); };
// ---------------- Sekmeler ----------------
let tab = 'saha';
function setTab(t) { tab = t; document.body.dataset.tab = t; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === t)); if (t === 'robotlar') renderEditor(); if (t === 'monitor') serialDirty = true; if (t === 'saha' && view3d) setTimeout(() => view3d.resize(), 30); }
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => setTab(b.dataset.t));

// =====================================================================================
//                                  SAHA
// =====================================================================================
let MatchClass = Match, Match3D = null, view3d = null, use3d = false, libs = null;
/* test ve hata ayıklama için (bulut ekran görüntüsü testleri kamera/robot durumuna buradan erişir) */
globalThis.__meb = { get view3d() { return view3d; }, get match() { return match; } };
let match = null, running = false, ended = false, dirty = false, seed = +(LS.get('mebsim3_tohum') || 2026);
const startPoses = {};
function fillProfileSelects() {
  const opts = (sel, withNone) => { const cur = sel.value; sel.innerHTML = (withNone ? '<option value="">— Robot yok —</option>' : '') + profiles.map(p => `<option value="${p.id}">${esc(p.ad)}</option>`).join(''); if ([...sel.options].some(o => o.value === cur)) sel.value = cur; };
  opts($('selRed'), true); opts($('selBlue'), true); opts($('selProfile')); opts($('selCheck')); opts($('selBatchA')); opts($('selBatchB')); if (!$('selBatchA').dataset.init) { $('selBatchA').dataset.init = 1; if (byId('eski2025')) $('selBatchA').value = 'eski2025'; else if (byId('yumyum')) $('selBatchA').value = 'yumyum'; if (byId('kirmizi4')) $('selBatchB').value = 'kirmizi4'; else if (byId('rakip')) $('selBatchB').value = 'rakip'; }
  if (!$('selRed').dataset.init) { $('selRed').value = LS.get('mebsim3_red') ?? 'eski2025'; $('selBlue').value = LS.get('mebsim3_blue') ?? 'kirmizi4'; $('selRed').dataset.init = 1; if (![...$('selRed').options].some(o => o.value === $('selRed').value)) $('selRed').value = profiles[0].id; }
  /* Robotlar ve Kontrol sekmeleri en son düzenlenen robotla, yoksa kırmızı köşedeki robotla açılır (önceden hep ilk profil açılıyordu) */
  if (!$('selProfile').dataset.init) { $('selProfile').dataset.init = 1; const ilk = [LS.get('mebsim3_duzenlenen'), $('selRed').value, $('selBlue').value].find(id => id && byId(id)); if (ilk) { $('selProfile').value = ilk; $('selCheck').value = ilk; } }
}
const gercek = () => ({ motor_farki: +$('nFark').value || 0, pil: $('nPil').value === '' ? 100 : +$('nPil').value });
async function buildMatch() {
  const red = byId($('selRed').value), blue = byId($('selBlue').value);
  for (const p of [red, blue]) if (p && p._stl === undefined) await attachSTL(p);
  match = new MatchClass({ profiles: { red, blue }, saha: { tohum: seed, ozel: ozelSaha }, startPoses, kural: $('sKural').value, yesil_kose: $('sYesil').value, gercek: gercek() });
  match.onSerial = () => { serialDirty = true; };
  if (use3d && view3d) view3d.setSim(match);
  dirty = false; ended = false; rec = []; exitReplay(true); $('result').classList.remove('on'); fillFocus(); serialDirty = true; if (view3d) view3d.focus = focusRobot();
}
function fillFocus() {
  const cur = $('selFocus').value; const opts = match ? match.robots.map((r, i) => `<option value="${i}">${esc(r.name)} (${r.team === 'red' ? 'kırmızı' : 'mavi'})</option>`).join('') : '';
  $('selFocus').innerHTML = opts; $('selMon').innerHTML = opts; if (cur && $('selFocus').querySelector(`option[value="${cur}"]`)) $('selFocus').value = cur;
}
const focusRobot = () => match && match.robots[+$('selFocus').value || 0];
function showStartMsg(txt, ok) { const el = $('startMsg'); el.className = 'msg ' + (txt ? (ok ? 'ok' : 'err') : ''); el.textContent = txt || ''; }
async function startRun() {
  if (eggEdit) setEggEdit(false);
  exitReplay(true); await buildMatch();
  if (!match.robots.length) { showStartMsg('Önce en az bir köşeye robot seç.', false); return; }
  const errs = match.compileAll();
  if (errs.length) { showStartMsg(errs.map(e => `${e.robot} [${e.board}]: ${e.msg}`).join('\n'), false); toast('Kodda hata var — ayrıntı aşağıda'); }
  else showStartMsg('');
  running = true; ended = false; $('bPause').textContent = '⏸︎ Duraklat'; $('bPause').disabled = false;
}
$('bStart').onclick = startRun;
$('bPause').onclick = () => { if (replay) exitReplay(); if (!match || !match.robots.some(r => r.rts.length)) { startRun(); return; } if (ended) return; running = !running; $('bPause').textContent = running ? '⏸︎ Duraklat' : '▶ Devam'; };
$('bReset').onclick = async () => { running = false; $('bPause').textContent = '▶ Devam'; showStartMsg(''); await buildMatch(); };
$('selRed').onchange = $('selBlue').onchange = async () => { LS.set('mebsim3_red', $('selRed').value); LS.set('mebsim3_blue', $('selBlue').value); running = false; await buildMatch(); };
$('bEggEdit').onclick = () => setEggEdit(!eggEdit);
$('bEggRandom').onclick = async () => { ozelSaha = null; saveOzel(); await buildMatch(); if (eggEdit) setEggEdit(true); updateOzelInfo(); toast('Rastgele dizilime dönüldü'); };
$('bEggClear').onclick = async () => { ozelSaha = []; saveOzel(); ozelSaha = []; await buildMatch(); updateOzelInfo(); };
$('bShuffle').onclick = async () => { ozelSaha = null; saveOzel(); seed = Math.floor(Math.random() * 1e6); LS.set('mebsim3_tohum', seed); updateOzelInfo(); running = false; await buildMatch(); toast('Yeni yumurta dizilimi'); };
$('bRotL').onclick = () => rot(15); $('bRotR').onclick = () => rot(-15);
async function rot(d) { if (running || !match) return; const rb = focusRobot(); if (!rb) return; const s = rb.state; startPoses[rb.team] = { x: s.x, y: s.y, th: s.th + d * Math.PI / 180 }; await buildMatch(); }
$('sCam').onchange = () => view3d && view3d.setMode($('sCam').value);
$('nFark').value = LS.get('mebsim3_fark') ?? 3; $('nPil').value = LS.get('mebsim3_pil') ?? 100;
$('nFark').onchange = $('nPil').onchange = async () => { LS.set('mebsim3_fark', $('nFark').value); LS.set('mebsim3_pil', $('nPil').value); running = false; await buildMatch(); };
$('sKural').value = LS.get('mebsim3_kural') || '2026'; $('sYesil').value = LS.get('mebsim3_yesil') || 'sag_alt';
const syncKural = () => { $('yesilWrap').style.display = $('sKural').value === '2026' ? '' : 'none'; };
syncKural();
$('sKural').onchange = $('sYesil').onchange = async () => { LS.set('mebsim3_kural', $('sKural').value); LS.set('mebsim3_yesil', $('sYesil').value); syncKural(); running = false; await buildMatch(); toast($('sKural').value === '2026' ? '2026 kuralları: yeşil köşe, 2 dakika' : '2025 kuralları: ceza yumurtası, 3 dakika'); };
$('selFocus').onchange = () => { if (view3d) view3d.focus = focusRobot(); };

// ---------- 2B çizim ----------
const cv = $('cv'), ctx = cv.getContext('2d'); let W = 0, H = 0, SC = 1, OX = 0, OY = 0; const MRG = 0.05;
function resize2d() { const r = $('view').getBoundingClientRect(); const dpr = window.devicePixelRatio || 1; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); W = cv.width; H = cv.height; SC = Math.min(W, H) / (RULES.FIELD + 2 * MRG); OX = (W - RULES.FIELD * SC) / 2; OY = (H - RULES.FIELD * SC) / 2; }
new ResizeObserver(() => { resize2d(); if (view3d) view3d.resize(); }).observe($('view'));
const X = (x) => OX + x * SC, Y = (y) => OY + (RULES.FIELD - y) * SC;
function poly(pts) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.closePath(); }
function draw2d() {
  const F = RULES.FIELD, Z = RULES.ZONE, col = match.field.colors;
  ctx.fillStyle = tk('--saha-cevre', '#e3e8ee'); ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#d4d9df'; ctx.fillRect(X(-0.03), Y(F + 0.03), (F + 0.06) * SC, (F + 0.06) * SC);
  ctx.fillStyle = col.zemin; ctx.fillRect(X(0), Y(F), F * SC, F * SC);
  // Videodaki düz beyaz saha: yalnızca levha birleşim çizgisi, hayali 25 cm ızgara yok.
  ctx.strokeStyle = 'rgba(0,0,0,.09)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X(F / 2), Y(0)); ctx.lineTo(X(F / 2), Y(F)); ctx.stroke();
  ctx.font = `600 ${Math.max(10, SC * 0.035)}px system-ui`; ctx.textAlign = 'center';
  for (const z of match.zones) { ctx.fillStyle = z.kind === 'red' ? col.kirmizi : z.kind === 'blue' ? col.mavi : col.yesil; ctx.fillRect(X(z.x0), Y(z.y1), (z.x1 - z.x0) * SC, (z.y1 - z.y0) * SC); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillText(`${(match.banked[z.kind] || []).length} toplandı`, X((z.x0 + z.x1) / 2), Y((z.y0 + z.y1) / 2)); }
  for (const rb of match.robots) if ($('cTrail').checked && rb.trail.length > 1) { ctx.strokeStyle = rb.team === 'red' ? 'rgba(230,126,0,.6)' : 'rgba(37,99,235,.55)'; ctx.lineWidth = Math.max(1, SC * 0.004); ctx.beginPath(); rb.trail.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.stroke(); }
  const r = RULES.EGG_R * SC;
  for (const e of match.eggs) { if (e._hidden !== undefined ? e._hidden : e.gone) continue; ctx.save(); ctx.translate(X(e.x), Y(e.y));
    if (e.kind === 'penalty') { ctx.rotate(-e.phi); ctx.beginPath(); ctx.arc(0, 0, r, Math.PI, 2 * Math.PI); ctx.fillStyle = col.kirmizi; ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI); ctx.fillStyle = col.mavi; ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = e.kind === 'red' ? col.kirmizi : e.kind === 'green' ? col.yesil : col.mavi; ctx.fill(); }
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); ctx.restore(); }
  for (const rb of match.robots) {
    if (!rb._drawList) rb._drawList = rb.parts.concat(rb.visualParts || []).sort((a, b) => a.z1 - b.z1); /* alçaktan yükseğe: üstten bakışta üstteki parça üstte görünür */
    for (const wp of rb.worldParts(rb._drawList)) { poly(wp.corners); let fill = wp.p.color; if (wp.p.auto === 'wheel') fill = rb.wheelInfo[wp.p.name.startsWith('Sol') ? 'L' : 'R'].slip ? '#b91c1c' : '#1f2937'; ctx.globalAlpha = wp.p.solid || wp.p.gorsel ? 0.95 : 0.6; ctx.fillStyle = fill; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.stroke(); }
    if ($('cCirc').checked) for (const c of rb.circuit) { const th = rb.state.th, cc = Math.cos(th), ss = Math.sin(th); const [wx, wy] = rb.toWorld(c.x, c.y); poly([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [wx + cc * u * c.hx - ss * v * c.hy, wy + ss * u * c.hx + cc * v * c.hy])); ctx.globalAlpha = 0.85; ctx.fillStyle = c.color; ctx.fill(); ctx.globalAlpha = 1; }
    if ($('cRays').checked) for (const s of rb.sensors) { const w = rb.sensorWorld(s);
      if (s.type === 'HC-SR04') { const d = Sensors.ultrasonic(match, rb, s); const L = d == null ? 1.5 : d; ctx.fillStyle = d == null ? 'rgba(76,125,255,.05)' : d < 0.3 ? 'rgba(22,163,74,.18)' : 'rgba(22,163,74,.06)'; ctx.beginPath(); ctx.moveTo(X(w.x), Y(w.y)); ctx.lineTo(X(w.x + Math.cos(w.a - 0.26) * L), Y(w.y + Math.sin(w.a - 0.26) * L)); ctx.lineTo(X(w.x + Math.cos(w.a + 0.26) * L), Y(w.y + Math.sin(w.a + 0.26) * L)); ctx.closePath(); ctx.fill();
        if (d != null) { const hx = X(w.x + Math.cos(w.a) * d), hy = Y(w.y + Math.sin(w.a) * d); ctx.strokeStyle = 'rgba(22,163,74,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(w.x), Y(w.y)); ctx.lineTo(hx, hy); ctx.stroke(); ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(hx, hy, 3, 0, 7); ctx.fill(); } }
      else if (s.type === 'IR_ENGEL' || s.type === 'MZ80') { const hit = Sensors.irObstacle(match, rb, s); ctx.strokeStyle = hit ? '#dc2626' : 'rgba(220,38,38,.3)'; ctx.lineWidth = hit ? 2.5 : 1.2; ctx.beginPath(); ctx.moveTo(X(w.x), Y(w.y)); ctx.lineTo(X(w.x + Math.cos(w.a) * s.range), Y(w.y + Math.sin(w.a) * s.range)); ctx.stroke(); } }
    if (rb.led) { const [lx, ly] = rb.toWorld(rb.led.x, rb.led.y); const c = rb.ledColor(); ctx.beginPath(); ctx.arc(X(lx), Y(ly), Math.max(4, SC * 0.012), 0, 7); ctx.fillStyle = c === 'red' ? '#ff3b3b' : c === 'blue' ? '#3b7bff' : c === 'mor' ? '#b84bff' : '#444'; ctx.fill(); }
  }
}

// ---------- Sürükle (başlangıç konumu) ----------
function pickRobot(p) { if (running || !match || !p) return null; let best = null, bd = 0.17; for (const rb of match.robots) { const d = Math.hypot(p[0] - rb.state.x, p[1] - rb.state.y); if (d < bd) { bd = d; best = rb; } } return best; }
let drag = null;
// ---------- Yumurta dizilimi düzenleyici ----------
let ozelSaha = (() => { try { const v = JSON.parse(LS.get('mebsim3_ozel') || 'null'); return Array.isArray(v) ? v : null; } catch (e) { return null; } })(), eggEdit = false, edrag = null;
const saveOzel = () => { LS.set('mebsim3_ozel', JSON.stringify(ozelSaha || null)); };
function setEggEdit(on) { eggEdit = on; if (on) { running = false; $('bPause').textContent = '▶ Devam'; if (!ozelSaha && match) { ozelSaha = match.eggs.filter(e => !e.gone).map(e => ({ kind: e.kind, x: +e.x.toFixed(3), y: +e.y.toFixed(3) })); saveOzel(); } if (use3d && view3d) { $('sCam').value = 'ustten'; view3d.setMode('ustten'); } }
  $('eggBar').style.display = on ? '' : 'none'; $('bEggEdit').classList.toggle('pri', on); $('bEggEdit').textContent = on ? '✓ Düzenlemeyi bitir' : '✎ Yumurtaları düzenle'; updateOzelInfo(); }
function updateOzelInfo() { const el = $('ozelInfo'); if (!el) return; if (!ozelSaha) { el.textContent = 'Rastgele dizilim (tohum ' + seed + ')'; return; } const c = { red: 0, blue: 0, green: 0, penalty: 0 }; for (const o of ozelSaha) c[o.kind] = (c[o.kind] || 0) + 1; el.textContent = `Özel dizilim: ${c.red} kırmızı, ${c.blue} mavi, ${c.green} yeşil` + (c.penalty ? `, ${c.penalty} ceza` : ''); }
function eggDown(p) { if (!p || !match) return false; const F = RULES.FIELD; if (p[0] < 0 || p[1] < 0 || p[0] > F || p[1] > F) return false;
  let best = -1, bd = 0.045; ozelSaha.forEach((o, i) => { const d = Math.hypot(o.x - p[0], o.y - p[1]); if (d < bd) { bd = d; best = i; } });
  if (best >= 0) { edrag = { i: best, moved: false, x0: p[0], y0: p[1] }; return true; }
  if (pickRobot(p)) return false;
  ozelSaha.push({ kind: $('sEggKind').value, x: +p[0].toFixed(3), y: +p[1].toFixed(3) }); saveOzel(); buildMatch(); updateOzelInfo(); return true; }
function eggMove(p) { if (!edrag || !p) return false; if (Math.hypot(p[0] - edrag.x0, p[1] - edrag.y0) > 0.01) edrag.moved = true; if (edrag.moved) { const o = ozelSaha[edrag.i]; o.x = +p[0].toFixed(3); o.y = +p[1].toFixed(3); const e = match && match.eggs[edrag.i]; if (e) { e.x = o.x; e.y = o.y; if (e.body) e.body.setTranslation({ x: o.x, y: o.y, z: RULES.EGG_H / 2 + 0.0005 }, true); } } return true; }
function eggUp() { if (!edrag) return false; if (!edrag.moved) ozelSaha.splice(edrag.i, 1); edrag = null; saveOzel(); buildMatch(); updateOzelInfo(); return true; }
const screenToField = (e) => { const r = cv.getBoundingClientRect(), dpr = cv.width / r.width; return [((e.clientX - r.left) * dpr - OX) / SC, RULES.FIELD - ((e.clientY - r.top) * dpr - OY) / SC]; };
function dragMove(p) { if (!drag || !p) return; const s = drag.rb.state; s.x = Math.min(RULES.FIELD - 0.1, Math.max(0.1, p[0] + drag.dx)); s.y = Math.min(RULES.FIELD - 0.1, Math.max(0.1, p[1] + drag.dy)); startPoses[drag.rb.team] = { x: s.x, y: s.y, th: s.th }; }
cv.addEventListener('pointerdown', e => { const p = screenToField(e); if (eggEdit && eggDown(p)) { cv.setPointerCapture(e.pointerId); return; } const rb = pickRobot(p); if (rb) { drag = { rb, dx: rb.state.x - p[0], dy: rb.state.y - p[1] }; cv.setPointerCapture(e.pointerId); } });
cv.addEventListener('pointermove', e => { if (eggMove(screenToField(e))) return; dragMove(screenToField(e)); });
cv.addEventListener('pointerup', () => { if (eggUp()) return; drag = null; });

// ---------- Göstergeler ----------
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
let serialDirty = true, lastUi = 0;
function updateUi() {
  if (!match) return;
  const snap = replay && replay.idx >= 0 ? rec[replay.idx] : null;
  const sc = snap?.sc || match.score();
  const kalan = Math.max(0, match.matchTime - (snap ? snap.t : match.time));
  $('hTime').textContent = fmtT(kalan); $('hRed').textContent = 'K ' + sc.red; $('hBlue').textContent = 'M ' + sc.blue;
  $('arenaTime').textContent = fmtT(kalan);
  $('arenaRed').textContent = sc.red;
  $('arenaBlue').textContent = sc.blue;
  const rb = focusRobot();
  $('ovl').textContent = `${match.engineName} · ${running ? '● ' + realF.toFixed(1) + '×' : ended ? 'bitti' : 'durdu'}` + (rb ? ` · ${(Math.hypot(rb.state.vx, rb.state.vy) * 100).toFixed(0)} cm/s` : '');
  if (rb) {
    const wi = rb.wheelInfo, cards = [];
    for (const [k, lab] of [['L', 'Sol motor'], ['R', 'Sağ motor']]) cards.push([lab, `<span class="${wi[k].slip ? 'bad' : ''}">${wi[k].V.toFixed(1)} V · ${wi[k].rpm.toFixed(0)} rpm${wi[k].slip ? ' · PATİNAJ' : ''}</span>`]);
    const led = rb.ledColor(); cards.push(['Üst LED', led ? ({ red: 'kırmızı', blue: 'mavi', mor: 'mor' }[led] + (led === rb.team ? ' ✓' : ' <span class="bad">⚠ yanlış renk</span>')) : '<span class="bad">sönük</span>']);
    { const d = sc.detail[rb.team]; const parts = [`kendi ${d.own}`, `yanlış ${d.wrong}`]; if (match.rules.yesil) parts.push(`yeşil ${d.green}`); if (match.rules.ceza) parts.push(`ceza ${d.pen}`); if (d.led) parts.push(`LED −${10 * d.led}`); cards.push(['Puan ' + sc[rb.team], parts.join(' · ')]); }
    if (rb.battery) { const B = rb.battery; cards.push(['Pil', `${B.V.toFixed(2)} V · ${B.I.toFixed(1)} A · %${Math.round(B.soc * 100)}` + (B.V < B.nom * 0.75 ? ' ⚠ düşük' : '')]); }
    if (rb.hazne) cards.push(['Hazne', rb.hazne.bolmeler.map(b => `${esc(b.ad)} ${b.icerik.length}/${b.kap}` + (b.icerik.length ? ' (' + b.icerik.map(e => ({ red: 'K', blue: 'M', green: 'Y', penalty: 'C' }[e.kind] || '?')).join('') + ')' : '')).join(' · ') || '—']);
    if (rb.state.tilt > 3) cards.push(['Eğim', rb.state.tilt.toFixed(0) + '°']);
    for (const r of Sensors.readouts(match, rb)) cards.push([r.name, esc(r.val)]);
    for (const rt of rb.rts) if (rt.error || rt.compileError) cards.push([`Kod (${rt.board.id})`, '<span class="bad">hata — Monitör</span>']);
    $('stats').innerHTML = cards.map(([k, v]) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v">${v}</div></div>`).join('');
  } else $('stats').innerHTML = '<p class="hint">Sahada robot yok.</p>';
  if (tab === 'monitor') updateMonitor();
}
function parseNums(txt) { const out = []; const re = /(?:([A-Za-zÇĞİÖŞÜçğıöşü_][\wÇĞİÖŞÜçğıöşü]*)\s*[=:]\s*)?(-?\d+(?:\.\d+)?)/g; let m, i = 0; while ((m = re.exec(txt))) { out.push([m[1] || ('değer' + (++i)), +m[2]]); } return out; }
const PCOL = ['#ff6f5e', '#5b8cff', '#3fb67d', '#e0a032', '#a77bff', '#2fb8c8'];
function drawPlot(rb) {
  const cv2 = $('plot'), r = cv2.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; cv2.width = r.width * dpr; cv2.height = r.height * dpr; const g = cv2.getContext('2d'); g.scale(dpr, dpr); const Wp = r.width, Hp = r.height;
  g.clearRect(0, 0, Wp, Hp); if (!rb) return; const series = new Map(); const lines = rb.serial.slice(-400);
  lines.forEach((l, i) => { for (const [k, v] of parseNums(l.txt)) { if (!series.has(k)) series.set(k, []); series.get(k).push([l.t, v]); } });
  const keys = [...series.keys()].slice(0, 6); if (!keys.length) { g.fillStyle = tk('--soluk'); g.font = '13px ' + tk('--yazi', 'system-ui'); g.fillText('Henüz sayısal çıktı yok', 12, 24); $('plotLegend').innerHTML = ''; return; }
  let t0 = Infinity, t1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const k of keys) for (const [t, v] of series.get(k)) { t0 = Math.min(t0, t); t1 = Math.max(t1, t); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  if (v1 === v0) { v1 += 1; v0 -= 1; } if (t1 === t0) t1 += 1; const P = 30;
  g.strokeStyle = tk('--cizgi'); g.fillStyle = tk('--soluk'); g.font = '11px ' + tk('--mono', 'monospace'); for (let i = 0; i <= 4; i++) { const y = P / 2 + (Hp - P) * i / 4; g.beginPath(); g.moveTo(P, y); g.lineTo(Wp - 6, y); g.stroke(); g.fillText(String(+(v1 - (v1 - v0) * i / 4).toFixed(1)), 2, y + 4); }
  keys.forEach((k, ki) => { g.strokeStyle = PCOL[ki]; g.lineWidth = 1.6; g.beginPath(); series.get(k).forEach(([t, v], i) => { const x = P + (Wp - P - 6) * (t - t0) / (t1 - t0), y = P / 2 + (Hp - P) * (v1 - v) / (v1 - v0); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); });
  $('plotLegend').innerHTML = keys.map((k, i) => { const s = series.get(k); return `<span style="color:${PCOL[i]};font-weight:700">● ${esc(k)}: ${s[s.length - 1][1]}</span>`; }).join(' ');
}
function updateMonitor() {
  drawPlot(match && match.robots[+$('selMon').value || 0]);
  const rb = match && match.robots[+$('selMon').value || 0];
  if (serialDirty) { serialDirty = false; const el = $('serial'); if (!rb) { el.textContent = ''; } else { const multi = rb.boards.length > 1; el.innerHTML = rb.serial.slice(-500).map(l => `<span class="t">${l.t.toFixed(3).padStart(8)} ${multi ? '[' + esc(l.b) + '] ' : ''}</span>${esc(l.txt)}`).join('\n') || '<span class="t">Henüz çıktı yok. Sahada ▶ Başlat\'a bas.</span>'; if ($('cAuto').checked) el.scrollTop = el.scrollHeight; } }
  if (rb) { const vrows = []; const li = []; for (const rt of rb.rts) { if (rt.prog && rt.prog.vars) { let v = {}; try { v = rt.prog.vars(); } catch (e) { } for (const [k, val] of Object.entries(v)) if (['number', 'boolean', 'string'].includes(typeof val)) vrows.push(`<tr><td>${esc(rt.board.id)}</td><td>${esc(k)}</td><td><b>${esc(typeof val === 'number' && !Number.isInteger(val) ? val.toFixed(3) : String(val))}</b></td></tr>`); }
      const L = rt.loopStats; if (L && L.n) li.push(`${rb.boards.length > 1 ? rt.board.id + ': ' : ''}loop ort. ${(L.sum / L.n * 1000).toFixed(1)} ms, en uzun ${(L.max * 1000).toFixed(0)} ms`); }
    $('varTbl').querySelector('tbody').innerHTML = vrows.join('') || '<tr><td colspan="3" class="hint">Maç başlayınca kodundaki değişkenler burada canlı görünür.</td></tr>'; $('loopInfo').textContent = li.join(' · '); }
  if (!rb) return; const rows = new Map(); for (const hp of rb.hardwarePins()) rows.set(hp.key, (rows.get(hp.key) ? rows.get(hp.key) + ', ' : '') + hp.role);
  for (const rt of rb.rts) for (const k of Object.keys(rt.pins)) if (!rows.has(+k)) rows.set(+k, '');
  $('pinTbl').querySelector('tbody').innerHTML = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([k, role]) => {
    const rt = rb.rtOf(k), st = rt && rt.pins[k]; let mode = st ? (st.mode === 1 ? 'OUTPUT' : st.pull ? 'INPUT_PULLUP' : 'INPUT') : '—', val = '—', cls = 'lo';
    if (st && st.pwm != null) { val = 'PWM ' + st.raw; cls = 'pwm'; } else if (st && st.mode === 1) { val = st.v ? 'HIGH' : 'LOW'; cls = st.v ? 'hi' : 'lo'; }
    const sv = rb.servoTarget(k); if (sv != null) { mode = 'SERVO'; val = `${sv.toFixed(0)}° (şu an ${(rb.servoAng[k] ?? 0).toFixed(0)}°)`; cls = 'pwm'; }
    return `<tr><td>${esc(keyLabel(k, rb.boards))}</td><td>${esc(role)}</td><td>${mode}</td><td class="${cls}">${val}</td></tr>`;
  }).join('');
}
$('selMon').onchange = () => { serialDirty = true; }; $('bClr').onclick = () => { const rb = match && match.robots[+$('selMon').value || 0]; if (rb) rb.serial.length = 0; serialDirty = true; };
function endMatch() {
  ended = true; running = false; $('bPause').textContent = '▶ Devam'; const sc = match.score();
  const line = (t) => { const d = sc.detail[t], rb = match.robotByTeam(t); if (!rb) return ''; const parts = [`kendi rengi ${d.own}`, `yanlış renk ${d.wrong}`]; if (match.rules.ceza) parts.push(`ceza yumurtası ${d.pen}`); if (match.rules.yesil) parts.push(`yeşil ${d.green}`); if (d.led) parts.push(`LED cezası ${d.led}×−10`);
    return `<div><b style="color:${t === 'red' ? 'var(--red)' : 'var(--blue)'}">${esc(rb.name)}: ${sc[t]} puan</b> — ${parts.join(', ')}${d.own ? '' : ' · <span class="bad">kendi köşesine kendi renginde yumurta yok → kaybeder</span>'}</div>`; };
  const res = match.result(); const win = match.robots.length === 2 ? (res.winner ? `<div>Kazanan: <b>${esc(match.robotByTeam(res.winner).name)}</b> (${res.reason})</div>` : `<div>${res.reason}</div>`) : '';
  saveHistory(sc, res); parent.postMessage({ soz: 'czal-sim/1', tur: 'mac', veri: loadHistory()[0] }, '*');
  $('result').innerHTML = `<b>Maç bitti (${fmtT(match.time)})</b>${line('red')}${line('blue')}${win}`; $('result').innerHTML += '<div class="row"><button class="btn sm" onclick="document.getElementById(\'bReplay\').click()">⏪︎ Tekrar izle</button></div>'; $('result').classList.add('on');
}

// ---------- Maç geçmişi ----------
function loadHistory() { try { return JSON.parse(LS.get('mebsim3_gecmis') || '[]'); } catch (e) { return []; } }
function saveHistory(sc, res) { const H = loadHistory(); const R = match.robotByTeam('red'), B = match.robotByTeam('blue');
  H.unshift({ t: Date.now(), r: R ? R.name : '—', b: B ? B.name : '—', sr: sc.red, sb: sc.blue, w: res.winner || '', k: $('sKural').value, sd: seed, mf: gercek().motor_farki, f3: !!use3d });
  LS.set('mebsim3_gecmis', JSON.stringify(H.slice(0, 30))); renderHistory(); }
function renderHistory() { const H = loadHistory(), el = $('gecmis'); if (!el) return; if (!H.length) { el.textContent = 'Henüz maç yok.'; return; }
  const ad = H.reduce((a, x) => { if (x.w) a[x.w === 'red' ? x.r : x.b] = (a[x.w === 'red' ? x.r : x.b] || 0) + 1; return a; }, {});
  el.innerHTML = '<div class="scroll"><table style="min-width:0"><tr><th>Zaman</th><th>Kırmızı</th><th>Mavi</th><th>Sonuç</th><th></th></tr>' + H.map((x, i) => { const d = new Date(x.t); const tt = d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    return `<tr><td>${tt}</td><td${x.w === 'red' ? ' style="font-weight:700"' : ''}>${esc(x.r)} <b>${x.sr}</b></td><td${x.w === 'blue' ? ' style="font-weight:700"' : ''}>${esc(x.b)} <b>${x.sb}</b></td><td>${x.w ? (x.w === 'red' ? 'Kırmızı' : 'Mavi') + ' kazandı' : 'Berabere'}${x.f3 ? '' : ' · 2B'}</td><td><button class="btn sm" data-h="${i}" title="Aynı yumurta dizilimiyle yeniden oyna">↻</button></td></tr>`; }).join('') + '</table></div>'
    + `<p class="hint">Galibiyetler: ${Object.entries(ad).map(([n, c]) => `${esc(n)} ${c}`).join(' · ') || '—'}</p>`;
  el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { const x = H[+b.dataset.h]; seed = x.sd; LS.set('mebsim3_tohum', seed); const fr = profiles.find(p => p.ad === x.r), fb = profiles.find(p => p.ad === x.b); if (fr) $('selRed').value = fr.id; if (fb) $('selBlue').value = fb.id; startRun(); toast('Aynı yumurta dizilimiyle yeniden başlatıldı'); }); }
$('sQual').onchange = () => { LS.set('mebsim3_grafik', $('sQual').value); if (view3d) view3d.setQuality($('sQual').value); };
updateOzelInfo();
$('bGecmisSil').onclick = () => { LS.set('mebsim3_gecmis', '[]'); renderHistory(); };
renderHistory();

// ---------- Geri oynatma ----------
function enterReplay() { if (!match || rec.length < 2) { toast('Önce bir maç oynat'); return; } running = false; $('bPause').textContent = '▶ Devam'; replay = { t: 0, idx: -1, play: true }; $('result').classList.remove('on'); $('rpSlider').max = String(rec.length - 1); $('replayBar').style.display = ''; $('bRpPlay').textContent = '⏸︎'; }
function exitReplay(silent) { if (!replay) return; replay = null; $('replayBar').style.display = 'none'; if (match && !silent && rec.length) match.applySnapshot(rec[rec.length - 1]); if (match) { for (const e of match.eggs) delete e._hidden; for (const rb of match.robots) rb._ledOverride = undefined; } }
$('bReplay').onclick = () => replay ? exitReplay() : enterReplay();
$('bRpPlay').onclick = () => { if (!replay) return; if (replay.t >= rec[rec.length - 1].t - 0.01) replay.t = 0; replay.play = !replay.play; $('bRpPlay').textContent = replay.play ? '⏸︎' : '▶'; };
$('rpSlider').oninput = () => { if (!replay) return; replay.play = false; $('bRpPlay').textContent = '▶'; replay.t = rec[+$('rpSlider').value].t; };
$('bRpExit').onclick = () => exitReplay();
// ---------- Ana döngü ----------
let acc = 0, realF = 1, lastF = 0, rec = [], replay = null;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastF) / 1000 || 0); lastF = ts;
  if (running && match) {
    const sp = +$('sSpeed').value, sdt = match.dt; acc += dt * sp; let n = Math.floor(acc / sdt); acc -= n * sdt; const t0 = performance.now(), simT0 = match.time;
    for (let i = 0; i < n; i++) { match.step(sdt); if (!$('cNoLimit').checked && match.isOver()) { endMatch(); break; } if (performance.now() - t0 > 28) { acc = 0; break; } }
    realF = realF * 0.9 + 0.1 * ((match.time - simT0) / Math.max(1e-3, dt));
    if (use3d && !frame._warned && match.time > 6 && realF < 0.55 * sp) { frame._slow = (frame._slow || 0) + dt; if (frame._slow > 4) { frame._warned = true; toast(`3B bu cihazda yavaş (gerçek hızın %${Math.round(realF / sp * 100)}'i). Ayarlardan önce "Grafik: Düşük", yetmezse "Fizik: 2B hızlı" seç.`); } } else frame._slow = 0;
    if (!rec.length || match.time - rec[rec.length - 1].t >= 0.05) { rec.push(match.snapshot()); if (rec.length > 6000) rec.splice(0, 1000); }
  }
  if (replay && match && rec.length) {
    if (replay.play) { replay.t += dt * +$('sSpeed').value; if (replay.t >= rec[rec.length - 1].t) { replay.t = rec[rec.length - 1].t; replay.play = false; $('bRpPlay').textContent = '▶'; } }
    let lo = 0, hi = rec.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (rec[mid].t <= replay.t) lo = mid; else hi = mid - 1; }
    if (replay.idx !== lo) { replay.idx = lo; match.applySnapshot(rec[lo]); $('rpSlider').value = String(lo); $('rpTime').textContent = fmtT(rec[lo].t) + ` · K ${rec[lo].sc.red} · M ${rec[lo].sc.blue}`; }
  }
  if (match) { if (use3d && view3d) view3d.render({ rays: $('cRays').checked, circuit: $('cCirc').checked, trail: $('cTrail').checked }); else draw2d(); if (ts - lastUi > 150) { lastUi = ts; updateUi(); } }
  requestAnimationFrame(frame);
}

// =====================================================================================
//                                  ROBOT DÜZENLEYİCİ
// =====================================================================================
let seg = 'kod';
const curProfile = () => byId($('selProfile').value) || profiles[0];
document.querySelectorAll('#seg button').forEach(b => b.onclick = () => { seg = b.dataset.s; document.querySelectorAll('#seg button').forEach(x => x.classList.toggle('on', x === b)); renderEditor(); });
document.querySelectorAll('.diger-menu .btn').forEach(b => b.addEventListener('click', () => setTimeout(() => { const d = b.closest('details'); if (d) d.open = false; }, 0)));
document.addEventListener('click', (e) => { for (const d of document.querySelectorAll('details.diger[open]')) if (!d.contains(e.target)) d.open = false; });
$('selProfile').onchange = () => { LS.set('mebsim3_duzenlenen', $('selProfile').value); if (byId($('selProfile').value)) $('selCheck').value = $('selProfile').value; renderEditor(); };
$('pName').oninput = () => { curProfile().ad = $('pName').value; saveProfiles(); fillProfileSelects(); };
$('pDesc').oninput = () => { curProfile().aciklama = $('pDesc').value; saveProfiles(); };
$('bNew').onclick = () => robotunuTanit(DEFAULT_PROFILES[0], true);
$('bWizard').onclick = () => robotunuTanit(curProfile());
$('bDup').onclick = async () => { const s = curProfile(); const p = deepCopy(s); p.id = newId(); p.ad = s.ad + ' (kopya)'; const raw = await idb.get(s.id); if (raw) await idb.put(p.id, raw); profiles.push(p); saveProfiles(); fillProfileSelects(); $('selProfile').value = p.id; renderEditor(); };
$('bDel').onclick = () => { if (profiles.length < 2) { toast('Son profil silinemez'); return; } const p = curProfile(); if ($('bDel').dataset.arm !== p.id) { $('bDel').dataset.arm = p.id; $('bDel').textContent = 'Emin misin? Tekrar bas'; setTimeout(() => { $('bDel').dataset.arm = ''; $('bDel').textContent = 'Sil'; }, 3000); return; } profiles = profiles.filter(x => x !== p); idb.del(p.id); saveProfiles(); fillProfileSelects(); $('bDel').textContent = 'Sil'; renderEditor(); toast(p.ad + ' silindi'); };
$('bUndo').onclick = () => { if (!undoStack.length) { toast('Geri alınacak değişiklik yok'); return; } const cur = $('selProfile').value; const prev = undoStack.pop(); try { const restored = JSON.parse(prev); for (const p of restored) { const old = byId(p.id); if (old && old._stl !== undefined) Object.defineProperty(p, '_stl', { value: old._stl, writable: true, configurable: true, enumerable: false }); } profiles = restored; lastSaved = prev; LS.set('mebsim3_profiller', prev); fillProfileSelects(); if (byId(cur)) $('selProfile').value = cur; renderEditor(); dirty = true; toast('Son değişiklik geri alındı'); } catch (e) { toast('Geri alınamadı'); } };
$('bDefaults').onclick = () => { let n = 0; for (const d of DEFAULT_PROFILES) { const c = deepCopy(d); if (profiles.some(p => p.id === c.id)) { c.id = newId(); c.ad = d.ad + ' (güncel örnek)'; } profiles.push(c); n++; } saveProfiles(); fillProfileSelects(); renderEditor(); toast(n + ' hazır örnek profil eklendi (seninkiler silinmedi)'); };
$('bExport').onclick = () => { const txt = JSON.stringify(curProfile(), null, 1); try { navigator.clipboard.writeText(txt).then(() => toast('Profil JSON panoya kopyalandı'), () => toast('Kopyalanamadı')); } catch (e) { toast('Kopyalanamadı'); } };
$('fImport').onchange = () => { const f = $('fImport').files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const p = JSON.parse(SIM.stripJsonComments(String(r.result))); p.id = newId(); profiles.push(p); saveProfiles(); fillProfileSelects(); $('selProfile').value = p.id; renderEditor(); toast((p.ad || 'Profil') + ' içe aktarıldı'); } catch (e) { toast('JSON okunamadı: ' + e.message); } }; r.readAsText(f); $('fImport').value = ''; };

// küçük form yardımcıları
const num = (v) => v === '' || v == null ? null : +String(v).replace(',', '.');
function fld(obj, key, label, opt = {}) {
  const type = opt.type || 'number'; let inp;
  if (type === 'select') { inp = h('select', {}, ...Object.entries(opt.options).map(([v, t]) => h('option', { value: v }, t))); inp.value = obj[key] ?? opt.def ?? ''; }
  else if (type === 'check') { inp = h('input', { type: 'checkbox' }); inp.checked = !!obj[key]; const l = h('label', { class: 'chk' }, inp, label); inp.onchange = () => { obj[key] = inp.checked; saveProfiles(); opt.after && opt.after(); }; return l; }
  else { inp = h('input', { type: type === 'number' ? 'number' : 'text', step: opt.step || 'any', placeholder: opt.ph || '' }); inp.value = obj[key] ?? ''; if (opt.w) inp.style.width = opt.w; }
  inp.onchange = () => { obj[key] = type === 'number' ? num(inp.value) : (opt.pin ? (inp.value.trim() === '' ? null : (/^\d+$/.test(inp.value.trim()) ? +inp.value.trim() : inp.value.trim())) : inp.value); saveProfiles(); opt.after && opt.after(); };
  return h('label', { class: 'f' }, label, inp);
}
const pinFld = (obj, key, label) => fld(obj, key, label, { type: 'text', pin: true, w: '86px', ph: 'ör. 7, A0' });
const card = (title, ...kids) => h('div', { class: 'card' }, title ? h('h2', {}, title) : null, ...kids);

function renderEditor() {
  if (tab !== 'robotlar') return; const p = curProfile(); if (!p) return;
  $('pName').value = p.ad || ''; $('pDesc').value = p.aciklama || '';
  for (const s of ['kod', 'mekanik', 'devre']) $('sec' + s[0].toUpperCase() + s.slice(1)).style.display = s === seg ? '' : 'none';
  if (seg === 'kod') renderKod(p); if (seg === 'mekanik') renderMekanik(p); if (seg === 'devre') renderDevre(p);
}
/* Arduino C++ sözdizimi renklendirme (yol haritası 0.3.10): textarea'nın yazısı saydam, arkasındaki <pre> boyalı.
   Yazma ve imleç tamamen textarea'da kalır; boyama yalnızca görüntüdür. Çok uzun dosyada (>150 KB) kapanır. */
const SX_KW = new Set('if else for while do switch case default break continue return goto sizeof new delete this true false nullptr NULL struct class enum union typedef public private protected static const volatile extern inline virtual operator template typename using namespace'.split(' '));
const SX_TIP = new Set('void bool boolean char byte int long short float double unsigned signed word size_t String uint8_t int8_t uint16_t int16_t uint32_t int32_t uint64_t int64_t auto Servo SoftwareSerial Adafruit_NeoPixel'.split(' '));
const SX_ARD = new Set('setup loop pinMode digitalWrite digitalRead analogWrite analogRead delay delayMicroseconds millis micros pulseIn pulseInLong map constrain min max abs random randomSeed tone noTone attachInterrupt detachInterrupt digitalPinToInterrupt Serial Serial1 Serial2 Serial3 Wire EEPROM HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN CHANGE RISING FALLING A0 A1 A2 A3 A4 A5 A6 A7 A8 A9 A10 A11 A12 A13 A14 A15 PI bitSet bitClear bitRead bitWrite highByte lowByte sq sqrt pow sin cos'.split(' '));
const SX_RE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|(?![\s\S])))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(^[ \t]*#[^\n]*)|(\b(?:0[xX][0-9a-fA-F]+|0[bB][01]+|B[01]{1,8}(?![\w])|\d+\.?\d*(?:[eE][+-]?\d+)?)[uUlLfF]*\b)|([A-Za-z_]\w*)/gm;
function sxBoya(kod) {
  const kac = (x) => x.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'); let out = '', son = 0, m; SX_RE.lastIndex = 0;
  while ((m = SX_RE.exec(kod))) { if (m.index > son) out += kac(kod.slice(son, m.index)); const t = m[0]; let c = null;
    if (m[1]) c = 'sx-yorum'; else if (m[2]) c = 'sx-yazi'; else if (m[3]) c = 'sx-on'; else if (m[4]) c = 'sx-sayi'; else c = SX_KW.has(t) ? 'sx-kw' : SX_TIP.has(t) ? 'sx-tip' : SX_ARD.has(t) ? 'sx-ard' : null;
    out += c ? `<span class="${c}">${kac(t)}</span>` : kac(t); son = m.index + t.length; if (!t.length) SX_RE.lastIndex++; }
  return out + kac(kod.slice(son));
}
// ---------- Kod düzenleyici (satır numaralı, renkli) ----------
function makeEditor(ta) {
  const gut = h('pre', { class: 'gutter', 'aria-hidden': 'true' }); const boya = h('pre', { class: 'kod-renk', 'aria-hidden': 'true' });
  const alan = h('div', { class: 'kod-alan' }, boya, ta); const el = h('div', { class: 'editor' }, gut, alan); let marked = null, sonKod = null;
  const kaydir = () => { gut.scrollTop = ta.scrollTop; boya.scrollTop = ta.scrollTop; boya.scrollLeft = ta.scrollLeft; };
  const renkle = () => { const v = ta.value; if (v === sonKod) return; sonKod = v; const acik = v.length < 150000; alan.classList.toggle('boyali', acik); if (acik) { try { boya.innerHTML = sxBoya(v) + '\n'; } catch (e) { alan.classList.remove('boyali'); } } };
  const upd = () => { const n = ta.value.split('\n').length; let s = ''; for (let k = 1; k <= n; k++) s += (k === marked ? '▶' : '') + k + '\n'; gut.textContent = s; renkle(); kaydir(); };
  ta.addEventListener('input', upd); ta.addEventListener('scroll', kaydir); ta.addEventListener('focus', upd); setTimeout(upd, 0);
  return { el, yenile: upd, mark(ln) { marked = ln; upd(); if (ln) { const pos = ta.value.split('\n').slice(0, ln - 1).join('\n').length + 1; ta.focus(); ta.setSelectionRange(pos, pos + (ta.value.split('\n')[ln - 1] || '').length); const lh = 19.5; ta.scrollTop = Math.max(0, (ln - 5) * lh); kaydir(); } } };
}
// Söz dizimi hatasının satırını bul (kodu çalıştırmadan, tarayıcının ayrıştırıcısıyla)
function syntaxLine(js) {
  let line = null; const onErr = (ev) => { line = ev.lineno; ev.preventDefault(); };
  try { window.addEventListener('error', onErr); const sc = document.createElement('script'); sc.textContent = 'function __mebKontrol(){with({}){\n' + js + '\n}}'; document.head.appendChild(sc); sc.remove(); } catch (e) { } finally { window.removeEventListener('error', onErr); }
  return line ? Math.max(1, line - 1) : null;
}
// ---------- KOD ----------
function renderKod(p) {
  const root = $('secKod'); root.innerHTML = ''; p.kartlar = p.kartlar && p.kartlar.length ? p.kartlar : [{ id: 'ana', tip: 'Uno', kod: '' }];
  p.kartlar.forEach((b, i) => {
    const msg = h('div', { class: 'msg' }); const ta = h('textarea', { spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off' }); ta.value = b.kod || '';
    ta.oninput = () => { b.kod = ta.value; saveProfiles(); }; ta.onkeydown = (e) => { if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); b.kod = ta.value; saveProfiles(); ed.yenile(); } };
    const file = h('input', { type: 'file', accept: '.ino,.cpp,.c,.h,.txt', hidden: true }); file.onchange = () => { const f = file.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { ta.value = b.kod = String(r.result); saveProfiles(); ed.yenile(); toast(f.name + ' yüklendi'); }; r.readAsText(f); };
    const ed = makeEditor(ta);
    const check = () => { try { const fakeM = { robots: [], eggs: [], time: 0, zoneOf: () => null }; const rb = new SIM.Robot(p, 'red', fakeM); rb.reset({ x: 1, y: 1, th: 0 }); const rt = new SIM.Runtime(fakeM, rb, i); SIM.compile(b.kod, rt.api()); const lw = SIM.lint(b.kod); if (lw.length) { msg.className = 'msg err'; msg.textContent = lw.slice(0, 6).map(l => `Satır ${l.line}: ${l.msg}`).join('\n') + '\n(Arduino IDE bu hatalarla derlemez; simülatör yine de çalıştırabilir.)'; ed.mark(lw[0].line); } else { msg.className = 'msg ok'; msg.textContent = 'Derlendi ✓ (söz dizimi doğru)'; ed.mark(null); } }
      catch (e) { const ln = e.js ? syntaxLine(e.js) : null; msg.className = 'msg err'; msg.textContent = e.message + (ln ? `\n→ yaklaşık satır ${ln}` : ''); ed.mark(ln); } };
    root.append(card(null,
      h('div', { class: 'row', style: 'margin-top:0' }, h('strong', {}, p.kartlar.length > 1 ? `Kart ${i + 1}` : 'Arduino kodu'),
        fld(b, 'id', 'Kart adı', { type: 'text', w: '110px' }), fld(b, 'tip', 'Kart', { type: 'select', options: Object.fromEntries(Object.entries(BOARDS).map(([k, v]) => [k, v.ad])) }),
        h('label', { class: 'btn sm' }, '.ino aç', file), h('button', { class: 'btn sm', on: { click: check } }, 'Derle'),
        p.kartlar.length > 1 ? h('button', { class: 'btn sm danger', on: { click: () => { p.kartlar.splice(i, 1); saveProfiles(); renderKod(p); } } }, 'Kartı kaldır') : null),
      msg, ed.el));
  });
  const links = h('textarea', { class: 'short', placeholder: 'mega:A0 - nano:A0' }); links.value = (p.kart_baglantilari || []).map(x => Array.isArray(x) ? x.join(' - ') : x).join('\n');
  links.onchange = () => { p.kart_baglantilari = links.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => l.split(/\s*(?:<->|↔|-|,)\s*/)); saveProfiles(); };
  root.append(card('Kartlar', h('div', { class: 'row' }, h('button', { class: 'btn sm', on: { click: () => { p.kartlar.push({ id: 'kart' + (p.kartlar.length + 1), tip: 'Nano', kod: 'void setup() {\n}\n\nvoid loop() {\n}\n' }); saveProfiles(); renderKod(p); } } }, '+ Kart ekle (iki Arduino)')),
    p.kartlar.length > 1 ? h('div', {}, h('p', { class: 'hint' }, 'Kartlar arası teller (her satıra bir tel): kartAdı:pin - kartAdı:pin'), links) : h('p', { class: 'hint' }, 'Robotta iki Arduino varsa (ör. Mega + Nano) ikinci kartı ekle; aralarındaki telleri burada tanımlarsın, kartlar birbirinin pinini okuyabilir.')));
}
// ---------- MEKANİK ----------
/* Uzun sayfaları bölümle: kart başlığına dokununca katlanır, üstte bölümlere atlama düğmeleri. Telefonda ayrıntılı bölümler kapalı başlar; seçim hatırlanır. */
function bolumle(root, anahtar, acikBaslar) {
  let durum = {}; try { durum = JSON.parse(LS.get('mebsim3_bolum_' + anahtar) || '{}'); } catch (e) { }
  const kartlar = [...root.children].filter(c => c.classList.contains('card') && c.querySelector(':scope > h2')); if (kartlar.length < 4) return;
  const dar = innerWidth < 760; const bar = h('div', { class: 'bolum-bar', role: 'navigation', 'aria-label': 'Bölümler' });
  for (const c of kartlar) { const h2 = c.querySelector(':scope > h2'); const ad = h2.textContent.replace(/\s*\(.*$/, '').trim();
    const acik = ad in durum ? durum[ad] : (!dar || acikBaslar.some(x => ad.startsWith(x))); c.classList.toggle('kapali', !acik);
    h2.classList.add('katla'); h2.setAttribute('role', 'button'); h2.tabIndex = 0; h2.setAttribute('aria-expanded', String(acik));
    const degis = () => { const a = c.classList.toggle('kapali') === false; h2.setAttribute('aria-expanded', String(a)); durum[ad] = a; LS.set('mebsim3_bolum_' + anahtar, JSON.stringify(durum)); };
    h2.onclick = degis; h2.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); degis(); } };
    bar.append(h('button', { class: 'chip', on: { click: () => { if (c.classList.contains('kapali')) degis(); c.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } } }, ad)); }
  root.prepend(bar);
}
function renderMekanik(p) {
  const root = $('secMekanik'); root.innerHTML = ''; const M = p.mekanik = p.mekanik || {};
  M.tekerlek = M.tekerlek || {}; M.motor = M.motor || {}; M.pil = M.pil || {}; M.agirlik_merkezi = M.agirlik_merkezi || {}; M.acil_stop = M.acil_stop || null;
  const T = M.tekerlek, Mo = M.motor;
  const rerender = () => renderMekanik(p);
  root.append(card('Gövde', h('div', { class: 'fields' }, fld(M, 'kutle_kg', 'Toplam kütle (kg)'), fld(M, 'hava_cda_cm2', 'Hava direnci CdA (cm², boş = tahmin)'), fld(M.agirlik_merkezi, 'z_cm', 'Ağırlık merkezi yüksekliği (cm)'), fld(M.agirlik_merkezi, 'x_cm', 'Ağırlık merkezi x (cm, boş = otomatik)'))));
  const tc = card('Tekerlekler', h('div', { class: 'fields' }, fld(T, 'lastik', 'Lastik', { type: 'select', options: Object.fromEntries(Object.entries(TIRES).map(([k, v]) => [k, v.ad])), def: 'kaucuk', after: rerender }), fld(T, 'cap_cm', 'Çap (cm)'), fld(T, 'genislik_cm', 'Genişlik (cm)'), fld(T, 'iz_cm', 'İki teker arası (cm)'), fld(T, 'x_cm', T.adet == 4 ? 'Tekerlerin ortası x (cm)' : 'Teker ekseni x (cm)'), fld(T, 'adet', 'Teker sayısı', { type: 'select', options: { 2: '2 teker + sarhoş teker', 4: '4 teker (hepsi motorlu)' }, def: '2', after: rerender }), ...(T.adet == 4 ? [fld(T, 'dingil_cm', 'Ön-arka teker arası (cm)')] : [])),
    T.adet == 4 ? h('p', { class: 'hint' }, '4 tekerli robot dönerken tekerler yana kayar (kızaklı dönüş). Ön-arka teker arası büyüdükçe dönmek zorlaşır; simülasyon bunu hesaplar.') : '');
  if (T.lastik === 'ozel') tc.append(h('div', { class: 'fields', style: 'margin-top:10px' }, fld(T, 'mu_statik', 'Statik sürtünme μs'), fld(T, 'mu_kinetik', 'Kayma sürtünmesi μk'), fld(T, 'yuvarlanma', 'Yuvarlanma direnci')));
  else { const t = TIRES[T.lastik || 'kaucuk']; if (t) tc.append(h('p', { class: 'hint' }, `Sunta zeminde: μs ≈ ${t.muS}, μk ≈ ${t.muK}, yuvarlanma ≈ ${t.crr}`)); }
  root.append(tc);
  const hasCaster = M.sarhos_teker !== null; M.sarhos_teker = M.sarhos_teker === null ? null : (M.sarhos_teker || {});
  const cc = card('Sarhoş teker', h('label', { class: 'chk' }, Object.assign(h('input', { type: 'checkbox' }), { checked: hasCaster, onchange: (e) => { M.sarhos_teker = e.target.checked ? { x_cm: -8, y_cm: 0, cap_cm: 1.6 } : null; saveProfiles(); rerender(); } }), 'Sarhoş teker var'));
  if (hasCaster) cc.append(h('div', { class: 'fields', style: 'margin-top:8px' }, fld(M.sarhos_teker, 'x_cm', 'x (cm)'), fld(M.sarhos_teker, 'y_cm', 'y (cm)'), fld(M.sarhos_teker, 'cap_cm', 'Bilye çapı (cm)')));
  root.append(cc);
  const mc = card('Motorlar ve pil', h('div', { class: 'fields' }, fld(Mo, 'model', 'Motor', { type: 'select', options: Object.fromEntries(Object.entries(MOTORS).map(([k, v]) => [k, v.ad])), def: 'TT 1:48 6V', after: rerender }), fld(M.pil, 'volt', 'Pil gerilimi (V)'), fld(M.pil, 'tip', 'Pil tipi', { type: 'select', options: Object.fromEntries(Object.entries(SIM.BATTERIES).map(([k, v]) => [k, v.ad])), def: Math.abs((+M.pil.volt || 7.4) - 9) < 0.6 ? 'pil9v' : 'liion' }), fld(M.pil, 'mah', 'Kapasite (mAh)')),
    h('p', { class: 'hint' }, 'Pilin iç direnci hesaplanır: motorlar zorlanınca (itişme, duvara dayanma) gerilim düşer ve robot yavaşlar; maç boyunca pil de azalır. 9 V kare piller motor için çok zayıftır.'));
  if (Mo.model === 'ozel') mc.append(h('div', { class: 'fields', style: 'margin-top:10px' }, fld(Mo, 'volt', 'Nominal gerilim (V)'), fld(Mo, 'rpm', 'Boşta devir (rpm)'), fld(Mo, 'tork_kgcm', 'Kilitlenme torku (kg·cm)'), fld(Mo, 'surtunme_kgcm', 'İç sürtünme (kg·cm)')));
  else { const mm = MOTORS[Mo.model]; if (mm) mc.append(h('p', { class: 'hint' }, `${mm.volt} V'ta ≈ ${mm.rpm} rpm, kilitlenme torku ≈ ${mm.tork} kg·cm (redüktör çıkışı, yaklaşık değer).`)); }
  root.append(mc);
  root.append(gerceklikCard(p), calibCard(p, M, rerender), videoIzCard(p));
  root.append(hazneCard(p, M));
  const st = card('Acil stop butonu', h('label', { class: 'chk' }, Object.assign(h('input', { type: 'checkbox' }), { checked: !!M.acil_stop, onchange: (e) => { M.acil_stop = e.target.checked ? { x: 0, y: 0, z: 9 } : null; saveProfiles(); rerender(); } }), 'Var (kurallar gereği zorunlu)'));
  if (M.acil_stop) st.append(h('div', { class: 'fields', style: 'margin-top:8px' }, fld(M.acil_stop, 'x', 'x (cm)'), fld(M.acil_stop, 'y', 'y (cm)'), fld(M.acil_stop, 'z', 'Montaj yüksekliği (cm)')));
  root.append(st);
  // 3D model
  M.model3d = M.model3d || null; const md = M.model3d;
  const stlFile = h('input', { type: 'file', accept: '.stl,.obj,.glb,.gltf', hidden: true });
  stlFile.onchange = async () => { const f = stlFile.files[0]; if (!f) return; const buf = await f.arrayBuffer();
    try { const objs = SIM.parseModel(buf, f.name); if (!objs.length) throw new Error('modelde üçgen yok'); await idb.put(p.id, { buf, name: f.name });
      let bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const o of objs) for (let i = 0; i < o.pos.length; i += 3) for (let k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], o.pos[i + k]); bb[k + 3] = Math.max(bb[k + 3], o.pos[i + k]); } const ext = [bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]]; const isY = ext[1] < ext[2] * 0.85 && ext[1] <= ext[0]; const big = Math.max(...ext); const unit = big > 80 ? 1 : big > 8 ? 10 : 1000; const roller = {}; for (const o of objs) roller[o.name] = SIM.guessRole(o.name);
      M.model3d = Object.assign({ var: true, olcek_mm: unit, dx: isY ? 90 : 0, dy: 0, dz: 0, x_cm: 0, y_cm: 0, z_cm: 0, carpisma: false, kutulari_gizle: false, renk: '#9aa5b1' }, M.model3d || {}, { var: true, dosya: f.name, roller, dx: isY ? 90 : 0, olcek_mm: unit });
      saveProfiles(); await attachSTL(p); toast(`${f.name}: ${objs.length} parça okundu`); rerender(); } catch (e) { toast('Model okunamadı: ' + e.message); } };
  const mc3 = card('3D iskelet ve devre modeli', h('p', { class: 'hint' }, 'STL (tek parça), OBJ veya GLB (parça adlarıyla) yükleyebilirsin. Parça adları korunursa (ör. "Arduino Uno", "HC-SR04", "Sol teker") uygulama her parçanın ne olduğunu tahmin eder ve sensör, kart ve tekerlerin yerini modelden alır. Robotun önü +x, solu +y, yukarısı +z olmalı.'),
    h('div', { class: 'row' }, h('label', { class: 'btn sm' }, md && md.var ? 'Modeli değiştir' : 'Model yükle (STL/OBJ/GLB)', stlFile), md && md.var ? h('span', { class: 'hint' }, md.dosya) : null, md && md.var ? h('button', { class: 'btn sm danger', on: { click: async () => { M.model3d = null; await idb.del(p.id); p._stl = null; saveProfiles(); rerender(); } } }, 'Kaldır') : null));
  if (md && md.var) {
    const after = async () => { await attachSTL(p); rerender(); };
    mc3.append(h('div', { class: 'fields' }, fld(md, 'olcek_mm', 'Birim (1 = mm, 10 = cm, 1000 = m)', { after }), fld(md, 'dx', 'Döndür X°', { after }), fld(md, 'dy', 'Döndür Y°', { after }), fld(md, 'dz', 'Döndür Z°', { after }), fld(md, 'x_cm', 'Kaydır x (cm)', { after }), fld(md, 'y_cm', 'Kaydır y (cm)', { after }), fld(md, 'z_cm', 'Taban yüksekliği (cm)', { after }), fld(md, 'renk', 'Renk', { type: 'text', w: '90px' })),
      h('div', { class: 'row' }, fld(md, 'carpisma', 'Çarpışmada dış kabuğu kullan (3B)', { type: 'check' }), fld(md, 'kutulari_gizle', 'Kutuları gizle', { type: 'check' }), fld(md, 'seffaf', 'Yarı saydam', { type: 'check' })));
    if (p._stl) {
      const b = p._stl.bbox; mc3.append(h('p', { class: 'hint' }, `Model boyutu: ${((b[3] - b[0]) * 100).toFixed(1)} × ${((b[4] - b[1]) * 100).toFixed(1)} × ${((b[5] - b[2]) * 100).toFixed(1)} cm (uzunluk × genişlik × yükseklik). Değerler mantıksızsa birimi veya döndürmeyi değiştir.`));
      const objs = p._stl.objects || []; md.roller = md.roller || {};
      if (objs.length > 1) {
        const sens = ((p.devre || {}).sensorler || []);
        const roleOpts = { govde: 'Gövde (çarpışma kutusu)', gorsel: 'Sadece görsel', kart: 'Elektronik kart', teker: 'Teker', sarhos: 'Sarhoş teker', led: 'Köşe LED\'i', stop: 'Acil stop', yoksay: 'Yok say' };
        sens.forEach((s, i) => { roleOpts['sensor#' + i] = 'Sensör: ' + (s.ad || s.tip); });
        const resolve = (r) => { if (r && r.startsWith('sensor:')) { const t = r.slice(7); const used = new Set(Object.values(md.roller)); const i = sens.findIndex((s, k) => String(s.tip).toUpperCase() === t && !used.has('sensor#' + k)); return i >= 0 ? 'sensor#' + i : 'gorsel'; } return r || 'govde'; };
        for (const o of objs) md.roller[o.name] = resolve(md.roller[o.name]);
        const tb = h('tbody'); objs.forEach(o => { const sel = h('select', {}, ...Object.entries(roleOpts).map(([k, v]) => h('option', { value: k }, v))); sel.value = md.roller[o.name] in roleOpts ? md.roller[o.name] : 'govde'; sel.onchange = () => { md.roller[o.name] = sel.value; saveProfiles(); };
          const bb = o.bbox; tb.append(h('tr', {}, h('td', {}, o.name), h('td', {}, `${((bb[3] - bb[0]) * 100).toFixed(1)}×${((bb[4] - bb[1]) * 100).toFixed(1)}×${((bb[5] - bb[2]) * 100).toFixed(1)}`), h('td', {}, sel))); });
        const boxes = h('input', { type: 'checkbox' }); boxes.checked = true;
        mc3.append(h('h3', {}, `Modeldeki parçalar (${objs.length})`), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Parça'), h('th', {}, 'Boyut (cm)'), h('th', {}, 'Bu nedir?'))), tb)),
          h('div', { class: 'row' }, h('label', { class: 'chk' }, boxes, 'Gövde çarpışma kutularını modelden oluştur'), h('button', { class: 'btn pri sm', on: { click: () => { const n = applyModel(p, boxes.checked); saveProfiles(); rerender(); toast(n + ' değer modelden alındı'); } } }, 'Yerleşimi modelden uygula')));
      }
    }
  }
  root.append(mc3);
  // Parçalar
  M.parcalar = M.parcalar || [];
  const cols = [['ad', 'Ad', 'text'], ['x', 'x'], ['y', 'y'], ['uzunluk', 'Uzunluk'], ['genislik', 'Genişlik'], ['z0', 'Alt z'], ['z1', 'Üst z'], ['renk', 'Renk', 'text']];
  const gorselSay = M.parcalar.filter(pt => pt.gorsel).length; /* ayrıntılı modelde 150+ görsel parça tabloyu kullanılmaz yapıyordu: sadece çarpışan parçalar listelenir */
  const tb = h('tbody'); M.parcalar.forEach((pt, i) => { if (pt.gorsel) return; tb.append(h('tr', {}, ...cols.map(([k, , t]) => { const inp = h('input', { type: t === 'text' ? 'text' : 'number', step: 'any' }); inp.value = pt[k] ?? ''; inp.onchange = () => { pt[k] = t === 'text' ? inp.value : num(inp.value); saveProfiles(); }; return h('td', {}, inp); }),
    h('td', {}, pt.servo_pin != null ? h('span', { class: 'hint', title: 'Servo ile döner' }, '⟳') : null, h('button', { class: 'btn sm danger', on: { click: () => { M.parcalar.splice(i, 1); saveProfiles(); rerender(); } } }, '×')))); });
  const json = h('textarea', { class: 'short' }); json.value = JSON.stringify(M.parcalar, null, 1);
  root.append(card('Gövde parçaları (çarpışma kutuları, cm)', h('p', { class: 'hint' }, 'x = ileri, y = sola, merkez = robot ortası. Alt z ≥ 2 cm olan parçanın altından yumurta geçer, ≥ 8 cm olan duvarın üstünden geçer.'),
    h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...cols.map(c => h('th', {}, c[1])), h('th'))), tb)),
    gorselSay ? h('p', { class: 'hint' }, `Ayrıca ${gorselSay} görsel ayrıntı parçası ve ${(M.kablolar || []).length} kablo var (sadece 3B görünüş içindir, çarpışmaz). Onları aşağıdaki JSON alanından düzenleyebilirsin.`) : null,
    h('div', { class: 'row' }, h('button', { class: 'btn sm', on: { click: () => { M.parcalar.push({ ad: 'Yeni parça', x: 0, y: 0, uzunluk: 5, genislik: 5, z0: 3, z1: 6, renk: '#94a3b8' }); saveProfiles(); rerender(); } } }, '+ Parça ekle')),
    h('details', {}, h('summary', {}, 'Gelişmiş: parçaları JSON olarak düzenle (servo ile dönen kapak vb.)'), h('p', { class: 'hint' }, 'Servo ile dönen parça: "servo_pin": 3, "pivot": [x, y], "aci_ofset": derece, "yon": 1 veya -1. "kati": false → sadece görsel. "sekil": "silindir".'), json,
      h('button', { class: 'btn sm', on: { click: () => { try { M.parcalar = JSON.parse(json.value); saveProfiles(); rerender(); toast('Parçalar güncellendi'); } catch (e) { toast('JSON hatası: ' + e.message); } } } }, 'Uygula'))));
}
const _renderMekanik0 = renderMekanik; renderMekanik = (p) => { _renderMekanik0(p); bolumle($('secMekanik'), 'mekanik', ['Gövde', 'Tekerlek', 'Motor']); };
const HAZNE_ORNEK = { var: true, agiz: { x0: 9, x1: 16, y0: -4.5, y1: 4.5 },
  kurallar: [{ servo: '10', min: 150, max: 180, hedef: 'bizim' }, { servo: '10', min: 0, max: 30, hedef: 'disari' }],
  bolmeler: [{ ad: 'bizim', kapasite: 5, kapak: '9', acik_min: 60, acik_max: 180, cikis: { x: -15, y: 0 } }], disari: { x: 4, y: -14, hiz_cms: 40 } };

function taslakAlan(obj, key, label, opt = {}) {
  let input;
  if (opt.options) {
    input = h('select', {}, ...opt.options.map(([value, title]) => h('option', { value }, title)));
  } else {
    input = h('input', { type: opt.text ? 'text' : 'number', step: 'any', required: opt.required });
  }
  input.value = obj[key] ?? opt.def ?? '';
  input.oninput = () => {
    obj[key] = opt.text || opt.options ? input.value : num(input.value);
    if (opt.change) opt.change();
  };
  return h('label', { class: 'f' }, label, input);
}

function robotCizimi(parent, M, body, hazne, teker) {
  const canvas = h('canvas', { width: 620, height: 320, class: 'robot-cizim', role: 'img',
    'aria-label': 'Robotun üstten görünümü. Ön sağda, robotun solu yukarıda.' });
  parent.append(canvas);
  const draw = () => {
    const { width, height } = canvas;
    const g = canvas.getContext('2d');
    if (!g) return;
    const T = M.tekerlek || {};
    const x0 = +body.x || 0, y0 = +body.y || 0;
    const L = +body.uzunluk || 19, W = +(body.genislik ?? body.uzunluk) || 14;
    const d = +T.cap_cm || 6.5, w = +T.genislik_cm || 2.5, track = +T.iz_cm || 15;
    const ax = +T.x_cm || 0, base = +T.adet === 4 ? (+T.dingil_cm || 12) / 2 : 0;
    const H = hazne?.var ? hazne : null;
    const A = H?.agiz;
    const pts = H ? [H.disari, ...H.bolmeler.map(b => b.cikis)] : [];
    const scale = Math.min(520 / (2 * Math.max(10, Math.abs(x0) + L / 2, Math.abs(ax) + base + d / 2,
      Math.abs(A?.x0 || 0), Math.abs(A?.x1 || 0), ...pts.map(p => Math.abs(p.x || 0)))),
    230 / (2 * Math.max(8, Math.abs(y0) + W / 2, (track + w) / 2, Math.abs(A?.y0 || 0),
      Math.abs(A?.y1 || 0), ...pts.map(p => Math.abs(p.y || 0)))));
    const px = x => width / 2 + x * scale;
    const py = y => height / 2 - y * scale;
    const rect = (x, y, l, b, color) => {
      g.fillStyle = color;
      g.fillRect(px(x - l / 2), py(y + b / 2), l * scale, b * scale);
    };
    const text = (s, x, y, color = tk('--metin')) => {
      g.fillStyle = color;
      g.font = '650 17px ' + tk('--yazi', 'system-ui');
      g.textAlign = 'center';
      g.fillText(s, x, y, 155);
    };
    g.fillStyle = tk('--yuzey-2');
    g.fillRect(0, 0, width, height);
    rect(x0, y0, L, W, 'rgba(110,150,215,.42)');
    if (teker) {
      for (const x of base ? [ax - base, ax + base] : [ax])
        for (const y of [-track / 2, track / 2]) rect(x, y, d, w, tk('--metin'));
      if (!base && M.sarhos_teker !== null) {
        const C = M.sarhos_teker || {};
        g.fillStyle = tk('--soluk');
        g.beginPath();
        g.arc(px(C.x_cm ?? -8), py(C.y_cm || 0), Math.max(1, (C.cap_cm || 1.5) * scale / 2), 0, 2 * Math.PI);
        g.fill();
      }
      text('↔ Teker çapı', px(ax + base), py(-track / 2 - w / 2) + 22);
      text('↕ İz genişliği', px(ax), py(0) - 12);
    } else if (!H) {
      text('↔ Gövde boyu', px(x0), py(y0) - 12);
      text('↕ Gövde eni', px(x0), py(y0) + 14);
    }
    if (H) {
      rect((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, Math.abs(A.x1 - A.x0), Math.abs(A.y1 - A.y0), 'rgba(76,195,138,.45)');
      text('Ağız', px((A.x0 + A.x1) / 2), py((A.y0 + A.y1) / 2) - 5);
      pts.forEach((p, i) => {
        g.fillStyle = i ? tk('--bilgi') : tk('--mercan');
        g.beginPath();
        g.arc(px(p.x), py(p.y), 5, 0, 2 * Math.PI);
        g.fill();
        text(i ? H.bolmeler[i - 1].ad || 'Bölme' : 'Dışarı', px(p.x), py(p.y) + 20);
      });
    }
    text('+', px(0), py(0) + 6);
    text('Sol (+y)', width / 2, 23);
    text('Ön (+x) →', width - 58, height - 14);
  };
  draw();
  return draw;
}

function govdeParcasi(M) {
  const parts = (M.parcalar || []).filter(p => p.servo_pin == null && !p.pivot && p.kati !== false && (!p.sekil || p.sekil === 'kutu'));
  return parts.reduce((largest, p) => p.uzunluk * (p.genislik ?? p.uzunluk) >
    (largest?.uzunluk || 0) * (largest?.genislik ?? largest?.uzunluk ?? 0) ? p : largest, null);
}

function hazneFormu(profile, H) {
  const root = h('div');
  const M = profile.mekanik || {};
  const body = govdeParcasi(M) || {};
  const options = [['', 'Servo seç'], ...(profile.devre?.servolar || []).filter(s => s.pin != null)
    .map(s => [String(s.pin), (s.ad || 'Servo') + ' · ' + s.pin])];
  const render = () => {
    root.replaceChildren();
    const enabled = h('input', { type: 'checkbox' });
    enabled.checked = H.var;
    enabled.onchange = () => { H.var = enabled.checked; render(); };
    root.append(h('label', { class: 'chk' }, enabled, 'İç hazne var'));
    if (!H.var) return;
    const draw = robotCizimi(root, M, body, H, false);
    const n = (obj, key, label) => taslakAlan(obj, key, label, { change: draw });
    const row = (...fields) => h('div', { class: 'fields' }, fields);
    const btn = (s, fn) => h('button', { type: 'button', class: 'btn sm', on: { click: fn } }, s);
    const servo = (obj, key, label) => {
      const chosen = obj[key] == null ? '' : String(obj[key]);
      const resolve = pin => SIM.resolvePin(pin, profile.kartlar || []);
      const equivalent = options.find(([pin]) => pin && resolve(pin) != null && resolve(pin) === resolve(chosen));
      const value = equivalent?.[0] ?? chosen;
      const available = options.some(([pin]) => pin === value) ? options : [...options, [value, value + ' · Devre bölümünü kontrol et']];
      const input = h('select', {}, ...available.map(([value, title]) =>
        h('option', { value }, value || key !== 'kapak' ? title : 'Kapak servosu yok')));
      input.value = value;
      input.onchange = () => { obj[key] = input.value === '' ? null : input.value; };
      return h('label', { class: 'f' }, label, input);
    };
    const A = H.agiz;
    root.append(h('h3', {}, 'Yumurta giriş ağzı'), row(n(A, 'x0', 'Arka sınır x (cm)'), n(A, 'x1', 'Ön sınır x (cm)'),
      n(A, 'y0', 'Sağ sınır y (cm)'), n(A, 'y1', 'Sol sınır y (cm)')));
    root.append(h('h3', {}, 'Bölmeler'));
    for (const b of H.bolmeler) {
      const name = taslakAlan(b, 'ad', 'Bölme adı', { text: true, change: draw });
      name.querySelector('input').onblur = () => {
        for (const select of root.querySelectorAll('.hazne-hedef')) {
          const opt = [...select.options].find(o => o._bolme === b);
          if (!opt) continue;
          if (select.value === opt.value) select._kural.hedef = b.ad;
          opt.value = opt.textContent = b.ad;
        }
      };
      root.append(h('div', { class: 'item' }, row(name, n(b, 'kapasite', 'Kapasite (yumurta)'),
        servo(b, 'kapak', 'Kapak servosu'), n(b, 'acik_min', 'Açık en küçük açı (°)'), n(b, 'acik_max', 'Açık en büyük açı (°)'),
        n(b.cikis, 'x', 'Çıkış x (cm)'), n(b.cikis, 'y', 'Çıkış y (cm)'), n(b, 'aralik_ms', 'Çıkış aralığı (ms)')),
      btn('Bölmeyi kaldır', () => {
        H.bolmeler.splice(H.bolmeler.indexOf(b), 1);
        render();
      })));
    }
    root.append(btn('+ Bölme ekle', () => {
      let i = H.bolmeler.length + 1;
      while (H.bolmeler.some(b => b.ad === 'Bölme ' + i)) i++;
      H.bolmeler.push(SIM.hazneTaslagi({ bolmeler: [{ ad: 'Bölme ' + i }] }).bolmeler[0]);
      render();
    }));
    root.append(h('h3', {}, 'Ayırma kuralları'), h('p', { class: 'hint' }, 'Kurallar yukarıdan aşağıya denenir. Birden çok şart varsa aynı anda sağlanmaları gerekir.'));
    const kosul = (k, label) => [servo(k, 'servo', label), n(k, 'min', 'En küçük açı (°)'), n(k, 'max', 'En büyük açı (°)')];
    H.kurallar.forEach((k, i) => {
      const target = h('select', { class: 'hazne-hedef' }, h('option', { value: '' }, 'Hedef seç'), h('option', { value: 'disari' }, 'Dışarı at'),
        ...H.bolmeler.map(b => Object.assign(h('option', { value: b.ad }, b.ad), { _bolme: b })));
      target._kural = k;
      target.value = k.hedef;
      target.onchange = () => { k.hedef = target.value; };
      if (target.selectedIndex < 0) target.selectedIndex = 0;
      root.append(h('div', { class: 'item' }, h('strong', {}, (i + 1) + '. kural'),
        row(...kosul(k, 'Ayırma servosu'), h('label', { class: 'f' }, 'Hedef', target)),
        k.ve ? row(...kosul(k.ve, 'İkinci servo')) : null,
        h('div', { class: 'row' }, btn(k.ve ? 'İkinci şartı kaldır' : '+ İkinci şart ekle', () => {
          k.ve = k.ve ? null : { servo: null, min: 0, max: 180 }; render();
        }), i ? btn('Yukarı taşı', () => {
          [H.kurallar[i - 1], H.kurallar[i]] = [H.kurallar[i], H.kurallar[i - 1]]; render();
        }) : null, btn('Kuralı kaldır', () => { H.kurallar.splice(i, 1); render(); }))));
    });
    root.append(btn('+ Kural ekle', () => {
      H.kurallar.push({ servo: null, min: 0, max: 180, hedef: 'disari' }); render();
    }), h('h3', {}, 'Dışarı atma noktası'),
    row(n(H.disari, 'x', 'x (cm)'), n(H.disari, 'y', 'y (cm)'), n(H.disari, 'hiz_cms', 'Hız (cm/sn)')));
  };
  render();
  return root;
}

function hazneCard(p, M) {
  const draft = SIM.hazneTaslagi(M.hazne);
  const msg = h('div', { class: 'msg', role: 'status' });
  return card('İç hazne / ayıklayıcı', hazneFormu(p, draft),
    h('button', { type: 'button', class: 'btn sm', on: { click: () => {
      try {
        SIM.hazneDogrula(draft, p);
        M.hazne = deepCopy(draft);
        saveProfiles();
        msg.className = 'msg ok';
        msg.textContent = 'İç hazne ayarları kaydedildi.';
      } catch (e) {
        msg.className = 'msg err';
        msg.textContent = e.message;
      }
    } } }, 'Hazneyi kaydet'), msg);
}

function sensorOlcumKutusu(p, i, kaydet) {
  const code = h('textarea', { readonly: true, class: 'short', 'aria-label': 'Arduino ölçüm kodu' });
  const serial = h('textarea', { class: 'short', placeholder: 'Seri Monitör çıktısını buraya yapıştır', 'aria-label': 'Seri Monitör çıktısı' });
  const msg = h('div', { class: 'msg', role: 'status' });
  const box = h('details', {}, h('summary', {}, 'Seri Monitör ile otomatik kalibrasyon'));
  const controls = h('div', { hidden: true });
  const steps = h('ol');
  const help = h('p', { class: 'hint' });
  let plan;
  const button = (s, fn) => h('button', { type: 'button', class: 'btn sm', on: { click: fn } }, s);
  const report = (s, ok) => { msg.className = 'msg ' + (ok ? 'ok' : 'err'); msg.textContent = s; };
  box.append(button('Ölçüm kodu oluştur', () => {
    try {
      plan = SIM.sensorOlcumPlani(p, i);
      help.textContent = 'Motor beslemesini kapat. Ölçüm kodunu ' + plan.kart.id + ' (' + BOARDS[plan.kart.tip]?.ad +
        ') kartına yükle. Seri Monitör’ü 9600 baud ile aç. Yüzeyi sensörün önüne yerleştir ve listedeki numarayı gönder. Ölçüm bitince kendi yarışma kodunu yeniden yükle.';
      steps.replaceChildren(...plan.yuzeyler.map(([, label]) => h('li', {}, label)));
      code.value = plan.kod;
      controls.hidden = false;
      report('', true);
    } catch (e) {
      controls.hidden = true;
      report(e.message, false);
    }
  }), controls, msg);
  controls.append(help, code, button('Kodu kopyala', () => copyText(code.value)), steps, serial,
    button('Ölçümleri aktar', () => {
      try {
        const current = SIM.sensorOlcumPlani(p, i);
        if (current.etiket !== plan.etiket) throw new Error('Pinler değişti. Ölçüm kodunu yeniden oluştur.');
        const data = SIM.sensorOlcumleriniOku(serial.value, current);
        const sensor = p.devre.sensorler[i];
        sensor.kalibrasyon = { ...sensor.kalibrasyon, ...data };
        report(Object.keys(data).length + ' yüzey kalibre edildi.', true);
        kaydet();
      } catch (e) { report(e.message, false); }
    }));
  return box;
}

function robotunuTanit(source, yeni = false) {
  const p = deepCopy(source);
  const M = p.mekanik = p.mekanik || {};
  M.parcalar = M.parcalar || [];
  const currentBody = govdeParcasi(M);
  const body = currentBody || { ad: 'Gövde', x: 0, y: 0, z0: 2, uzunluk: 19, genislik: 14, z1: 9 };
  const yuv = (v) => Math.round((+v || 0) * 100) / 100; /* 0.3 - 0 = 0.30000000000000004 gibi kayan nokta artıkları ekranda çirkin görünüyordu */
  const bodyDraft = { genislik: yuv(body.genislik ?? body.uzunluk), uzunluk: yuv(body.uzunluk), yukseklik: yuv((body.z1 ?? 5) - (body.z0 ?? 0)) };
  const toplamYukseklik = yuv(Math.max(0, ...M.parcalar.map(q => +q.z1 || 0), (+(M.tekerlek || {}).cap_cm || 0)));
  const T = M.tekerlek = M.tekerlek || {};
  const draft = SIM.hazneTaslagi(M.hazne);
  if (yeni) {
    p.ad = 'Yeni robot';
    M.model3d = null;
    delete M.kalibrasyon;
    for (const s of p.devre?.sensorler || []) delete s.kalibrasyon;
  }
  const title = h('h2', { id: 'robotTanitBaslik' }, 'Robotunu tanıt');
  const dialog = h('dialog', { class: 'robot-sihirbaz', 'aria-labelledby': title.id });
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  let step = 0;
  const titles = ['Gövde ölçüleri', 'Tekerlek ölçüleri', 'İç hazne', 'Sensör kalibrasyonu'];
  const render = () => {
    dialog.replaceChildren(title);
    const label = h('h3', { tabindex: '-1' }, (step + 1) + ' / ' + titles.length + ' · ' + titles[step]);
    const msg = h('div', { class: 'msg err', role: 'alert' });
    const view = h('div');
    dialog.append(label, view, msg);
    const row = (...items) => h('div', { class: 'fields' }, items);
    let validate = () => {};
    const positive = (obj, keys) => {
      if (keys.some(k => !Number.isFinite(obj[k]) || obj[k] <= 0)) throw new Error('Ölçüleri sıfırdan büyük sayılarla doldur.');
    };
    if (step === 0) {
      const preview = { ...body, ...bodyDraft };
      const draw = robotCizimi(view, M, preview, null, false);
      const side = h('canvas', { width: 620, height: 99, class: 'robot-cizim', role: 'img', 'aria-label': 'Gövdenin yandan görünümü ve yüksekliği' });
      view.append(side);
      const redraw = () => {
        Object.assign(preview, bodyDraft);
        draw();
        const g = side.getContext('2d');
        if (!g) return;
        g.fillStyle = tk('--yuzey-2'); g.fillRect(0, 0, 620, 99);
        const l = Math.min(330, (bodyDraft.uzunluk || 19) * 11);
        const z = Math.min(65, (bodyDraft.yukseklik || 7) * 7);
        g.fillStyle = 'rgba(110,150,215,.42)'; g.fillRect(310 - l / 2, 80 - z, l, z);
        g.font = '650 17px ' + tk('--yazi', 'system-ui'); g.textAlign = 'center'; g.fillStyle = tk('--metin');
        g.fillText('↕ Gövde parçasının kalınlığı', 310, 70);
      };
      redraw();
      view.append(row(taslakAlan(p, 'ad', 'Robot adı', { text: true }),
        taslakAlan(bodyDraft, 'uzunluk', 'Gövde boyu (cm)', { change: redraw }),
        taslakAlan(bodyDraft, 'genislik', 'Gövde eni (cm)', { change: redraw }),
        taslakAlan(bodyDraft, 'yukseklik', 'Gövde parçasının kalınlığı (cm)', { change: redraw }),
        taslakAlan(M, 'kutle_kg', 'Robotun toplam kütlesi (kg)', { def: 1 })));
      view.append(h('p', { class: 'hint' }, `Gövde parçası robotun ana plakası/kutusudur. Robotun yerden en üst noktasına kadar toplam yüksekliği şu an ${toplamYukseklik} cm (kurala göre en fazla 30 cm).`));
      validate = () => {
        if (!p.ad?.trim()) throw new Error('Robot adını gir.');
        positive(bodyDraft, ['uzunluk', 'genislik', 'yukseklik']);
        if (M.kutle_kg !== undefined) positive(M, ['kutle_kg']);
        body.uzunluk = bodyDraft.uzunluk;
        body.genislik = bodyDraft.genislik;
        body.z1 = (body.z0 ?? 0) + bodyDraft.yukseklik;
        if (!M.parcalar.includes(body)) M.parcalar.push(body);
      };
    } else if (step === 1) {
      const draw = robotCizimi(view, M, body, null, true);
      const f = (key, label, def) => taslakAlan(T, key, label, { def, change: draw });
      view.append(row(taslakAlan(T, 'adet', 'Motorlu teker sayısı', { def: 2, options: [[2, '2 teker'], [4, '4 teker']], change: render }),
        f('cap_cm', 'Teker çapı (cm)', 6.5), f('genislik_cm', 'Teker genişliği (cm)', 2.5),
        f('iz_cm', 'Sol ve sağ teker merkezleri arası (cm)', 15), f('x_cm', 'Tekerlerin ortası x (cm)', 0),
        +T.adet === 4 ? f('dingil_cm', 'Ön ve arka teker merkezleri arası (cm)', 12) : null));
      if (+T.adet !== 4) {
        const caster = h('input', { type: 'checkbox' });
        caster.checked = M.sarhos_teker !== null;
        caster.onchange = () => { M.sarhos_teker = caster.checked ? { x_cm: -8, y_cm: 0, cap_cm: 1.5 } : null; render(); };
        view.append(h('label', { class: 'chk' }, caster, 'Sarhoş teker var'));
        if (caster.checked) {
          const C = M.sarhos_teker = M.sarhos_teker || {};
          view.append(row(taslakAlan(C, 'x_cm', 'Sarhoş teker x (cm)', { def: -8, change: draw }),
            taslakAlan(C, 'y_cm', 'Sarhoş teker y (cm)', { def: 0, change: draw }),
            taslakAlan(C, 'cap_cm', 'Sarhoş teker çapı (cm)', { def: 1.5, change: draw })));
        }
      }
      validate = () => {
        positive(T, ['cap_cm', 'genislik_cm', 'iz_cm', ...(+T.adet === 4 ? ['dingil_cm'] : [])].filter(k => T[k] !== undefined));
        if (T.x_cm !== undefined && !Number.isFinite(T.x_cm)) throw new Error('Tekerlerin x konumunu gir.');
        if (+T.adet !== 4 && M.sarhos_teker) {
          const C = M.sarhos_teker;
          if (C.cap_cm !== undefined) positive(C, ['cap_cm']);
          if ([C.x_cm, C.y_cm].some(v => v !== undefined && !Number.isFinite(v))) throw new Error('Sarhoş tekerin konumunu gir.');
        }
      };
    } else if (step === 2) {
      view.append(hazneFormu(p, draft));
      validate = () => { SIM.hazneDogrula(draft, p); if (draft.var || M.hazne) M.hazne = draft; };
    } else {
      const sensors = p.devre?.sensorler || [];
      sensors.forEach((s, i) => {
        if (!['TCS3200', 'TCRT5000'].includes(String(s.tip).toUpperCase())) return;
        view.append(card(s.ad || s.tip, sensorOlcumKutusu(p, i, () => {})));
      });
      if (!view.children.length) view.append(h('p', { class: 'hint' }, 'Devre bölümünden TCS3200 veya TCRT5000 eklediğinde burada ölçüm alabilirsin.'));
      else view.append(h('p', { class: 'hint' }, 'Ölçüm yapmadan da robotu kaydedebilirsin.'));
    }
    const button = (s, fn, cls = '') => h('button', { type: 'button', class: 'btn sm ' + cls, on: { click: fn } }, s);
    dialog.append(h('div', { class: 'row' }, button('Vazgeç', () => dialog.close()),
      step > 0 ? button('Geri', () => { step--; render(); }) : null,
      button(step === titles.length - 1 ? 'Robotu kaydet' : 'İleri', () => {
        try { validate(); } catch (e) { msg.textContent = e.message; return; }
        if (step < titles.length - 1) { step++; render(); return; }
        if (yeni) {
          p.id = newId();
          profiles.push(p);
        } else {
          source.ad = p.ad;
          source.mekanik = M;
          (source.devre?.sensorler || []).forEach((s, i) => {
            const K = p.devre.sensorler[i].kalibrasyon;
            if (K) s.kalibrasyon = K;
          });
        }
        saveProfiles();
        fillProfileSelects();
        $('selProfile').value = p.id;
        dialog.close();
        document.querySelector('#seg button[data-s="mekanik"]').click();
        toast('Robot profili kaydedildi.');
      }, 'pri')));
    if (dialog.open) label.focus();
  };
  render();
  dialog.showModal();
  title.nextElementSibling.focus();
}

/* =====================================================================================
   VİDEODAN OTOMATİK ÖLÇÜM (yol haritası 1.1) — arayüz
   Akış: video seç → başlangıç/bitiş → ölçek (2 nokta ya da 4 köşe) → etikete dokun → izle → grafik + simülasyonla karşılaştır + ayarları oturt
   Hesaplar core'daki SIM.renkLekesi / olcekKur / iziAnalizEt / izMetni ile yapılır (test edilebilir).
   ===================================================================================== */
function videoOlcumAc(p, kartaAktar) {
  const M = p.mekanik = p.mekanik || {};
  const dialog = h('dialog', { class: 'robot-sihirbaz video-olcum', 'aria-labelledby': 'vidBaslik' }); document.body.append(dialog);
  dialog.onclose = () => { if (url) URL.revokeObjectURL(url); dialog.remove(); };
  const video = h('video', { muted: true, playsinline: true, preload: 'auto' }); video.muted = true;
  const cv = h('canvas', { class: 'video-tuval', role: 'img', 'aria-label': 'Video karesi' }); const g = cv.getContext('2d', { willReadFrequently: true });
  const iz = h('div', { class: 'video-grafik', role: 'img', 'aria-label': 'Ölçülen hareket grafiği' });
  let url = null, sonKare = null, bas = 0, bit = 0, olcek = { tip: 'iki', noktalar: [], cm: 50, en_cm: 50, boy_cm: 50 }, hedef = null, tol = 20, adim = 0, sonuc = null, simEgri = null, isaretler = [];
  const fps = () => 30; const MAXW = 800;

  const kareCiz = (ekstra, cizili) => { if (!video.videoWidth) return; if (!cizili) { if (sonKare) g.putImageData(sonKare, 0, 0); else g.drawImage(video, 0, 0, cv.width, cv.height); } if (ekstra) ekstra(g);
    g.lineWidth = 3; for (const [x, y] of olcek.noktalar) { g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); g.strokeStyle = '#ff6f5e'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.stroke(); }
    if (olcek.noktalar.length > 1) { g.strokeStyle = '#ff6f5e'; g.setLineDash([6, 4]); g.beginPath(); olcek.noktalar.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (olcek.tip === 'dort' && olcek.noktalar.length === 4) g.closePath(); g.stroke(); g.setLineDash([]); }
    if (isaretler.length > 1) { g.strokeStyle = '#22c55e'; g.lineWidth = 2; g.beginPath(); isaretler.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } };
  /* kareye git: her istek kendi 'seeked' olayını bekler (eski isteğin geç gelen olayı yenisini erken bitirmesin), sonra karenin gerçekten çizilmesini bekler; zaman aşımında false döner ve o kare ölçüme alınmaz */
  let gitNo = 0; const git = (t) => new Promise((res) => { const no = ++gitNo; let bitti = false; let z = null;
    const son = (ok) => { if (bitti) return; bitti = true; clearTimeout(z); video.removeEventListener('seeked', f); res(ok && no === gitNo); };
    const f = () => { if (video.requestVideoFrameCallback) { video.requestVideoFrameCallback(() => son(true)); setTimeout(() => son(true), 250); } else requestAnimationFrame(() => requestAnimationFrame(() => son(true))); };
    video.addEventListener('seeked', f); z = setTimeout(() => son(false), 5000); video.currentTime = Math.max(0, Math.min(video.duration - 0.001, t)); });
  /* kareyi tuvale al: tarayıcı bazen kareyi henüz çözmeden boş (saydam) verir, boşsa iki kez daha dener; olmazsa null */
  const kareAl = async (t) => { if (!(await git(t))) return null; for (let deneme = 0; deneme < 3; deneme++) { g.clearRect(0, 0, cv.width, cv.height); g.drawImage(video, 0, 0, cv.width, cv.height); const im = g.getImageData(0, 0, cv.width, cv.height);
      let dolu = 0; for (let q = 3; q < im.data.length; q += 4 * 997) if (im.data[q]) dolu++; if (dolu > 3) { sonKare = im; return im; } await new Promise(r => setTimeout(r, 80)); if (deneme === 1 && !(await git(t))) break; } if (sonKare) g.putImageData(sonKare, 0, 0); return null; };
  const kareGoster = async (t) => { if (await kareAl(t)) kareCiz(null, true); };
  const dokunma = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  const msg = h('div', { class: 'msg', role: 'status' }); const hata = (m) => { msg.className = 'msg err'; msg.textContent = m; }; const bilgi = (m) => { msg.className = 'msg'; msg.textContent = m; };

  const adimlar = ['Video', 'Başlangıç ve bitiş', 'Ölçek', 'Etiket', 'Sonuç'];
  const ciz = () => {
    dialog.replaceChildren(h('h2', { id: 'vidBaslik' }, 'Videodan otomatik ölçüm'), h('h3', {}, `${adim + 1} / ${adimlar.length} · ${adimlar[adim]}`));
    const geri = h('button', { class: 'btn', on: { click: () => { if (adim === 0) dialog.close(); else { adim--; ciz(); } } } }, adim === 0 ? 'Kapat' : 'Geri');
    const alt = (ileri) => h('div', { class: 'row' }, geri, ileri || null);
    msg.textContent = ''; msg.className = 'msg';
    if (adim === 0) {
      const dosya = h('input', { type: 'file', accept: 'video/*' });
      dosya.onchange = () => { const f = dosya.files[0]; if (!f) return; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); video.src = url; bilgi('Video açılıyor…');
        video.onloadedmetadata = async () => { const s = Math.min(1, MAXW / video.videoWidth); cv.width = Math.round(video.videoWidth * s); cv.height = Math.round(video.videoHeight * s); bas = 0; bit = video.duration; await kareGoster(0.01); adim = 1; ciz(); };
        video.onerror = () => hata('Bu video açılamadı. Telefonun kamera ayarında "En uyumlu" (H.264) biçimi seç ya da videoyu MP4 olarak kaydet.'); };
      dialog.append(h('p', { class: 'hint' }, 'Robotun hareket ettiği tek bir denemenin videosunu seç (düz gidiş ya da yerinde dönüş). En iyi sonuç için:'),
        h('ul', { class: 'hint' }, h('li', {}, 'Telefon sabit dursun, mümkünse tam üstten çeksin ve sadece deneme alanını (1–1,5 m) görsün: tüm sahayı çekersen şerit çok küçük kalır.'), h('li', {}, 'Robotun üstüne parlak, sahada ve robotta başka yerde olmayan renkte uzun bir şerit yapıştır (en az 4 × 15 cm; pembe ya da açık mavi bant; robot sarıysa sarı/turuncu kullanma). Uzun şerit robotun yönünü de verir.'),
          h('li', {}, 'Zemine bilinen uzaklıkta iki bant işareti koy (örn. 50 cm) ya da 50 × 50 cm bir kare çiz.'), h('li', {}, 'Robot videonun başında birkaç kare dursun; deneme sırasında PWM değerini not et.')),
        h('label', { class: 'f' }, 'Video dosyası', dosya), msg, alt());
    }
    if (adim === 1) {
      const sl = h('input', { type: 'range', min: 0, max: video.duration, step: 0.01, value: bas, 'aria-label': 'Videoda konum' }); const yazi = h('span', { class: 'hint' });
      const goster = () => { yazi.textContent = `Konum ${(+sl.value).toFixed(2)} sn · Başlangıç ${bas.toFixed(2)} · Bitiş ${bit.toFixed(2)} sn (toplam ${(bit - bas).toFixed(1)} sn)`; };
      sl.oninput = async () => { await kareGoster(+sl.value); goster(); }; goster();
      dialog.append(cv, sl, yazi, h('div', { class: 'row' }, h('button', { class: 'btn sm', on: { click: () => { bas = +sl.value; if (bit <= bas) bit = video.duration; goster(); } } }, 'Başlangıç burası'), h('button', { class: 'btn sm', on: { click: () => { bit = +sl.value; if (bit <= bas) { hata('Bitiş başlangıçtan sonra olmalı.'); return; } goster(); } } }, 'Bitiş burası')),
        h('p', { class: 'hint' }, 'Başlangıç: robot henüz durur halde. Bitiş: robot durduktan ya da duvara gelmeden hemen önce. En fazla 15 saniye.'), msg,
        alt(h('button', { class: 'btn pri', on: { click: async () => { if (bit - bas < 0.3) { hata('Seçilen aralık çok kısa.'); return; } if (bit - bas > 15.5) { hata('En fazla 15 saniyelik bir aralık seç.'); return; } await kareGoster(bas + 0.01); adim = 2; ciz(); } } }, 'İleri')));
    }
    if (adim === 2) {
      const tip = h('select', {}, h('option', { value: 'iki' }, 'İki nokta (tepeden çekim)'), h('option', { value: 'dort' }, 'Dört köşe (açılı çekim, perspektif düzeltilir)')); tip.value = olcek.tip;
      const alanlar = h('div', { class: 'fields' }); const not = h('p', { class: 'hint' });
      const yenile = () => { alanlar.replaceChildren(); if (olcek.tip === 'iki') { const c = h('input', { type: 'number', value: olcek.cm, min: 1 }); c.oninput = () => olcek.cm = +c.value; alanlar.append(h('label', { class: 'f' }, 'İki nokta arası (cm)', c)); not.textContent = `Videoda uzaklığını bildiğin iki noktaya dokun (${olcek.noktalar.length}/2).`; }
        else { const en = h('input', { type: 'number', value: olcek.en_cm, min: 1 }), boy = h('input', { type: 'number', value: olcek.boy_cm, min: 1 }); en.oninput = () => olcek.en_cm = +en.value; boy.oninput = () => olcek.boy_cm = +boy.value;
          alanlar.append(h('label', { class: 'f' }, 'Dikdörtgenin eni (cm)', en), h('label', { class: 'f' }, 'Boyu (cm)', boy)); not.textContent = `Zemindeki dikdörtgenin köşelerine sırayla dokun: sol üst, sağ üst, sağ alt, sol alt (${olcek.noktalar.length}/4).`; } kareCiz(); };
      tip.onchange = () => { olcek.tip = tip.value; olcek.noktalar = []; yenile(); };
      cv.onclick = (e) => { const gerek = olcek.tip === 'iki' ? 2 : 4; if (olcek.noktalar.length >= gerek) olcek.noktalar = []; olcek.noktalar.push(dokunma(e)); yenile(); };
      yenile();
      dialog.append(h('label', { class: 'f' }, 'Ölçek', tip), cv, not, alanlar, h('button', { class: 'btn sm', on: { click: () => { olcek.noktalar = []; yenile(); } } }, 'Noktaları sil'), msg,
        alt(h('button', { class: 'btn pri', on: { click: () => { try { const gerek = olcek.tip === 'iki' ? 2 : 4; if (olcek.noktalar.length < gerek) throw new Error(`Önce ${gerek} noktaya dokun.`);
          SIM.olcekKur(olcek.tip === 'iki' ? { tip: 'iki', a: olcek.noktalar[0], b: olcek.noktalar[1], cm: olcek.cm } : { tip: 'dort', noktalar: olcek.noktalar, en_cm: olcek.en_cm, boy_cm: olcek.boy_cm }); cv.onclick = null; adim = 3; ciz(); } catch (e) { hata(e.message); } } } }, 'İleri')));
    }
    if (adim === 3) {
      const tl = h('input', { type: 'range', min: 6, max: 45, value: tol, 'aria-label': 'Renk toleransı' }); const durum = h('p', { class: 'hint' }, 'Robotun üstündeki renkli şeride dokun.');
      const onizle = () => { kareCiz((gg) => { if (!hedef) return; const im = gg.getImageData(0, 0, cv.width, cv.height); const L = SIM.renkLekesi(im.data, cv.width, cv.height, hedef.hsv, tol, null);
          const d = im.data; for (let i = 0; i < d.length; i += 4) { const [hh, ss, vv] = SIM.rgb2hsv(d[i], d[i + 1], d[i + 2]); let dh = Math.abs(hh - hedef.hsv[0]); if (dh > 180) dh = 360 - dh; if (dh <= tol && ss >= Math.max(0.22, hedef.hsv[1] * 0.45) && vv >= Math.max(0.18, hedef.hsv[2] * 0.35)) { d[i] = 0; d[i + 1] = 255; d[i + 2] = 80; } }
          gg.putImageData(im, 0, 0); if (L.n) { gg.strokeStyle = '#fff'; gg.lineWidth = 2; gg.beginPath(); gg.arc(L.x, L.y, 14, 0, 7); gg.stroke(); }
          durum.textContent = L.n ? `Etiket bulundu: ${L.n} piksel, uzunluk/en oranı ${L.uzama.toFixed(1)} ${L.uzama < 1.6 ? '(kare gibi: yön ölçülemez, sadece düz gidiş ölçülür)' : '(yön de ölçülür)'}. Yeşile boyanan yer sadece şerit olmalı; robotun gövdesi de boyanıyorsa şeridin ortasına dokun ya da toleransı azalt.` : 'Bu renkte bir şey bulunamadı: toleransı artır ya da etikete tekrar dokun.'; }); };
      cv.onclick = (e) => { let [x, y] = dokunma(e); kareCiz();
        /* parmak küçük etiketi tam tutturamaz: dokunulan yere yakın, çevresi tek renk olan (kenar karışımı olmayan) renkli pikseli al */
        const R = Math.round(Math.max(10, cv.width * 0.035)), x0 = Math.max(0, Math.round(x) - R), y0 = Math.max(0, Math.round(y) - R), ww = Math.min(cv.width - x0, 2 * R + 1), hh = Math.min(cv.height - y0, 2 * R + 1);
        const D = g.getImageData(x0, y0, ww, hh).data; const HS = []; for (let k = 0; k < ww * hh; k++) HS.push(SIM.rgb2hsv(D[k * 4], D[k * 4 + 1], D[k * 4 + 2]));
        const tx = Math.round(x) - x0, ty = Math.round(y) - y0; let enIyi = -1e9, sec = null;
        /* etiket küçük ve ayırt edici renkte olur: çevrede az bulunan renk tonu tercih edilir (gövde rengi bölgeyi doldurur) */
        const kova = new Array(36).fill(0); let renkli = 0; for (const q of HS) if (q[1] >= 0.35 && q[2] >= 0.25) { kova[Math.floor(q[0] / 10) % 36]++; renkli++; }
        for (let j = 1; j < hh - 1; j++) for (let i = 1; i < ww - 1; i++) { const q = HS[j * ww + i]; if (q[1] < 0.35 || q[2] < 0.25) continue; let fark = 0;
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const o = HS[(j + dj) * ww + i + di]; let dh = Math.abs(o[0] - q[0]); if (dh > 180) dh = 360 - dh; fark = Math.max(fark, o[1] < 0.3 ? 90 : dh); }
          const sik = kova[Math.floor(q[0] / 10) % 36] / Math.max(1, renkli); const puan = -Math.hypot(i - tx, j - ty) * 0.6 - fark * 0.5 - sik * 25; if (puan > enIyi) { enIyi = puan; sec = [i, j, q]; } }
        hedef = sec ? { hsv: sec[2].slice(), xy: [x0 + sec[0], y0 + sec[1]] } : { hsv: SIM.rgb2hsv(D[0], D[1], D[2]).map(() => 0), xy: [x, y] };
        if (sec) { x = hedef.xy[0]; y = hedef.xy[1]; }
        if (hedef.hsv[1] >= 0.25) { const im = g.getImageData(0, 0, cv.width, cv.height).data; const RR = cv.width * 0.12; for (let tekrar = 0; tekrar < 2; tekrar++) { const L = SIM.renkLekesi(im, cv.width, cv.height, hedef.hsv, tol, { x0: x - RR, y0: y - RR, x1: x + RR, y1: y + RR }); if (L.n > 4) { hedef.hsv = [L.hOrt, hedef.hsv[1], hedef.hsv[2]]; hedef.xy = [L.x, L.y]; } } } if (hedef.hsv[1] < 0.25) { hata('Dokunduğun yer renkli değil (gri/beyaz). Robotun üstündeki parlak renkli şeride dokun.'); hedef = null; return; } bilgi(''); onizle(); };
      tl.oninput = () => { tol = +tl.value; onizle(); };
      if (hedef) onizle(); else kareCiz();
      dialog.append(cv, durum, h('label', { class: 'f' }, 'Renk toleransı', tl), msg, alt(h('button', { class: 'btn pri', on: { click: () => { if (!hedef) { hata('Önce etikete dokun.'); return; } cv.onclick = null; izle(); } } }, 'Ölçmeye başla')));
    }
    if (adim === 4 && sonuc) {
      const A = sonuc; const tip = h('select', {}, h('option', { value: 'duz' }, 'Düz gidiş (cm)'), h('option', { value: 'don' }, 'Yerinde dönüş (°)')); tip.value = A.tip;
      const pwm = h('input', { type: 'number', min: 1, max: 255, value: (M.kalibrasyon && M.kalibrasyon.olcum && M.kalibrasyon.olcum.duz_pwm) || 200 }); const pil = h('input', { type: 'number', min: 0, max: 100, value: 100 });
      const ozet = h('div', { class: 'video-ozet' }); const yaz = () => { ozet.replaceChildren(
          h('div', {}, h('b', {}, `${A.sure.toFixed(2)} sn`), h('span', {}, 'hareket süresi')), h('div', {}, h('b', {}, `${A.mesafe.toFixed(1)} cm`), h('span', {}, 'düz gidiş')),
          h('div', {}, h('b', {}, `${A.enHiz.toFixed(1)} cm/s`), h('span', {}, 'en yüksek hız')), h('div', {}, h('b', {}, A.t90 == null ? '—' : `${A.t90.toFixed(2)} sn`), h('span', {}, 'hızın %90\'ına çıkış')),
          h('div', {}, h('b', {}, A.toplamAci == null ? '—' : `${A.toplamAci.toFixed(0)}°`), h('span', {}, 'toplam dönüş (sola +)')), h('div', {}, h('b', {}, `${A.yanalKayma.toFixed(1)} cm`), h('span', {}, 'yana kayma'))); };
      yaz(); grafik();
      const karsilastir = h('button', { class: 'btn sm', on: { click: () => { bilgi('Simülasyon hesaplanıyor…'); setTimeout(() => { try {
          const metin = SIM.izMetni(A, tip.value); const izv = SIM.hareketIziniOku(metin); const sonuclar = [];
          for (const [ad, Eng] of [['2B', Match]].concat(Match3D ? [['3B', Match3D]] : [])) { const r = SIM.hareketIziniKarsilastir(p, Eng, tip.value, +pwm.value, izv, +pil.value); sonuclar.push([ad, r]); }
          simEgri = { tip: tip.value, seriler: sonuclar.map(([ad, r]) => ({ ad, noktalar: r.sonuclar.map(s => [s.sure, s.sim]) })), gercek: izv.map(s => [s.sure, s.deger]) }; grafik();
          const birim = tip.value === 'don' ? '°' : 'cm'; bilgi(sonuclar.map(([ad, r]) => `${ad}: son fark (sim − gerçek) ${r.sonFark.toFixed(1)} ${birim}${r.sonYuzdeFark == null ? '' : ` (%${r.sonYuzdeFark.toFixed(0)})`}, ortalama sapma ${r.rmse.toFixed(1)} ${birim}`).join(' · '));
        } catch (e) { hata(e.message); } }, 30); } } }, 'Simülasyonla karşılaştır');
      const oturt = h('button', { class: 'btn sm pri', on: { click: () => { bilgi('Ayarlar aranıyor…'); setTimeout(() => { try {
          const T = Math.min(15, A.sure); const real = tip.value === 'don' ? { don: { pwm: +pwm.value, sure: T, olcum: Math.abs(A.toplamAci || 0) } } : { duz: { pwm: +pwm.value, sure: T, olcum: Math.abs(A.mesafe) } };
          if (tip.value === 'don' && !A.aciVar) throw new Error('Dönüş için uzun şerit etiket gerekir (yön ölçülemedi).');
          const K = M.kalibrasyon = M.kalibrasyon || {}; const notlar = [];
          for (const [ad, Eng] of [['2B', Match]].concat(Match3D ? [['3B', Match3D]] : [])) { const onceki = K[ad] || {}; const r = SIM.autoCalibrate(p, Eng, Object.assign({}, real, tip.value === 'don' && onceki.hiz_carpani ? { hiz_carpani: onceki.hiz_carpani } : {}));
            K[ad] = Object.assign({}, onceki, tip.value === 'don' ? { donus_direnci: r.donus_direnci } : { hiz_carpani: r.hiz_carpani }); notlar.push(`${ad}: ${tip.value === 'don' ? 'dönüş direnci ' + r.donus_direnci.toFixed(2) : 'hız ×' + r.hiz_carpani.toFixed(2)}`, ...r.notlar); }
          K.olcum = Object.assign(K.olcum || {}, tip.value === 'don' ? { don_pwm: +pwm.value, don_sure: +T.toFixed(2), don_der: +Math.abs(A.toplamAci).toFixed(1) } : { duz_pwm: +pwm.value, duz_sure: +T.toFixed(2), duz_cm: +Math.abs(A.mesafe).toFixed(1) });
          K.kaynak = 'video'; saveProfiles(); bilgi('Kaydedildi — ' + notlar.join(' · ') + '. Simülasyonla yeniden karşılaştırabilirsin.');
        } catch (e) { hata(e.message); } }, 30); } } }, 'Ayarları buna göre oturt');
      const aktar = h('button', { class: 'btn sm', on: { click: () => { try { kartaAktar && kartaAktar(tip.value, +pwm.value, SIM.izMetni(A, tip.value)); bilgi('Ölçüm "Video ile hareket karşılaştırması" kartına yazıldı.'); } catch (e) { hata(e.message); } } } }, 'Karşılaştırma kartına aktar');
      const csv = h('button', { class: 'btn sm', on: { click: () => { const s = 'sure_sn;mesafe_cm;yanal_cm;aci_der;hiz_cms\n' + A.nokta.map(q => [q.t, q.mesafe, q.yanal, q.aci ?? '', q.hiz].map(v => typeof v === 'number' ? v.toFixed(3) : v).join(';')).join('\n');
        const a = h('a', { href: URL.createObjectURL(new Blob([s], { type: 'text/csv' })), download: 'video_olcum.csv' }); document.body.append(a); a.click(); a.remove(); } } }, 'CSV indir');
      dialog.append(cv, ozet, ...(A.kayip ? [h('p', { class: 'hint' }, `${A.kareSayisi} karenin ${A.kayip} tanesinde etiket bulunamadı (atlandı).`)] : []), iz,
        h('div', { class: 'fields' }, h('label', { class: 'f' }, 'Deneme türü', tip), h('label', { class: 'f' }, 'Videodaki PWM', pwm), h('label', { class: 'f' }, 'Pil doluluğu (%)', pil)),
        h('div', { class: 'row' }, karsilastir, oturt, aktar, csv), msg, alt());
      tip.onchange = () => { A.tip = tip.value; simEgri = null; grafik(); };
    }
  };

  function grafik() {
    const A = sonuc; if (!A) return; const W = Math.round(Math.max(330, Math.min(660, (dialog.clientWidth || 660) - 40))), H = Math.round(W * 0.52); /* yazı her ekranda ≈12 px kalsın */
    const tipD = A.tip === 'don'; const ger = simEgri && simEgri.tip === A.tip ? simEgri.gercek : A.nokta.filter(q => !tipD || q.aci != null).map(q => [q.t, tipD ? Math.abs(q.aci) : Math.abs(q.mesafe)]);
    const seriler = simEgri && simEgri.tip === A.tip ? simEgri.seriler : []; const tum = ger.concat(...seriler.map(s => s.noktalar)).filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1]));
    const tMax = Math.max(0.5, ...tum.map(q => q[0])), vMax = Math.max(1, ...tum.map(q => q[1])) * 1.1; const sol = 40, alt = 26, ust = 40;
    const X = (t) => (sol + (W - sol - 10) * t / tMax).toFixed(1), Y = (v) => (H - alt - (H - alt - ust) * v / vMax).toFixed(1);
    const parca = [`<rect width="${W}" height="${H}" style="fill:var(--kod-zemin)"/>`];
    for (let i = 0; i <= 4; i++) { const v = vMax * i / 4; parca.push(`<line x1="${sol}" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--cizgi)"/><text x="${sol - 6}" y="${+Y(v) + 4}" text-anchor="end">${v.toFixed(0)}</text>`); }
    for (let i = 0; i <= 5; i++) { const t = tMax * i / 5; parca.push(`<text x="${X(t)}" y="${H - 10}" text-anchor="${i === 5 ? 'end' : 'middle'}">${t.toFixed(1).replace('.', ',')} sn</text>`); }
    parca.push(`<text x="4" y="${ust - 10}">${tipD ? 'derece' : 'cm'}</text>`);
    const yol = (pts, renk, kalin, kesik) => pts.length ? `<polyline fill="none" style="stroke:${renk}" stroke-width="${kalin}"${kesik ? ' stroke-dasharray="6 4"' : ''} stroke-linejoin="round" points="${pts.filter(q => Number.isFinite(q[1])).map(([t, v]) => X(t) + ',' + Y(v)).join(' ')}"/>` : '';
    const renk = { '2B': 'var(--mercan)', '3B': '#5b8cff' }; parca.push(yol(ger, 'var(--metin)', 2.5)); for (const s of seriler) parca.push(yol(s.noktalar, renk[s.ad] || 'var(--tamam)', 2, true));
    let lx = sol + 4; for (const [ad, r] of [['Gerçek (video)', 'var(--metin)']].concat(seriler.map(s => [`Sim. ${s.ad}`, renk[s.ad] || 'var(--tamam)']))) { parca.push(`<rect x="${lx}" y="8" width="16" height="4" style="fill:${r}"/><text x="${lx + 20}" y="14">${ad}</text>`); lx += ad.length * 6.4 + 34; }
    iz.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="system-ui,sans-serif" font-size="12" style="fill:var(--soluk);font-family:var(--yazi)">${parca.join('')}</svg>`;
  }

  async function izle() {
    adim = 4; dialog.replaceChildren(h('h2', { id: 'vidBaslik' }, 'Videodan otomatik ölçüm'), h('h3', {}, 'Ölçülüyor…')); const pr = h('progress', { max: 1, value: 0, style: 'width:100%' }); const yazi = h('p', { class: 'hint' });
    let iptal = false; dialog.append(cv, pr, yazi, h('button', { class: 'btn', on: { click: () => { iptal = true; } } }, 'Durdur'));
    const olc = SIM.olcekKur(olcek.tip === 'iki' ? { tip: 'iki', a: olcek.noktalar[0], b: olcek.noktalar[1], cm: olcek.cm } : { tip: 'dort', noktalar: olcek.noktalar, en_cm: olcek.en_cm, boy_cm: olcek.boy_cm });
    const ham = []; isaretler = []; let son = { x: hedef.xy[0], y: hedef.xy[1] }; const R = Math.max(40, cv.width * 0.14); const dt = 1 / fps(); const N = Math.max(2, Math.round((bit - bas) / dt));
    for (let k = 0; k <= N && !iptal; k++) {
      const t = bas + k * dt; /* karenin ortasına git: tam sınırda tarayıcı bazen önceki kareyi gösteriyor */
      const im = await kareAl(t + dt * 0.5);
      if (!im) { ham.push(null); continue; }
      let L = SIM.renkLekesi(im.data, cv.width, cv.height, hedef.hsv, tol, { x0: son.x - R, y0: son.y - R, x1: son.x + R, y1: son.y + R }); if (L.n < 6) L = SIM.renkLekesi(im.data, cv.width, cv.height, hedef.hsv, tol, null);
      if (L.n < 6) { ham.push(null); } else { son = L; isaretler.push([L.x, L.y]); const [x, y] = olc(L.x, L.y); let a = null;
        if (L.uzama > 1.6) { const q1 = olc(L.x - Math.cos(L.aci) * 8, L.y - Math.sin(L.aci) * 8), q2 = olc(L.x + Math.cos(L.aci) * 8, L.y + Math.sin(L.aci) * 8); a = Math.atan2(q2[1] - q1[1], q2[0] - q1[0]) * 180 / Math.PI; }
        ham.push({ t: t - bas, x, y, a }); }
      if (k % 3 === 0) { kareCiz(null, true); pr.value = k / N; yazi.textContent = `Kare ${k}/${N} · etiket ${ham.filter(Boolean).length} karede bulundu`; await new Promise(r => setTimeout(r, 0)); }
    }
    try { sonuc = SIM.iziAnalizEt(ham); simEgri = null; await kareGoster(bas + 0.5 / fps()); ciz(); } catch (e) { adim = 3; ciz(); hata(e.message); }
  }
  ciz(); dialog.showModal();
}


function gerceklikCard(p) {
  const durum = SIM.gerceklikKontrolu(p);
  const satirlar = durum.maddeler.map(m => h('div', { class: 'item' },
    h('strong', {}, (m.varMi ? '✓ Profilde var · ' : '○ Eksik · ') + m.ad),
    h('p', { class: 'hint' }, m.aciklama)));
  return card('Gerçekçilik kontrolü',
    h('p', { class: 'hint' }, 'Bu liste yalnızca profilde hangi verilerin bulunduğunu gösterir; verilerin gerçekten ölçüldüğünü veya simülasyonun doğruluk yüzdesini kanıtlamaz. Gerçek robotla aynı davranışı hedeflemek için eksikleri tamamla.'),
    h('p', {}, durum.eksik ? durum.eksik + ' veri grubu eksik (' + durum.toplam + ' gruptan).' :
      'Temel veri grupları girilmiş. Gerçek videolarla ve ayrı denemelerle doğrula.'),
    ...satirlar);
}
function videoIzCard(p) {
  const source = h('textarea', { class: 'short', 'aria-label': 'Videodan ölçülen hareket', placeholder: '0;0\n0,5;18\n1;39' });
  const type = h('select', {}, h('option', { value: 'duz' }, 'İleri (cm)'), h('option', { value: 'don' }, 'Yerinde sola dönüş (°)'));
  const pwm = h('input', { type: 'number', min: 1, max: 255, value: 200 });
  const battery = h('input', { type: 'number', min: 0, max: 100, value: 100 });
  const out = h('div', { class: 'msg', role: 'status' });
  const log = h('pre', { class: 'scroll', style: 'max-height:220px;overflow:auto' });
  const compare = h('button', { class: 'btn sm', on: { click: () => {
    out.className = 'msg ok';
    out.textContent = 'Hesaplanıyor…';
    log.textContent = '';
    setTimeout(() => {
      try {
        if (!pwm.value || !battery.value) throw new Error('PWM ve pil doluluğunu gir.');
        const iz = SIM.hareketIziniOku(source.value);
        const unit = type.value === 'don' ? '°' : 'cm';
        const fmt = x => x.toFixed(2).replace('.', ',');
        const times = x => x == null ? 'ulaşmadı' : fmt(x) + ' sn';
        const engines = [['2B', Match], ...(Match3D ? [['3B', Match3D]] : [])];
        const logs = [];
        out.textContent = engines.map(([name, Engine]) => {
          const r = SIM.hareketIziniKarsilastir(p, Engine, type.value, +pwm.value, iz, +battery.value);
          logs.push(name + ' · süre / gerçek / simülasyon\n' + r.sonuclar.map(s => [s.sure, s.gercek, s.sim].map(fmt).join(' / ')).join('\n'));
          return name + ' · Ortalama karekök hata ' + fmt(r.rmse) + ' ' + unit +
            ' · Ortalama yönlü fark ' + fmt(r.ortalamaFark) + ' ' + unit +
            ' · En büyük sapma ' + fmt(r.enBuyukFark) + ' ' + unit +
            ' · Son fark (sim − gerçek) ' + fmt(r.sonFark) + ' ' + unit +
            (r.sonYuzdeFark == null ? '' : ' (%' + fmt(r.sonYuzdeFark) + ')') +
            ' · ' + fmt(r.yari) + ' ' + unit + ' eşiği: gerçek ' + times(r.gercekYari) + ', simülasyon ' + times(r.simYari);
        }).join('\n');
        log.textContent = logs.join('\n\n');
      } catch (e) {
        out.className = 'msg err';
        out.textContent = e.message;
      }
    }, 30);
  } } }, 'Video ölçümlerini karşılaştır');
  return card('Video ile hareket karşılaştırması',
    h('p', { class: 'hint' }, 'Sabit PWM ile duruştan başlayan, yumurtasız ve duvara değmeyen tek denemeyi kullan. İlk satır 0;0. Sonraki her satıra saniye ve başlangıca göre cm veya dereceyi noktalı virgülle ayırarak yaz. Düz denemede simülasyon 35 cm çizgisinden başlar. Karşılaştırma sonucunun güvenilirliği için gerçek pil gerilimini, zemin türünü ve ölçüm yöntemini de aynı tut. Tek ölçüm, robotun her koşulda aynı davranacağını kanıtlamaz.'),
    h('div', { class: 'fields' }, h('label', { class: 'f' }, 'Deneme', type), h('label', { class: 'f' }, 'PWM', pwm),
      h('label', { class: 'f' }, 'Başlangıç pil doluluğu (%)', battery)),
    h('div', { class: 'row' }, h('button', { class: 'btn pri sm', on: { click: () => videoOlcumAc(p, (tip, pw, metin) => { type.value = tip; pwm.value = pw; source.value = metin; }) } }, 'Videodan otomatik ölç'), h('span', { class: 'hint' }, 'Videoyu seç, ölçeği ve robotun üstündeki renkli şeridi göster; değerler buraya kendiliğinden gelir.')),
    source, compare, out, log);
}
function calibCard(p, M, rerender) {
  const K = M.kalibrasyon = M.kalibrasyon || {}; const O = K.olcum = K.olcum || { duz_pwm: 200, duz_sure: 1, duz_cm: null, don_pwm: 170, don_sure: 1, don_der: null };
  const fmtK = (k) => k ? `hız ×${(+k.hiz_carpani || 1).toFixed(2)}, dönüş direnci ${(+k.donus_direnci || 0).toFixed(2)}` : 'ayarsız';
  const cur = h('p', { class: 'hint' }); const showCur = () => { cur.textContent = `Şu anki ayar — 2B: ${fmtK(K['2B'])} · 3B: ${fmtK(K['3B'])}`; }; showCur();
  const out = h('div', { class: 'msg' }); const sk = h('textarea', { class: 'short', readonly: true, style: 'display:none;height:220px' });
  const real = () => ({ duz: { pwm: +O.duz_pwm || 200, sure: +O.duz_sure || 1, olcum: +O.duz_cm || 0 }, don: { pwm: +O.don_pwm || 170, sure: +O.don_sure || 1, olcum: Math.abs(+O.don_der || 0) } });
  const engines = () => [['2B', Match]].concat(Match3D ? [['3B', Match3D]] : []);
  const simRow = (name, MC, kal) => { const r = real(); const a = SIM.measureMotion(p, MC, { tip: 'duz', pwm: r.duz.pwm, sure: r.duz.sure }, kal || { hiz_carpani: 1, donus_direnci: 0 }); const b = SIM.measureMotion(p, MC, { tip: 'don', pwm: r.don.pwm, sure: r.don.sure }, kal || { hiz_carpani: 1, donus_direnci: 0 });
    const pct = (s, g) => g ? ` (gerçeğin ${SIM.yuzdeEk(s / g * 100)})` : ''; return `${name}: düz ${a.ileri_cm.toFixed(1)} cm${pct(a.ileri_cm, r.duz.olcum)}, dönüş ${Math.abs(b.aci_der).toFixed(0)}°${pct(Math.abs(b.aci_der), r.don.olcum)}`; };
  const busy = (fn) => { out.className = 'msg'; out.textContent = 'Hesaplanıyor…'; setTimeout(() => { try { fn(); } catch (e) { out.className = 'msg err'; out.textContent = 'Hata: ' + e.message; } }, 30); };
  return card('Gerçek robotla eşleştir (kalibrasyon)',
    h('p', { class: 'hint' }, 'Simülasyondaki robotun gerçeği kadar hızlı gidip dönmesi için: 1) "Ölçüm kodu"nu robota yükle. 2) Robot 1 sn düz gidip durur, sonra yerinde 1 sn sola döner. Gittiği mesafeyi (cm) ve döndüğü açıyı (derece, tam tur = 360) ölç. 3) Buraya yaz ve "Otomatik eşleştir"e bas. En iyi sonuç için yarışma zemininde (sunta) ve dolu pille ölç.'),
    h('div', { class: 'fields' }, fld(O, 'duz_pwm', 'Düz: PWM (0–255)'), fld(O, 'duz_sure', 'Süre (sn)'), fld(O, 'duz_cm', 'Gerçekte gittiği (cm)')),
    h('div', { class: 'fields', style: 'margin-top:8px' }, fld(O, 'don_pwm', 'Dönüş: PWM'), fld(O, 'don_sure', 'Süre (sn)'), fld(O, 'don_der', 'Gerçekte döndüğü (°)')),
    h('div', { class: 'row' },
      h('button', { class: 'btn sm', on: { click: () => { sk.value = SIM.calibSketch(p, real()); sk.style.display = sk.style.display === 'none' ? '' : 'none'; } } }, 'Ölçüm kodu'),
      h('button', { class: 'btn sm', on: { click: () => copyText(SIM.calibSketch(p, real())) } }, 'Ölçüm kodunu kopyala'),
      h('button', { class: 'btn sm', on: { click: () => busy(() => { out.className = 'msg'; out.textContent = engines().map(([n, MC]) => simRow(n, MC, K[n])).join('\n'); }) } }, 'Simülasyonda ölç'),
      h('button', { class: 'btn pri sm', on: { click: () => busy(() => { const r = real(); if (!r.duz.olcum && !r.don.olcum) { out.className = 'msg err'; out.textContent = 'Önce gerçek ölçümleri (cm ve derece) yaz.'; return; }
        const notes = new Set(); for (const [n, MC] of engines()) { const c = SIM.autoCalibrate(p, MC, r); K[n] = { hiz_carpani: c.hiz_carpani, donus_direnci: c.donus_direnci }; c.notlar.forEach(x => notes.add(x)); }
        saveProfiles(); showCur(); out.className = 'msg ok'; out.textContent = 'Eşleştirildi.\n' + engines().map(([n, MC]) => simRow(n, MC, K[n])).join('\n') + (notes.size ? '\n' + [...notes].join('\n') : '') + (Match3D ? '' : '\n(3B fizik yüklenince bir kez daha bas, 3B de eşleşsin.)'); }) } }, 'Otomatik eşleştir'),
      h('button', { class: 'btn sm', on: { click: () => { delete K['2B']; delete K['3B']; delete K.hiz_carpani; delete K.donus_direnci; saveProfiles(); rerender(); toast('Kalibrasyon sıfırlandı'); } } }, 'Sıfırla')),
    cur, out, sk);
}
function applyModel(p, makeBoxes) {
  const M = p.mekanik, D = p.devre = p.devre || {}, md = M.model3d, objs = (p._stl || {}).objects || []; let n = 0;
  const r1 = (v) => Math.round(v * 1000) / 10; const C = (b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]; const S = (b) => [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
  const by = (role) => objs.filter(o => (md.roller || {})[o.name] === role);
  const wheels = by('teker').sort((a, b) => C(b.bbox)[1] - C(a.bbox)[1]);
  if (wheels.length >= 2) { const L = wheels[0].bbox, R = wheels[wheels.length - 1].bbox, sL = S(L); M.tekerlek = Object.assign(M.tekerlek || {}, { cap_cm: r1(Math.max(sL[0], sL[2])), genislik_cm: r1(sL[1]), iz_cm: r1(C(L)[1] - C(R)[1]), x_cm: r1((C(L)[0] + C(R)[0]) / 2) }); n += 4; }
  const cs = by('sarhos')[0]; if (cs) { const s = S(cs.bbox), c = C(cs.bbox); M.sarhos_teker = { x_cm: r1(c[0]), y_cm: r1(c[1]), cap_cm: r1(Math.min(s[0], s[1], s[2])) }; n += 3; }
  (D.sensorler || []).forEach((s, i) => { const o = by('sensor#' + i)[0]; if (!o) return; const c = C(o.bbox); s.x = r1(c[0]); s.y = r1(c[1]); s.z = r1(c[2]); n += 3; });
  const karts = by('kart'); if (karts.length) { const old = D.yerlesim || []; D.yerlesim = karts.map(o => { const s = S(o.bbox), c = C(o.bbox); const prev = old.find(x => x.ad === o.name); return { ad: o.name, x: r1(c[0]), y: r1(c[1]), z: r1(o.bbox[2]), uzunluk: r1(s[0]), genislik: r1(s[1]), kalinlik: r1(s[2]), renk: (prev && prev.renk) || o.color || (/arduino|uno|nano|mega/i.test(o.name) ? '#0e7490' : /pil|batt|18650/i.test(o.name) ? '#1d4ed8' : '#b91c1c') }; }); n += karts.length; }
  const led = by('led')[0]; if (led && D.led) { const c = C(led.bbox); D.led.x = r1(c[0]); D.led.y = r1(c[1]); D.led.z = r1(led.bbox[5]); n += 3; }
  const st = by('stop')[0]; if (st) { const c = C(st.bbox); M.acil_stop = { x: r1(c[0]), y: r1(c[1]), z: r1(st.bbox[2]) }; n += 3; }
  if (makeBoxes) { const govde = by('govde'); if (govde.length) { const keep = (M.parcalar || []).filter(x => x.servo_pin != null);
    M.parcalar = govde.map(o => { const s = S(o.bbox), c = C(o.bbox); return { ad: o.name, x: r1(c[0]), y: r1(c[1]), uzunluk: r1(s[0]), genislik: r1(s[1]), z0: r1(o.bbox[2]), z1: r1(o.bbox[5]), renk: o.color || '#94a3b8' }; }).concat(keep); md.kutulari_gizle = true; n += govde.length; } }
  return n;
}
function calEditor(s, t) {
  const surf = { kirmizi: SIM.SURF.red, mavi: SIM.SURF.blue, yesil: SIM.SURF.green, beyaz: SIM.SURF.white, bos: SIM.SURF.none };
  s.kalibrasyon = s.kalibrasyon || {}; const K = s.kalibrasyon; const box = h('details', {}, h('summary', {}, 'Kalibrasyon — gerçek ölçümlerini gir'));
  if (t === 'TCS3200') {
    box.append(h('p', { class: 'hint' }, 'Gerçek robotta her rengi sensörün önüne koyup pulseIn(OUT, LOW) değerlerini yaz (kırmızı filtre S2=LOW S3=LOW, yeşil HIGH HIGH, mavi LOW HIGH). Girdiğin değerler simülasyonda modelin yerine kullanılır. Boş kutuda gri değer modelin tahmini.'));
    const formula = h('input', { type: 'text', placeholder: 'ör. b / r / g * 10000', style: 'width:200px' }); formula.value = s.formul || '';
    const out = h('div', { class: 'hint' });
    const calc = () => { s.formul = formula.value; saveProfiles(); if (!formula.value.trim()) { out.textContent = ''; return; } try { const fn = new Function('r', 'g', 'b', 'c', 'return (' + formula.value + ');');
      out.innerHTML = SIM.CAL_COLORS.map(([k, lab]) => { const a = (K[k] && K[k].slice(0, 3).every(v => v !== '' && v != null) ? K[k].map(Number) : SIM.Sensors.tcsModel(s, surf[k])); const v = fn(a[0], a[1], a[2], a[3] || 0); return `${lab}: <b>${isFinite(v) ? (+v).toFixed(1) : '—'}</b>`; }).join(' · '); } catch (e) { out.textContent = 'Formül hatası: ' + e.message; } };
    formula.oninput = calc;
    const tb = h('tbody'); for (const [k, lab] of SIM.CAL_COLORS) { const model = SIM.Sensors.tcsModel(s, surf[k]); K[k] = K[k] || ['', '', '', ''];
      tb.append(h('tr', {}, h('td', {}, lab), ...[0, 1, 2, 3].map(i => { const inp = h('input', { type: 'number', step: 'any', placeholder: String(model[i]) }); inp.value = K[k][i] ?? ''; inp.onchange = () => { K[k][i] = inp.value === '' ? '' : +inp.value; saveProfiles(); calc(); }; return h('td', {}, inp); }))); }
    box.append(h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Renk'), h('th', {}, 'Kırmızı (R)'), h('th', {}, 'Yeşil (G)'), h('th', {}, 'Mavi (B)'), h('th', {}, 'Filtresiz (C)'))), tb)),
      h('div', { class: 'row' }, h('label', { class: 'f' }, 'Kodundaki renk formülünü dene (r, g, b, c)', formula)), out,
      h('button', { class: 'btn sm danger', on: { click: () => { delete s.kalibrasyon; saveProfiles(); renderDevre(curProfile()); } } }, 'Ölçümleri temizle'));
    setTimeout(calc, 0);
  } else {
    box.append(h('p', { class: 'hint' }, 'analogRead değerlerini her yüzey için yaz; simülasyon bunları kullanır.'));
    const row = h('div', { class: 'fields' }); for (const [k, lab] of [['beyaz', 'Beyaz zemin'], ['kirmizi', 'Kırmızı'], ['mavi', 'Mavi'], ['yesil', 'Yeşil']]) row.append(fld(K, k, lab, { ph: String(surf[k].ir) }));
    box.append(row);
  }
  return box;
}
// ---------- DEVRE ----------
function renderDevre(p) {
  const root = $('secDevre'); root.innerHTML = ''; const D = p.devre = p.devre || {}; const rerender = () => renderDevre(p);
  D.surucu = D.surucu || { tip: 'L298N', sol: {}, sag: {} }; const S = D.surucu; S.sol = S.sol || {}; S.sag = S.sag || {};
  const tipKey = Object.keys(DRIVERS).find(k => k.toUpperCase() === String(S.tip || '').toUpperCase()) || 'L298N'; S.tip = tipKey; const dp = DRIVERS[tipKey].pins;
  const boardsHint = (p.kartlar || []).length > 1 ? `İki kart varsa pini "kartAdı:pin" yaz (ör. ${p.kartlar[0].id}:7).` : 'Pin: 7, A0 gibi.';
  root.append(card('Motor sürücüsü', h('div', { class: 'fields' }, fld(S, 'tip', 'Sürücü', { type: 'select', options: Object.fromEntries(Object.entries(DRIVERS).map(([k, v]) => [k, v.ad])), after: rerender }), DRIVERS[tipKey].stby ? pinFld(S, 'stby', 'STBY') : null),
    h('h3', {}, 'Sol motor'), h('div', { class: 'fields' }, ...dp.map(k => pinFld(S.sol, k, k.toUpperCase())), fld(S, 'sol_ters', 'Yönü ters', { type: 'check' })),
    h('h3', {}, 'Sağ motor'), h('div', { class: 'fields' }, ...dp.map(k => pinFld(S.sag, k, k.toUpperCase())), fld(S, 'sag_ters', 'Yönü ters', { type: 'check' })),
    h('p', { class: 'hint' }, boardsHint + (tipKey === 'L298N' || tipKey === 'L293D' ? ' EN boş bırakılırsa jumper takılı (tam hız) sayılır.' : ''))));
  D.led = D.led || { tip: 'iki_pin' }; const L = D.led;
  root.append(card('Köşe rengi LED\'i', h('div', { class: 'fields' }, fld(L, 'tip', 'Tip', { type: 'select', options: { iki_pin: 'Kırmızı + mavi LED (2 pin)', NeoPixel: 'NeoPixel şerit (1 pin)' }, after: rerender }),
    ...(L.tip === 'NeoPixel' ? [pinFld(L, 'pin', 'Veri pini')] : [pinFld(L, 'kirmizi_pin', 'Kırmızı pin'), pinFld(L, 'mavi_pin', 'Mavi pin')]), fld(L, 'x', 'x (cm)'), fld(L, 'y', 'y (cm)'), fld(L, 'z', 'z (cm)'))));
  // sensörler
  D.sensorler = D.sensorler || []; const list = h('div', { class: 'list' });
  D.sensorler.forEach((s, i) => {
    const t = String(s.tip || '').toUpperCase(); const def = SENSOR_TYPES[t] || SENSOR_TYPES.IR_ENGEL;
    const extra = [];
    if (t === 'IR_ENGEL') { extra.push(fld(s, 'menzil_cm', 'Menzil (cm)'), fld(s, 'ters', 'Algılayınca HIGH', { type: 'check' })); }
    if (t === 'TCRT5000') extra.push(fld(s, 'esik', 'Dijital eşik'));
    if (t === 'TCS3200') extra.push(fld(s, 'bakis', 'Bakış', { type: 'select', options: { asagi: 'Aşağı (zemin)', ileri: 'İleri (yumurta)' } }), fld(s, 'menzil_cm', 'Menzil (cm)'), fld(s, 'olcek', 'Ölçek % (S0/S1 yoksa)'));
    if (t === 'BUTON') extra.push(fld(s, 'deger', 'Değer', { type: 'select', options: { HIGH: 'Hep HIGH', LOW: 'Hep LOW', KIRMIZIDA_HIGH: 'Kırmızı köşede HIGH', MAVIDE_HIGH: 'Mavi köşede HIGH' } }));
    const calBox = (t === 'TCS3200' || t === 'TCRT5000') ? h('div', {}, calEditor(s, t)) : null;
    const automatic = calBox ? sensorOlcumKutusu(p, i, () => {
      saveProfiles();
      calBox.replaceChildren(calEditor(s, t));
    }) : null;
    list.append(h('div', { class: 'item' }, h('div', { class: 'top' }, fld(s, 'tip', 'Tip', { type: 'select', options: Object.fromEntries(Object.entries(SENSOR_TYPES).map(([k, v]) => [k, v.ad])), after: rerender }), fld(s, 'ad', 'Ad', { type: 'text', w: '150px' }),
      h('button', { class: 'btn sm danger', style: 'margin-left:auto', on: { click: () => { D.sensorler.splice(i, 1); saveProfiles(); rerender(); } } }, 'Sil')),
      h('div', { class: 'fields' }, ...def.pins.map(k => pinFld(s, k, k === 'pin' ? 'Pin' : k === 'dijital_pin' ? 'Dijital pin' : k.toUpperCase())), ...(t === 'BUTON' ? [] : [fld(s, 'x', 'x'), fld(s, 'y', 'y'), fld(s, 'z', 'Yükseklik'), fld(s, 'aci', 'Açı°')]), ...extra), automatic, calBox));
  });
  const addSel = h('select', {}, ...Object.entries(SENSOR_TYPES).map(([k, v]) => h('option', { value: k }, v.ad)));
  root.append(card('Sensörler', h('p', { class: 'hint' }, 'Konum robot merkezine göre cm (x ileri, y sola). Açı: 0 = ileri, + = sola.'), list, h('div', { class: 'row' }, addSel, h('button', { class: 'btn sm', on: { click: () => { D.sensorler.push({ tip: addSel.value, ad: SENSOR_TYPES[addSel.value].ad, x: 8, y: 0, z: 2, aci: 0 }); saveProfiles(); rerender(); } } }, '+ Sensör ekle'))));
  // servolar
  D.servolar = D.servolar || []; const sl = h('div', { class: 'list' });
  D.servolar.forEach((s, i) => sl.append(h('div', { class: 'item' }, h('div', { class: 'fields' }, fld(s, 'ad', 'Ad', { type: 'text', w: '150px' }), pinFld(s, 'pin', 'Pin'), fld(s, 'baslangic_aci', 'Başlangıç açısı°'), fld(s, 'hiz_derece_s', 'Hız (°/sn)', { ph: '450' }), h('button', { class: 'btn sm danger', on: { click: () => { D.servolar.splice(i, 1); saveProfiles(); rerender(); } } }, 'Sil')))));
  root.append(card('Servolar', sl, h('p', { class: 'hint' }, 'Servonun döndürdüğü parçayı Mekanik → Gelişmiş JSON\'da "servo_pin" ile bağla.'), h('button', { class: 'btn sm', on: { click: () => { D.servolar.push({ ad: 'Servo', pin: null, baslangic_aci: 90, hiz_derece_s: 450 }); saveProfiles(); rerender(); } } }, '+ Servo ekle')));
  // kart yerleşimi
  D.yerlesim = D.yerlesim || []; const ycols = [['ad', 'Kart', 'text'], ['x', 'x'], ['y', 'y'], ['z', 'z'], ['uzunluk', 'Uzunluk'], ['genislik', 'Genişlik'], ['kalinlik', 'Kalınlık'], ['renk', 'Renk', 'text']];
  const ytb = h('tbody'); D.yerlesim.forEach((c, i) => ytb.append(h('tr', {}, ...ycols.map(([k, , t]) => { const inp = h('input', { type: t === 'text' ? 'text' : 'number', step: 'any' }); inp.value = c[k] ?? ''; inp.onchange = () => { c[k] = t === 'text' ? inp.value : num(inp.value); saveProfiles(); }; return h('td', {}, inp); }), h('td', {}, h('button', { class: 'btn sm danger', on: { click: () => { D.yerlesim.splice(i, 1); saveProfiles(); rerender(); } } }, '×')))));
  root.append(card('Kartların iskelet üzerindeki yeri', h('p', { class: 'hint' }, 'Arduino, sürücü, pil gibi kartlar 3B iskelette bu konumlarda durur; kablolar bunlardan çizilir ve çakışma kontrolü yapılır.'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...ycols.map(c => h('th', {}, c[1])), h('th'))), ytb)),
    h('button', { class: 'btn sm', on: { click: () => { D.yerlesim.push({ ad: 'Yeni kart', x: 0, y: 0, z: 8, uzunluk: 5, genislik: 4, kalinlik: 1.2, renk: '#0e7490' }); saveProfiles(); rerender(); } } }, '+ Kart ekle')));
  // Fritzing
  const nf = h('input', { type: 'file', accept: '.xml,.txt', hidden: true });
  nf.onchange = () => { const f = nf.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { D.netlist = SIM.parseNetlist(String(r.result)); D.netlist.dosya = f.name; saveProfiles(); rerender(); toast(`${D.netlist.baglantilar.length} Arduino pini okundu`); } catch (e) { toast('Netlist okunamadı: ' + e.message); } }; r.readAsText(f); };
  const nc = card('Fritzing şeması', h('p', { class: 'hint' }, 'Fritzing\'de: Dosya → Dışa Aktar → XML Netlist. O dosyayı buraya yükle; Kontrol sekmesi şemayı bu sayfadaki pinlerle karşılaştırır (yanlış/eksik kablo).'), h('div', { class: 'row' }, h('label', { class: 'btn sm' }, D.netlist ? 'Yeniden yükle' : 'XML Netlist yükle', nf), D.netlist ? h('span', { class: 'hint' }, D.netlist.dosya || '') : null, D.netlist ? h('button', { class: 'btn sm danger', on: { click: () => { delete D.netlist; saveProfiles(); rerender(); } } }, 'Kaldır') : null));
  if (D.netlist) nc.append(h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Arduino pini'), h('th', {}, 'Şemada bağlı olan'))), h('tbody', {}, ...D.netlist.baglantilar.map(c => h('tr', {}, h('td', {}, c.pin), h('td', {}, c.parcalar.join(', ') || '—')))))));
  root.append(nc);
}
const _renderDevre0 = renderDevre; renderDevre = (p) => { _renderDevre0(p); bolumle($('secDevre'), 'devre', ['Motor sürücüsü', 'Sensörler']); };

// =====================================================================================
//                                  KONTROL
// =====================================================================================
$('bCheck').onclick = async () => {
  const p = byId($('selCheck').value); if (!p) return; const team = $('selCheckTeam').value; if (p._stl === undefined) await attachSTL(p);
  $('bCheck').disabled = true; $('prog').style.display = ''; const bar = $('prog').firstElementChild; bar.style.width = '0';
  const st = SIM.staticChecks(p); const tr = await SIM.runTrial(p, MatchClass, { sure: 15, team, saha: { tohum: seed }, kural: $('sKural').value, yesil_kose: $('sYesil').value, gercek: gercek(), onProgress: f => { bar.style.width = (f * 100).toFixed(0) + '%'; } });
  $('bCheck').disabled = false; $('prog').style.display = 'none';
  const all = st.items.concat(tr.items); const order = ['Kod', 'Kod-Devre', 'Hareket', 'Kurallar', 'Mekanik', 'Devre'];
  const titles = { Kod: 'Kod', 'Kod-Devre': 'Kod ↔ devre uyumu', Hareket: '15 saniyelik deneme', Kurallar: 'Yarışma kuralları', Mekanik: 'Mekanik', Devre: 'Devre' };
  const sym = { ok: '✓', warn: '!', err: '✕', info: 'i' }; const rank = { err: 0, warn: 1, info: 2, ok: 3 };
  const nErr = all.filter(x => x.level === 'err').length, nWarn = all.filter(x => x.level === 'warn').length;
  let html = `<div class="card"><h2>${esc(p.ad)} — ${nErr ? `<span class="bad">${nErr} hata</span>` : 'hata yok'}, ${nWarn} uyarı</h2><p class="hint">Hatalar gerçek robotta büyük ihtimalle sorun çıkarır; uyarılar kontrol edilmeli; i = bilgi.</p></div>`;
  for (const cat of order) { const items = all.filter(x => x.cat === cat).sort((a, b) => rank[a.level] - rank[b.level]); if (!items.length) continue;
    html += `<div class="card report"><h2>${titles[cat]}</h2>`; if (cat === 'Hareket' && tr.path.length > 1) html += pathSvg(tr);
    html += `<ul>${items.map(i => `<li><span class="ic ${i.level}">${sym[i.level]}</span><span>${esc(i.txt)}</span></li>`).join('')}</ul></div>`; }
  html += `<div class="card"><button class="btn pri" id="bWatch">Sahada izle</button> <button class="btn" id="bCopyRep">Raporu kopyala</button> <span class="hint">Bu robotu ${team === 'red' ? 'kırmızı' : 'mavi'} köşeye koyup maçı başlatır.</span></div>`;
  $('report').innerHTML = html;
  const repTxt = `${p.ad} — kontrol raporu (${nErr} hata, ${nWarn} uyarı)\n` + order.map(cat => { const it = all.filter(x => x.cat === cat).sort((a, b) => rank[a.level] - rank[b.level]); return it.length ? `\n## ${titles[cat]}\n` + it.map(i => `[${sym[i.level]}] ${i.txt}`).join('\n') : ''; }).join('') + '\n';
  $('bCopyRep').onclick = () => copyText(repTxt);
  $('bWatch').onclick = () => { $(team === 'red' ? 'selRed' : 'selBlue').value = p.id; setTab('saha'); startRun(); };
};
function pathSvg(tr) {
  const F = RULES.FIELD, Z = RULES.ZONE, col = tr.match.field.colors; const pts = tr.path.map(([x, y]) => `${(x * 100).toFixed(1)},${((F - y) * 100).toFixed(1)}`).join(' ');
  const eggs = tr.match.eggs.map(e => e.gone ? '' : `<circle cx="${(e.x * 100).toFixed(1)}" cy="${((F - e.y) * 100).toFixed(1)}" r="2.4" fill="${e.kind === 'red' ? col.kirmizi : e.kind === 'blue' ? col.mavi : e.kind === 'green' ? col.yesil : '#7a3a6a'}"/>`).join('');
  const s = tr.path[0], e = tr.path[tr.path.length - 1];
  return `<svg class="pathsvg" viewBox="-3 -3 256 256" role="img" aria-label="Robotun 15 saniyelik yolu"><rect x="0" y="0" width="250" height="250" fill="${col.zemin}" stroke="#cfd5dd"/>${tr.match.zones.map(z => `<rect x="${z.x0 * 100}" y="${(F - z.y1) * 100}" width="${(z.x1 - z.x0) * 100}" height="${(z.y1 - z.y0) * 100}" fill="${z.kind === 'red' ? col.kirmizi : z.kind === 'blue' ? col.mavi : col.yesil}"/>`).join('')}${eggs}<polyline points="${pts}" fill="none" stroke="#e67e00" stroke-width="2"/><circle cx="${s[0] * 100}" cy="${(F - s[1]) * 100}" r="4" fill="#16a34a"/><circle cx="${e[0] * 100}" cy="${(F - e[1]) * 100}" r="4" fill="#1d2430"/></svg><p class="hint">Yeşil: başlangıç, siyah: 15. saniye. Turuncu çizgi robotun izlediği yol.</p>`;
}

// ---------- Arıza testi ----------
function fillCut() { const p = byId($('selCheck').value); if (!p) return; let rb; try { rb = new SIM.Robot(p, 'red', { robots: [], eggs: [], zoneOf: () => null }); } catch (e) { return; } const seen = new Set();
  $('selCut').innerHTML = rb.hardwarePins().filter(h => h.kind !== 'link' && !seen.has(h.key) && seen.add(h.key)).map(h => `<option value="${h.key}">${esc(h.role)} — ${esc(keyLabel(h.key, rb.boards))}</option>`).join(''); }
$('selCheck').addEventListener('change', fillCut);
$('bCut').onclick = async () => {
  const p = byId($('selCheck').value); const key = +$('selCut').value; if (!p || isNaN(key)) return; const team = $('selCheckTeam').value; if (p._stl === undefined) await attachSTL(p);
  $('bCut').disabled = true; $('cutOut').innerHTML = '<p class="hint">Çalışıyor…</p>';
  const base = { sure: 15, team, saha: { tohum: seed }, kural: $('sKural').value, yesil_kose: $('sYesil').value };
  const a = await SIM.runTrial(p, MatchClass, Object.assign({ gercek: gercek() }, base));
  const g = gercek(); g.kesik = { [team]: [key] }; const b = await SIM.runTrial(p, MatchClass, Object.assign({ gercek: g }, base));
  $('bCut').disabled = false; const pick = (r) => r.items.filter(i => i.cat === 'Hareket').map(i => i.txt);
  const dist = (r) => { let d = 0; for (let i = 1; i < r.path.length; i++) d += Math.hypot(r.path[i][0] - r.path[i - 1][0], r.path[i][1] - r.path[i - 1][1]); return d; };
  const da = dist(a), db = dist(b); const verdict = db < da * 0.3 ? 'Robot bu kablo kopunca neredeyse duruyor.' : Math.abs(db - da) / Math.max(da, 0.01) < 0.15 ? 'Hareket mesafesi pek değişmiyor; ama davranış farklı olabilir, aşağıya bak.' : 'Robotun hareketi belirgin şekilde değişiyor.';
  $('cutOut').innerHTML = `<p><b>${esc($('selCut').selectedOptions[0].textContent)}</b> kopukken: ${verdict}</p><div class="fields" style="align-items:flex-start"><div style="flex:1 1 260px"><h3>Normal</h3>${pathSvg(a)}<ul>${pick(a).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div style="flex:1 1 260px"><h3>Kablo kopuk</h3>${pathSvg(b)}<ul>${pick(b).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>`;
};
// ---------- Toplu maç ----------
let batchStop = false;
$('bBatch').onclick = async () => {
  if ($('bBatch').dataset.run) { batchStop = true; return; }
  const A = byId($('selBatchA').value), B = byId($('selBatchB').value), N = +$('selBatchN').value; if (!A || !B) return;
  for (const p of [A, B]) if (p._stl === undefined) await attachSTL(p);
  $('bBatch').dataset.run = 1; $('bBatch').textContent = 'Durdur'; batchStop = false; const bar = $('progB').firstElementChild; $('progB').style.display = '';
  const rows = []; const kural = $('sKural').value, yk = $('sYesil').value;
  for (let i = 0; i < N && !batchStop; i++) {
    const aRed = i % 2 === 0, sd = 1000 + Math.floor(Math.random() * 1e6);
    const m = new Match({ profiles: aRed ? { red: A, blue: B } : { red: B, blue: A }, saha: { tohum: sd }, kural, yesil_kose: yk, gercek: gercek() }); const errs = m.compileAll();
    await new Promise(res => { const run = () => { const t0 = performance.now(); while (!m.isOver() && performance.now() - t0 < 30) m.step(m.dt); bar.style.width = (((i + m.time / m.matchTime) / N) * 100).toFixed(1) + '%'; if (!m.isOver() && !batchStop) setTimeout(run, 0); else res(); }; run(); });
    const r = m.result(), tA = aRed ? 'red' : 'blue', tB = aRed ? 'blue' : 'red';
    rows.push({ i: i + 1, sd, aRed, sA: r.sc[tA], sB: r.sc[tB], ownA: r.sc.detail[tA].own, ownB: r.sc.detail[tB].own, gA: r.sc.detail[tA].green, w: r.winner === tA ? 'A' : r.winner === tB ? 'B' : '-', reason: r.reason, errs: errs.length });
    renderBatch(A, B, rows, N);
  }
  delete $('bBatch').dataset.run; $('bBatch').textContent = 'Simülasyonu başlat'; $('progB').style.display = 'none';
};
function renderBatch(A, B, rows, N) {
  const n = rows.length, wa = rows.filter(r => r.w === 'A').length, wb = rows.filter(r => r.w === 'B').length, avg = (k) => (rows.reduce((s, r) => s + r[k], 0) / n).toFixed(1);
  const errNote = rows.some(r => r.errs) ? '<p class="msg err" style="display:block">Robotlardan birinin kodu derlenemedi; o robot hareket etmeden oynadı.</p>' : '';
  $('batchOut').innerHTML = `${errNote}<div class="stats"><div class="stat"><div class="k">${esc(A.ad)} kazandı</div><div class="v">${wa} / ${n} (%${(wa / n * 100).toFixed(0)})</div></div><div class="stat"><div class="k">${esc(B.ad)} kazandı</div><div class="v">${wb} / ${n}</div></div><div class="stat"><div class="k">Kazanan yok</div><div class="v">${n - wa - wb}</div></div>
    <div class="stat"><div class="k">Ort. puan ${esc(A.ad)}</div><div class="v">${avg('sA')}</div></div><div class="stat"><div class="k">Ort. puan ${esc(B.ad)}</div><div class="v">${avg('sB')}</div></div><div class="stat"><div class="k">Ort. kendi rengi (${esc(A.ad)})</div><div class="v">${avg('ownA')}</div></div></div>
    <div class="scroll" style="margin-top:10px"><table><thead><tr><th>#</th><th>${esc(A.ad)} köşe</th><th>Puan A</th><th>Puan B</th><th>Kazanan</th><th>Neden</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.i}</td><td>${r.aRed ? 'Kırmızı' : 'Mavi'}</td><td>${r.sA}</td><td>${r.sB}</td><td>${r.w === 'A' ? esc(A.ad) : r.w === 'B' ? esc(B.ad) : '—'}</td><td>${esc(r.reason)}</td><td><button class="btn sm" data-watch="${r.i}">İzle</button></td></tr>`).join('')}</tbody></table></div>`;
  $('batchOut').querySelectorAll('[data-watch]').forEach(b => b.onclick = () => { const r = rows[+b.dataset.watch - 1]; seed = r.sd; $('selRed').value = r.aRed ? A.id : B.id; $('selBlue').value = r.aRed ? B.id : A.id; setTab('saha'); startRun(); toast('Bu maç aynı yumurta dizilimi ve aynı sensör gürültüsüyle yeniden oynatılıyor (2B fizikte birebir aynı olur)'); });
}

// =====================================================================================
//                                  BAŞLANGIÇ
// =====================================================================================
function withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), ms))]); }
async function tryImport(urls) { let err; for (const u of urls) { try { return await withTimeout(import(u), 15000); } catch (e) { err = e; } } throw err; }
async function loadLibs() { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../kutuphane-85a5095079.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); await __MEB_LIBS.RAPIER.init(); return __MEB_LIBS; }
async function setEngine(mode) {
  running = false; $('bPause').textContent = '⏸︎ Duraklat'; $('bPause').disabled = true; /* maç başlamadan ikinci bir "Başlat" görünmesin */ use3d = mode === '3d' && !!libs; $('sEngine').value = use3d ? '3d' : '2d'; LS.set('mebsim3_motor', $('sEngine').value);
  MatchClass = use3d ? Match3D : Match; $('v3').style.display = use3d ? 'block' : 'none'; cv.style.display = use3d ? 'none' : 'block'; $('camWrap').style.display = use3d ? '' : 'none'; $('qWrap').style.display = use3d ? '' : 'none';
  await buildMatch(); if (use3d) { view3d.resize(); view3d.setMode($('sCam').value); view3d.focus = focusRobot(); }
}
$('sEngine').onchange = () => { if ($('sEngine').value === '3d' && !libs) { toast('3B motor yüklenemedi'); $('sEngine').value = '2d'; return; } setEngine($('sEngine').value); };
setInterval(() => { if (dirty && !running && match && tab !== 'robotlar') buildMatch(); }, 800);
(async () => {
  fillProfileSelects(); fillCut(); resize2d(); $('camWrap').style.display = 'none'; await buildMatch(); requestAnimationFrame(frame);
  $('ovl').textContent = '3B fizik motoru yükleniyor…';
  try {
    libs = await loadLibs(); Match3D = makeMatch3D(libs.RAPIER); view3d = makeView3D(libs.THREE, $('v3')); $('sQual').value = LS.get('mebsim3_grafik') || 'yuksek'; if ($('sQual').value !== 'yuksek') view3d.setQuality($('sQual').value);
    view3d.onPick = (e) => { const p = view3d.pick(e); if (eggEdit && eggDown(p)) { e.target.setPointerCapture(e.pointerId); return true; } const rb = pickRobot(p); if (!rb) return false; drag = { rb, dx: rb.state.x - p[0], dy: rb.state.y - p[1] }; e.target.setPointerCapture(e.pointerId); return true; };
    view3d.onDrag = (e) => { if (edrag) { eggMove(view3d.pick(e)); return true; } if (!drag) return false; dragMove(view3d.pick(e)); return true; };
    view3d.renderer.domElement.addEventListener('pointerup', () => { if (eggUp()) return; if (drag) { drag = null; buildMatch(); } });
    await setEngine(LS.get('mebsim3_motor') || '3d');
  } catch (err) { console.warn(err); $('sEngine').querySelector('option[value="3d"]').textContent = '3B (yüklenemedi)'; $('sEngine').value = '2d'; toast('3B motor yüklenemedi, 2B ile devam'); }
})();
})();

