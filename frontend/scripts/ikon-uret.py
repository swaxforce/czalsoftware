"""Site ikonlarını kulüp logosundan üretir. Kullanım (frontend içinde):

    python -m pip install pillow && python scripts/ikon-uret.py
"""
from PIL import Image, ImageDraw

ZEMIN = "#04161b"
KAT = 4

logo = Image.open("public/assets/cs-logo.png").convert("RGBA")
k = min(logo.size)
sol, ust = (logo.width - k) // 2, (logo.height - k) // 2
logo = logo.crop((sol, ust, sol + k, ust + k)).resize((2048, 2048), Image.LANCZOS)
# Dosyanın köşeleri gri; sitede de logo daire olarak gösteriliyor.
maske = Image.new("L", logo.size, 0)
ImageDraw.Draw(maske).ellipse((6, 6, 2041, 2041), fill=255)
logo.putalpha(maske)


def uret(boy, oran, zemin, ad):
    n = boy * KAT
    t = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    cizim = ImageDraw.Draw(t)
    if zemin == "yuvarlak":
        cizim.rounded_rectangle((0, 0, n - 1, n - 1), radius=int(n * 0.22), fill=ZEMIN)
    elif zemin == "dolu":
        cizim.rectangle((0, 0, n, n), fill=ZEMIN)
    w = int(n * oran)
    t.alpha_composite(logo.resize((w, w), Image.LANCZOS), ((n - w) // 2, (n - w) // 2))
    t.resize((boy, boy), Image.LANCZOS).save(f"public/{ad}", optimize=True)


uret(48, 1, None, "favicon.png")
uret(192, 0.84, "yuvarlak", "icon-192.png")
uret(512, 0.84, "yuvarlak", "icon-512.png")
# Android ikonu kendi biçimine keser: önemli kısım ortadaki %80'de kalmalı.
uret(512, 0.7, "dolu", "icon-maske-512.png")
uret(180, 0.84, "dolu", "icon-180.png")
