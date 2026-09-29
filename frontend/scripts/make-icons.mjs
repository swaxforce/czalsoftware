/**
 * PWA ikonlarını üretir (dış bağımlılık yok: Node'un zlib'i ile PNG yazar).
 *
 * Neden: Chrome/Android ve iOS ana ekrana eklerken PNG ikon bekler; SVG her
 * platformda kabul edilmiyor. Marka işareti (OX) kod ile çizilir, böylece
 * tasarım dosyası olmadan da ikonlar yeniden üretilebilir.
 *
 * Kullanım: npm run icons   →  public/icon-180.png, icon-192.png, icon-512.png
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public')

const NAV = [0x16, 0x21, 0x1c] // --nav  (#16211c)
const NAV_LIGHT = [0x1e, 0x30, 0x27]
const LIME = [0xd8, 0xed, 0x3e] // --lime (#d8ed3e)

/** Yumuşak kenar: mesafeyi 0..1 opaklığa çevirir. */
const aa = (dist, edge) => Math.min(1, Math.max(0, (edge - dist) + 0.5))

/**
 * Tek bir piksel için renk: koyu zemin üzerine lime "OX" işareti.
 * O → halka, X → iki çapraz çubuk (marka logosu).
 */
function pixel(x, y, n) {
  const cx = x + 0.5
  const cy = y + 0.5
  // Zemin: köşeden merkeze doğru hafif aydınlanan degrade (düz renk olmasın).
  const d = Math.hypot(cx / n - 0.5, cy / n - 0.5) * 1.6
  let r = NAV[0] + (NAV_LIGHT[0] - NAV[0]) * (1 - d)
  let g = NAV[1] + (NAV_LIGHT[1] - NAV[1]) * (1 - d)
  let b = NAV[2] + (NAV_LIGHT[2] - NAV[2]) * (1 - d)

  // O halkası
  const oCenter = [n * 0.35, n * 0.5]
  const oDist = Math.abs(Math.hypot(cx - oCenter[0], cy - oCenter[1]) - n * 0.155)
  // X çaprazları
  const xCenter = [n * 0.67, n * 0.5]
  const dx = Math.abs(cx - xCenter[0])
  const dy = Math.abs(cy - xCenter[1])
  const half = n * 0.145
  let xDist = Math.abs(dx - dy) / Math.SQRT2 // |y-x| işaretli mesafe / √2
  if (dx > half || dy > half) xDist = 1e9

  const ink = Math.max(aa(oDist, n * 0.052), aa(xDist, n * 0.045))
  r = r + (LIME[0] - r) * ink
  g = g + (LIME[1] - g) * ink
  b = b + (LIME[2] - b) * ink
  return [Math.round(r), Math.round(g), Math.round(b)]
}

/* ---- PNG yazımı (RGBA, filtre 0) ---- */
const crcTable = (() => {
  const t = new Int32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[i] = c
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** Tek renkli, kenarları yuvarlatılmış (maske uyumlu) kare ikon üretir. */
function makePng(n) {
  const raw = Buffer.alloc((n * 4 + 1) * n)
  const radius = n * 0.22
  for (let y = 0; y < n; y++) {
    const rowStart = y * (n * 4 + 1)
    raw[rowStart] = 0 // filtre: none
    for (let x = 0; x < n; x++) {
      // Yuvarlatılmış köşeler (maskable ikon için güvenli alan).
      const px = Math.min(x + 0.5, n - x - 0.5)
      const py = Math.min(y + 0.5, n - y - 0.5)
      const cornerDist = radius > 0 && px < radius && py < radius
        ? Math.hypot(radius - px, radius - py) - radius
        : -1
      const [r, g, b] = pixel(x, y, n)
      const alpha = cornerDist > 0 ? 0 : 255
      const i = rowStart + 1 + x * 4
      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = b
      raw[i + 3] = alpha
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(n, 0)
  ihdr.writeUInt32BE(n, 4)
  ihdr[8] = 8 // bit derinliği
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(outDir, { recursive: true })
for (const n of [180, 192, 512]) {
  const file = join(outDir, `icon-${n}.png`)
  writeFileSync(file, makePng(n))
  console.log(`✓ icon-${n}.png yazıldı`)
}
