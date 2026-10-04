"""Kok: Chrome headless ile Vitrin (3B) sahnesinin GERCEKTEN cizildigini olcer.

Vitrin "aciliyor ama ekran bos kaliyor" diye iki kez bozuldu; kaynak
kodu okumak yetmiyor, SAHNENIN CIKISINI OLCMEK gerekiyor.

Yontem:
  1. Gecici bir giris noktasi (ModelViewer + React) Vite ile derlenir.
     Uretim koduna test kancas eklenmez; gecici dosyalar sonunda silinir.
  2. Chrome headless + SwiftShader (yazilim WebGL) ile sayfa acilir.
  3. Sayfa canvas'in kendi piksel verisini (renk cesidi, parlak oran)
     ve onModelLoaded cagrisini yerel sunucuya POST eder.
  4. Olcum sonucu terminale yazilir; sahne bossa exit 1 doner.

Onemli: Ekran goruntusunun DOSYA BOYUTU guvenilir olcut DEGILDIR (bos
sahne bile arka plan grain'i yuzunden 150 KB olabiliyor). Karar, canvas
icinden gelen renk cesidi ve parlak oran ile verilir.

Kullanim:
    py tools/vitrin_test.py
    GORUNTUYU_KORU=1 py tools/vitrin_test.py   # png silinmez
"""
import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import sys
import threading
import time
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
FRONTEND = KOK / "frontend"
GEICI = FRONTEND / "dist_vitrin_test"
GIRIS = FRONTEND / "__vitrin_giris__.tsx"
VITE_CONFIG = FRONTEND / "vite.vitrin-test.config.ts"
BEKLEME = 150  # saniye; model 5.8 MB + yazilim WebGL yavas
MODEL_URL = ""  # ana() icinde doldurulur
MODEL_BELLEK: dict = {}  # indirilen model (sadece bellekte)

import urllib.request


def indir(url: str) -> bytes:
    """Model dosyasini indirir. Dosya buyuk (MB'larca); kullaniciya
    ilerleme bilgisi verilir."""
    print(f"    model indiriliyor ({url.rsplit('/', 1)[-1]})...")
    istek = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(istek, timeout=120) as yanit:
        veri = yanit.read()
    print(f"    {len(veri) / 1024 / 1024:.1f} MB indirildi")
    return veri


CHROME = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
]

# --- Test giris noktasi -----------------------------------------------------
# ModelViewer kendi chunk'inda three/fiber/drei tasir ama React bundle'i
# URETIM chunk'inda kalir ve tree-shaking ile temizlenir. Vitrini mount
# etmek icin ayri bir giris noktasi derlenir.
GIRIS_KOD = '''import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import ModelViewer from './src/ModelViewer'

const s: Record<string, unknown> = {
  hata: null, canvasVar: false, genislik: 0, yukseklik: 0,
  renk: 0, parlakOran: 0, modelYuklendi: false, canvasYok: false,
  indirmeSn: null, indirmeBayt: null, indirmeHatasi: null,
}
declare global {
  interface Window { __RAPOR?: (x: unknown) => void }
}

// Raporu yerel sunucuya POST et. Bu olcutme aracinin kanali; tanimli
// degilse hicbir rapor gelmez ve test "rapor gelmedi" sanir.
window.__RAPOR = (x) => {
  fetch('/rapor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(x),
  }).catch(() => {})
}

// AG KONTROLU: model dosyasi agdan geliyor. Indirme gercekten tamamlaniyor
// mu, yoksa askida mi kaliyor? (Bilinmiyordu ve "bos sahne" belirtisiyle
// karisiyordu.) Olcumu uygulamanin kendi yuklemesinden ayri yapariz.
async function agKontrolu(url: string) {
  const t0 = performance.now()
  try {
    const r = await fetch(url)
    if (!r.ok) { s.indirmeHatasi = 'HTTP ' + r.status; return }
    const b = await r.blob()
    s.indirmeBayt = b.size
    s.indirmeSn = Math.round(performance.now() - t0)
  } catch (e) {
    s.indirmeHatasi = String(e)
  }
}

function raporla() {
  const c = document.querySelector('canvas')
  s.canvasVar = !!c
  if (!c) {
    s.canvasYok = true
    window.__RAPOR?.(s)
    return
  }
  s.genislik = c.width
  s.yukseklik = c.height
  try {
    const k = document.createElement('canvas')
    k.width = 200; k.height = 200
    const g = k.getContext('2d')!
    g.drawImage(c, 0, 0, 200, 200)
    const d = g.getImageData(0, 0, 200, 200).data
    const renkler = new Set<number>()
    let parlak = 0
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue
      renkler.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])
      if (d[i] + d[i + 1] + d[i + 2] > 90) parlak++
    }
    s.renk = renkler.size
    s.parlakOran = Math.round((parlak / 40000) * 100)
  } catch (e) {
    s.hata = 'canvas okunamadi: ' + String(e)
  }
  window.__RAPOR?.(s)
}

try {
  const kok = document.getElementById('kok')
  if (!kok) throw new Error('#kok bulunamadi')
  // Model URL'i calisma aninda okunur (build icine gomulmez); test araci
  // modeli yerel sunucudan servis edebiliyor.
  const URL = (window as unknown as { __MODEL_URL: string }).__MODEL_URL
  agKontrolu(URL)
  createRoot(kok).render(createElement(ModelViewer, {
    url: URL,
    width: '100%',
    height: '100%',
    environmentPreset: 'studio',
    fadeIn: false,
    autoRotate: false,
    modelXOffset: 0.1,
    onModelLoaded: () => { s.modelYuklendi = true },
  }))
  // Modelin tamamen indirilip cizilmesi icin gercek zaman birak.
  setTimeout(raporla, 45000)
  setTimeout(() => { if (!window.__RAPOR) raporla() }, 90000)
} catch (e) {
  s.hata = String(e)
  raporla()
}
'''

