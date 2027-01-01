"""Vitrin model proxy'si — ag erisimi ve onbellek testleri.

Gercek bir regresyon vardi: modeller dogrudan `raw.githubusercontent.com`
adresinden cekiliyordu ve bazi kullanicilarda baglanti
`net::ERR_CONNECTION_RESET` ile kopuyordu; vitrin bos kaliyordu.
Artik modeller backend tarafindan servis ediliyor, bu dosya o akisin
sozlesmesini ve onbellek davranisini sabitler.
"""
import threading

import app.api.v1.showroom as showroom
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

KUCUK = (
    "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets"
    "/main/Models/BoxTextured/glTF-Binary/BoxTextured.glb"
)


def test_model_listesi_basarili():
    """Vitrin model kimlikleri listelenir.

    Kullanici talebi: "vitrine daha fazla model ekle" -> hazir model
    havuzu genisletildi. Yeni modellerin URL'leri HTTP 200 ile dogrulandi.
    """
    r = client.get("/api/v1/showroom/models")
    assert r.status_code == 200, r.text
    assert set(r.json()["models"]) == {
        "toycar", "helmet", "avocado", "boombox",
        "lantern", "water_bottle", "sheen_chair", "dragon",
        "barramundi", "box",
    }


def test_hafif_model_listede_ve_boyut_tablosunda():
    """Kullanıcı "geç yükleniyor" dedi: hafif bir model (box) eklendi ve
    tüm modellerin boyutu kayıtlı, böylece arayüz "yavaş" uyarısı verebiliyor."""
    import app.api.v1.showroom as showroom

    assert "box" in showroom.KAYNAKLAR
    # Boyut tablosu her modeli kapsamalı (eksikse arayüz uyarı veremez).
    for model_id in showroom.KAYNAKLAR:
        assert model_id in showroom.BOYUTLAR_KB, f"{model_id} boyut tablosunda yok"
    # Hafif model gerçekten en küçüğü olmalı.
    en_kucuk = min(showroom.BOYUTLAR_KB, key=lambda k: showroom.BOYUTLAR_KB[k])
    assert en_kucuk == "box", f"en hafif model box olmalı, {en_kucuk} çıktı"


def test_bilinmeyen_model_404():
    """Olmayan model 404 doner (sessizce bos dosya degil)."""
    r = client.get("/api/v1/showroom/models/yok-boyle-bir-model")
    assert r.status_code == 404, r.text


def test_model_indirilir_ve_onbelleklenir(tmp_path, monkeypatch):
    """Model indirilir, dogru MIME ile sunulur ve ikinci istek onbellekten gelir.

    NOT: Saglanan sahte `_indir` GERCEKTEN diske YAZMAZ (o yazma isinin
    kendi icinde). Bu yuzden test, onbellek yazimini taklit eden bir
    sahte indirme kullanir: hem sayaci artirir hem de dosyayi yazar.
    Boylece "ikinci istek yeniden indirmemeli" davranisi dogru olculur.
    """
    icerik = b"GLB-test-icerigi" * 100
    sayac = {"indirme": 0}

    def sahte_indir(model_id, dosya_adi, url):
        sayac["indirme"] += 1
        # Gercek `_indir` yaptigi gibi onbellege yaz.
        showroom._onbellek_yolu(dosya_adi).write_bytes(icerik)
        return icerik

    monkeypatch.setattr(showroom, "_ONBELLEK", tmp_path)
    monkeypatch.setattr(showroom, "_indir", sahte_indir)
    monkeypatch.setitem(
        showroom.KAYNAKLAR, "test", ("BoxTextured.glb", KUCUK)
    )

    r = client.get("/api/v1/showroom/models/test")
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith("model/gltf-binary")
    assert r.content == icerik
    assert sayac["indirme"] == 1, "model bir kez indirilmeli"

    # Ikinci istek onbellekten gelir: UZAK KAYNAK BIR KEZ BILE CAGRILMAMALI.
    r2 = client.get("/api/v1/showroom/models/test")
    assert r2.status_code == 200
    assert r2.content == icerik
    assert sayac["indirme"] == 1, "onbellekten sunulmali, yeniden inmemeli"


def test_kaynak_ulasilamazsa_503(tmp_path, monkeypatch):
    """Kaynak sunucu erisilemezse 503 doner.

    Onemli: kullaniciya "bos sahne" yerine acik hata doner; vitrin bunu
    yakalayip ekranda gosterir.
    """
    def patlayan_indir(model_id, dosya_adi, url):
        raise RuntimeError("baglanti sifirlandi")

    monkeypatch.setattr(showroom, "_ONBELLEK", tmp_path)
    monkeypatch.setattr(showroom, "_indir", patlayan_indir)
    monkeypatch.setitem(showroom.KAYNAKLAR, "test", ("X.glb", KUCUK))

    r = client.get("/api/v1/showroom/models/test")
    assert r.status_code == 503, r.text
    assert "ula" in r.json()["detail"].lower()


def test_es_zamanli_istekler_tek_indirme_yapar(tmp_path, monkeypatch):
    """Ayni model icin es zamanli isteklerde kaynak YALNIZCA bir kez cagrilir.

    Kilit olmazsa her istek kendi indirmesini baslatir; Render gibi
    kotalı ortamlarda bu dis baglantiyi gereksiz tuketir.
    """
    icerik = b"GLB" * 50
    sayac = {"indirme": 0}
    kilit = threading.Lock()

    def yavas_indir(model_id, dosya_adi, url):
        with kilit:
            sayac["indirme"] += 1
        threading.Event().wait(0.05)          # yarisi es zamanli yakalasin
        # Gercek davranis gibi onbellege yaz; boylece kilidi bekleyen
        # istekler onbellekten servis edilir.
        showroom._onbellek_yolu(dosya_adi).write_bytes(icerik)
        return icerik

    monkeypatch.setattr(showroom, "_ONBELLEK", tmp_path)
    monkeypatch.setattr(showroom, "_indir", yavas_indir)
    monkeypatch.setitem(showroom.KAYNAKLAR, "test", ("X.glb", KUCUK))

    sonuclar = []
    iplikler = [
        threading.Thread(
            target=lambda: sonuclar.append(
                client.get("/api/v1/showroom/models/test")
            )
        )
        for _ in range(5)
    ]
    for t in iplikler:
        t.start()
    for t in iplikler:
        t.join()

    assert len(sonuclar) == 5
    assert all(r.status_code == 200 for r in sonuclar)
    assert sayac["indirme"] == 1, (
        f"kaynak {sayac['indirme']} kez cagrildi, 1 olmaliydi"
    )


def test_model_url_leri_kendi_sunucumuzu_gosterir():
    """Frontend artik GitHub'a degil kendi API'mize baglanir.

    Kullanicinin aginda GitHub'a erisim yok; URL'ler disarida kalirsa
    vitrin yine bos kalir ve bu regresyon sessizce geri gelir.
    """
    from pathlib import Path

    kaynak = (
        Path(__file__).resolve().parent.parent.parent
        / "frontend" / "src" / "Pages.tsx"
    ).read_text(encoding="utf-8")

    # Yorum satirlari disinda gercekten bir CDN adresi kalmali olmamali.
    kod = "\n".join(
        satir for satir in kaynak.splitlines()
        if not satir.lstrip().startswith(("*", "//", "/*"))
    )
    assert "raw.githubusercontent.com" not in kod, (
        "Vitrin model URL'leri dis CDN yerine kendi API'mizi kullanmali"
    )
    assert "/showroom/models/toycar" in kod