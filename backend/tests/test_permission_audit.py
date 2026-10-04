"""Yetki denetimi — regresyon testi.

`scripts/audit_permissions.py` tabloyu üretip konsola basar. Bu dosya
o tabloyu CI'da da sabitler: bir uç nokta yanlış yetkiye bağlanırsa
(ör. staff olması gerekirken admin) test KIRMIZIYA döner.

Ayrıca ekip güncelleme uc noktasının varlığını da doğrular; bu uç nokta
denetim sırasında "BULUNAMADI" olarak keşfedildi ve eklendi.
"""
import importlib.util
from pathlib import Path

import pytest

BETIK = Path(__file__).resolve().parent.parent / "scripts" / "audit_permissions.py"

spec = importlib.util.spec_from_file_location("audit_permissions", BETIK)
assert spec and spec.loader, "denetim betigi yuklenemedi"
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


@pytest.mark.parametrize("dosya", ["club.py", "chat.py"])
def test_yetki_denetim_sorunsuz_gecer(dosya):
    """Beklenen yetki tablosu ile kodun uyumu (admin/senior/junior)."""
    kok = BETIK.parent.parent
    gercek = audit.tara(kok / "app" / "api" / "v1" / dosya)

    beklentiler = {**audit.BEKLENEN, **audit.BEKLENEN_CHAT}
    hatalar = []
    for yol, beklenen in beklentiler.items():
        # Bu dosyaya ait olmayan uç noktaları atla.
        onek = "/teams" if dosya == "club.py" and "/teams" in yol else (
            "/plans" if dosya == "club.py" and "/plans" in yol else None
        )
        if dosya == "chat.py" and not (
            yol.startswith("/chat") or yol.startswith("/loans")
            or yol.startswith("/maintenance") or yol.startswith("/stats")
        ):
            continue
        if dosya == "club.py" and not (
            yol.startswith("/teams") or yol.startswith("/plans")
        ):
            continue
        if yol not in gercek:
            hatalar.append(f"{yol}: kodda yok")
        elif gercek[yol] != beklenen:
            hatalar.append(f"{yol}: beklenen {beklenen}, kodda {gercek[yol]}")

    assert not hatalar, "\n".join(hatalar)


def test_staff_adı_alt_dize_sorunu_yok():
    """`require_admin_or_yetkili` staff'tir, admin DEĞİL.

    Regresyon: yardımcı fonksiyon önce "require_admin" arıyordu; alt dize
    olduğu için staff uç noktaları yanlışlıkla admin sanılıyor ve gerçek
    bir yetki açığı olduğu halde raporlanıyordu (ya da tersi: gerçek açık
    gizleniyordu).
    """
    assert audit.yetki_ad("require_admin_or_yetkili") == "staff"
    assert audit.yetki_ad("require_staff") == "staff"
    assert audit.yetki_ad("require_admin") == "admin"
    assert audit.yetki_ad("get_current_active_user") == "uye"


def test_ekip_guncelleme_uc_noktasi_var():
    """Ekip adı/açıklaması düzenlenebilmeli.

    Denetim sırasında keşfedildi: ekip kurulabiliyor ve silinebiliyordu
    ama adı DEĞİŞTİRİLEMİYORDU.
    """
    gercek = audit.tara(BETIK.parent.parent / "app" / "api" / "v1" / "club.py")
    assert "PATCH /teams/{team_id}" in gercek, "ekip güncelleme uc noktası eksik"
    assert gercek["PATCH /teams/{team_id}"] == "staff"


def test_bos_yol_cozumlenir():
    """`@teams_router.get("", ...)` -> `/teams` olarak okunmalı.

    Regex `+` kullanırsa boş yol eşleşmez ve "BULUNAMADI" hatası üretilir.
    """
    gercek = audit.tara(BETIK.parent.parent / "app" / "api" / "v1" / "club.py")
    assert "GET /teams" in gercek, "bos yol (liste uc noktasi) taninmadi"
    assert "GET /plans" in gercek