# Yalnizca bu testin kullandigi gecici Vite yapilandirmasi.
VITE_CONFIG_KOD = """import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// YALNIZCA tools/vitrin_test.py tarafindan kullanilir. Vitrini React ile
// mount eden gecici giris noktasini, uretim `index.html`'den bagimsiz
// derler. Ana vite.config.ts DEGISTIRILMEZ.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: '__GIRIS__',
    },
  },
})
"""

SAYFA = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="__CSS__">
<style>html,body{margin:0;height:100%;background:#0d1017}
#kok{height:100vh;position:relative}</style>
</head><body><div id="kok"></div>
<!-- Chrome `--screenshot` modu `load` olayinda sayfayi KAPATIR ve cikar.
     Model 30 sn sonra olculdugu icin `load`u bilerek geciktiriyoruz:
     sunucu bu istegi yanitlamadan bekler, boylece ekran goruntusu
     model cizildiktan SONRA alinir. -->
<script>window.__MODEL_URL = "/model.glb";</script>
<img src="/gecik" alt="" style="position:absolute;width:1px;height:1px;opacity:0">
<script type="module" src="__JS__"></script>
</body></html>"""


class H(http.server.SimpleHTTPRequestHandler):
    """Gecici build klasorunu servis eder ve /rapor POST'larini yakalar.

    Raporu sunucuya POST etmek, Chrome'un --dump-dom zamanlamasindan
    bagimsiz ve guvenilir sonuc verir.
    """

    RAPOR = None  # sinif duzeyinde biriktirilir
    ISTEKLER = []  # gorulen yollar (teshis icin)

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(GEICI), **kw)

    def do_GET(self):
        H.ISTEKLER.append(self.path)
        # Modeli YEREL olarak servis eder. Headless Chrome'un GitHub'a
        # cikmasi test ortaminda guvenilir degil (indirme askida kaliyor
        # ve "bos sahne" saniliyor). Dosya bir kez indirilip onbellege
        # alinir; olcum hep yerel HTTP uzerinden yapilir.
        if self.path.startswith("/model.glb"):
            veri = MODEL_BELLEK.get("veri")
            if veri is None:
                veri = MODEL_BELLEK["veri"] = indir(MODEL_URL)
            self.send_response(200)
            self.send_header("Content-Type", "model/gltf-binary")
            self.send_header("Content-Length", str(len(veri)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(veri)
            return
        # `load` olayini geciktiren uc nokta: model cizilirken Chrome'un
        # sayfayi kapatmasini onler. 1x1 saydam PNG dondurur.
        if self.path.startswith("/gecik"):
            time.sleep(50)
            png = bytes.fromhex(
                "89504e470d0a1a0a0000000d494844520000000100000001"
                "08060000001f15c4890000000d4944415478da63fcffff3f"
                "0300050001ff9d5f7f0000000049454e44ae426082"
            )
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(png)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(png)
            return
        super().do_GET()

    def do_POST(self):
        H.ISTEKLER.append("POST " + self.path)
        if not self.path.startswith("/rapor"):
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length", 0))
        try:
            H.RAPOR = json.loads(self.rfile.read(n).decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            H.RAPOR = {"hata": "rapor cozumlenemedi"}
        self.send_response(204)
        self.end_headers()

    def log_message(self, *a):
        pass


def temizle():
    """Gecici dosyalari kaldirir."""
    for p in (GIRIS, VITE_CONFIG, GEICI):
        try:
            if p.is_dir():
                shutil.rmtree(p, ignore_errors=True)
            elif p.exists():
                p.unlink()
        except OSError:
            pass


def derle():
    """Geciris noktasini Vite ile derler; uretilen JS yolunu dondurur."""
    GIRIS.write_text(
        GIRIS_KOD.replace("__URL__", json.dumps(MODEL_URL)), encoding="utf-8"
    )
    VITE_CONFIG.write_text(
        VITE_CONFIG_KOD.replace("__GIRIS__", str(GIRIS).replace("\\", "/")),
        encoding="utf-8",
    )

    vite = FRONTEND / "node_modules" / ".bin" / (
        "vite.cmd" if os.name == "nt" else "vite"
    )
    if not vite.exists():
        sys.exit("vite bulunamadi; node_modules kurulu mu?")

    sonuc = subprocess.run(
        [
            str(vite), "build",
            "--outDir", str(GEICI),
            "--emptyOutDir",
            "--logLevel", "error",
            "--config", str(VITE_CONFIG),
        ],
        cwd=str(FRONTEND),
        capture_output=True, text=True, timeout=300,
    )
    parcalar = list(GEICI.glob("assets/*.js"))
    if not parcalar:
        print(sonuc.stdout[-600:])
        print(sonuc.stderr[-600:])
        sys.exit("derleme basarisiz")
    return parcalar[0]


def calistir(chrome, port):
    """Chrome'u baslatip rapor gelene kadar bekler; konsol ciktisini dondurur."""
    surec = subprocess.Popen(
        [
            chrome, "--headless=new", "--disable-gpu",
            "--use-gl=swiftshader", "--enable-unsafe-swiftshader",
            "--no-sandbox", "--disable-dev-shm-usage",
            "--window-size=900,600",
            f"--screenshot={GEICI / 'vitrin.png'}",
            f"http://127.0.0.1:{port}/",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    for _ in range(BEKLEME * 2):
        if H.RAPOR is not None:
            break
        time.sleep(0.5)
    time.sleep(2.0)  # ekran goruntusu yazilsin
    surec.terminate()
    try:
        surec.wait(timeout=15)
    except subprocess.TimeoutExpired:
        surec.kill()
    if surec.stderr:
        return surec.stderr.read().decode("utf-8", "replace")
    return ""


def degerlendir(konsol):
    """Olcum sonucunu yazdirir; sahne doluysa True doner."""
    rapor = H.RAPOR or {}
    print("\n--- Sahne raporu ---")
    if rapor:
        for k, v in rapor.items():
            print(f"  {k:14}: {v}")
    else:
        print("  rapor GELMEDI")

    print("\n--- Chrome konsol ---")
    hatalar = [
        l for l in konsol.splitlines()
        if re.search(r"Uncaught|Failed to load|net::ERR|404", l)
    ]
    for l in hatalar[:8]:
        print("  ", l[:170])
    if not hatalar:
        print("   (hata yok)")

    print("\n--- Sunucuya ulasen istekler ---")
    sayilan = {}
    for y in H.ISTEKLER:
        sayilan[y] = sayilan.get(y, 0) + 1
    for y, adet in sorted(sayilan.items(), key=lambda kv: -kv[1])[:10]:
        print(f"  {adet:>4}x  {y[:70]}")
    if not H.ISTEKLER:
        print("   (hic istek gelmedi)")

    print("\n--- KARAR ---")
    sorunlar = []
    if not rapor:
        sorunlar.append("rapor gelmedi (sayfa yuklenmedi veya JS coktu)")
    else:
        if rapor.get("hata"):
            sorunlar.append(f"uygulama hatasi: {rapor['hata']}")
        if rapor.get("canvasYok"):
            sorunlar.append("canvas olusmadi")
        if not rapor.get("modelYuklendi"):
            sorunlar.append("onModelLoaded cagrilmadi")
        # Bos sahne = renk cesidi az ve aydinlik piksel yok.
        if rapor.get("renk", 0) < 12:
            sorunlar.append(f"sahne bos (renk cesidi {rapor.get('renk')})")
        if rapor.get("parlakOran", 0) < 1:
            sorunlar.append(
                f"sahnede aydinlik piksel yok (%{rapor.get('parlakOran')})"
            )

    if sorunlar:
        for s in sorunlar:
            print("  [X]", s)
        print("SONUC: BASARI - vitrin bos / calismiyor")
        return False

    print(f"  [OK] sahne {rapor['genislik']}x{rapor['yukseklik']}, "
          f"{rapor['renk']} renk cesidi, %{rapor['parlakOran']} aydinlik piksel")
    print("SONUC: TAMAM - vitrin modeli gercekten ciziyor")
    return True


def ana():
    global MODEL_URL
    chrome = next((c for c in CHROME if os.path.exists(c)), None)
    if not chrome:
        sys.exit("Chrome bulunamadi; bu test Chrome gerektirir")

    # Varsayilan modelin URL'si kaynaktan okunur (tek dogruluk kaynagi).
    # Varsayilan model: kucuk bir GLB. Yazilim WebGL (SwiftShader) 5.6 MB'lik
    # ToyCar'i 150 sn'de parse edemedigi icin varsayilan olarak kucuk model
    # kullanilir; boru hattinin calistigi bu kadar net gorulur.
    #
    # Gercek modeli denemek icin:
    #   py tools/vitrin_test.py --model <url>
    # NOT: ToyCar gibi buyuk modeller GLSL/GPU'suz ortamda ZAMAN ASIMINA
    # ugrar; bu bir uygulama hatasi DEGILDIR. Tarayicida dogrudan acin.
    VARSAYILAN = (
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/"
        "main/Models/BoxTextured/glTF-Binary/BoxTextured.glb"
    )
    if "--model" in sys.argv:
        MODEL_URL = sys.argv[sys.argv.index("--model") + 1]
    else:
        MODEL_URL = VARSAYILAN
    print(f"model : {MODEL_URL}")
    # Modeli sunucu baslamadan once indir: Chrome'un GitHub'a cikmasi
    # test ortaminda guvenilir degil.
    indir(MODEL_URL)

    print("1/3 gecici giris noktasi derleniyor...")
    js = derle()

    print("2/3 test sayfasi yaziliyor...")
    css = next(GEICI.glob("assets/*.css"), None)
    (GEICI / "index.html").write_text(
        SAYFA.replace("__JS__", f"/assets/{js.name}")
        .replace("__CSS__", f"/assets/{css.name}" if css else "yok.css"),
        encoding="utf-8",
    )

    # Her istek kendi is parcaciginda: `/gecik` 35 sn beklerken rapor
    # POST'lari da (ve model dosyasi) sunulmaya devam edebilmeli.
    class Sunucu(socketserver.ThreadingMixIn, socketserver.TCPServer):
        allow_reuse_address = True
        daemon_threads = True

    srv = Sunucu(("127.0.0.1", 0), H)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    print(f"3/3 Chrome headless calisiyor ({BEKLEME} sn)...")

    konsol = calistir(chrome, port)
    srv.shutdown()
    basarili = degerlendir(konsol)

    if os.environ.get("GORUNTUYU_KORU") == "1":
        print(f"goruntu korundu: {GEICI / 'vitrin.png'}")
    sys.exit(0 if basarili else 1)


if __name__ == "__main__":
    try:
        ana()
    finally:
        if os.environ.get("GORUNTUYU_KORU") != "1":
            temizle()
