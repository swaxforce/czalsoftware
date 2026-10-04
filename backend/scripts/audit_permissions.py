"""Yetki matrisi denetimi: 3 rol x tüm uc noktaları.

Bu betik TEK YERDE "hangi rol ne yapabilir?" tablosunu üretir. Elle aramak
yerine, koddan okuyup tabloyu basar; bir uc noktası yanlış yetkiye
bağlanırsa fark edilir.

Çalıştırma:  py backend/scripts/audit_permissions.py
"""
import re
from pathlib import Path

# Yol: bir uc noktası icin gerekli minimum yetki.
#   admin  = yalnizca yonetici
#   staff  = admin + senior
#   uye    = herkes (giris yapmis olmak yeterli)
BEKLENEN = {
    # Ekipler
    "GET /teams": "uye",
    "POST /teams": "staff",
    "GET /teams/{team_id}": "uye",
    "PATCH /teams/{team_id}": "staff",   # ad/aciklama duzenleme
    "DELETE /teams/{team_id}": "admin",
    "GET /teams/{team_id}/members": "uye",          # + ekip uyesi olma
    "POST /teams/{team_id}/members": "staff",
    "DELETE /teams/{team_id}/members/{user_id}": "staff",
    # Gorevler
    "GET /teams/{team_id}/tasks": "uye",            # + ekip uyesi olma
    "POST /teams/{team_id}/tasks": "staff",
    "PATCH /teams/{team_id}/tasks/{task_id}": "uye",  # + atanan uye (staff: her sey)
    "DELETE /teams/{team_id}/tasks/{task_id}": "admin",
    # Ekip mesajlari
    "GET /teams/{team_id}/messages": "uye",         # + ekip uyesi olma
    "POST /teams/{team_id}/messages": "uye",        # duyuru staff'a ozel
    "DELETE /teams/messages/{message_id}": "uye",   # yazan veya staff
    # Planlar
    "GET /plans": "uye",
    "POST /plans": "staff",
    "PUT /plans/{plan_id}": "staff",
    "DELETE /plans/{plan_id}": "admin",
}

# Sohbet uclari (chat.py)
BEKLENEN_CHAT = {
    "GET /chat/rooms": "uye",
    "GET /chat/messages": "uye",       # ekip odasi: uye olmak gerekir
    "POST /chat/messages": "uye",      # ekip odasi: uye olmak gerekir
    "PATCH /chat/messages/{message_id}": "uye",   # yazan veya staff
    "POST /chat/messages/{message_id}/pin": "uye",  # yazan veya staff
    "DELETE /chat/messages/{message_id}": "uye",   # yazan veya staff
    "DELETE /chat/messages": "admin",
    # Odunc
    "GET /loans": "uye",               # staff hepsini, uye kendisini
    "POST /loans": "uye",
    "POST /loans/{loan_id}/approve": "staff",
    "POST /loans/{loan_id}/reject": "staff",
    "POST /loans/{loan_id}/cancel": "uye",   # kendi talebi
    # Bakim
    "GET /maintenance": "uye",
    "POST /maintenance": "staff",
    "POST /maintenance/{log_id}/resolve": "staff",
    # Pano ozeti (dashboard sayfasi)
    "GET /stats/overview": "uye",
}


def yetki_ad(bagimlilik: str) -> str:
    """Bagimlilik ifadesini beklenen rol etiketine cevirir.

    DIKKAT: `require_admin` kontrolu `require_admin_or_yetkili` icinden de
    GECER (alt dize oldugu icin). Once daha OZEL ad (staff) kontrol
    edilmelidir; aksi halde staff uc noktalari yanlislikla "admin" sanilir
    ve hata raporlari uretilir.
    """
    if "require_admin_or_yetkili" in bagimlilik or "require_staff" in bagimlilik:
        return "staff"
    if "require_admin" in bagimlilik:
        return "admin"
    return "uye"


def tara(dosya: Path) -> dict:
    """Dosyadaki uc noktalarini ve bagimliliklarini dondurur.

    Router onekleri kodda degisken olarak tanimli:
        teams_router = APIRouter(prefix="/teams")
        plans_router = APIRouter(prefix="/plans")
        router       = APIRouter()            # oneksiz
    Bu yuzden dekoratordaki yola onek eklenir; aksi halde tum uc noktalari
    "/{team_id}" gibi gorunur ve eslesme bulunamaz.
    """
    metin = dosya.read_text(encoding="utf-8")
    # Router tanimlarindan prefix'leri cikar.
    onekler = {}
    for isim, onek in re.findall(
        r"(\w+_router)\s*=\s*APIRouter\(\s*prefix=\"([^\"]*)\"", metin
    ):
        onekler[isim] = onek

    sonuc = {}
    # Cok satirli dekorator: @router.get("/x",\n  response_model=...)
    bloklar = re.split(r"\n(?=@router\.|@teams_router\.|@plans_router\.)", metin)
    for blok in bloklar:
        m = re.search(
            r"@(?:(teams_router|plans_router|router))\."
            # YOL BOS OLABILIR: @teams_router.get("", ...) -> /teams.
            # Bu yuzden `+` degil `*` kullaniyoruz.
            r"(get|post|put|patch|delete)\(\s*\"([^\"]*)\"",
            blok,
        )
        if not m:
            continue
        onek = onekler.get(m.group(1), "")
        yol = f"{m.group(2).upper()} {onek}{m.group(3)}"
        # Fonksiyon imzasındaki Depends(...) ifadeleri
        bagimliliklar = re.findall(r"Depends\(([^)]+)\)", blok)
        sonuc[yol] = yetki_ad(",".join(bagimliliklar))
    return sonuc


def main():
    kok = Path(__file__).resolve().parent.parent
    gercek = {}
    gercek.update(tara(kok / "app" / "api" / "v1" / "club.py"))
    gercek.update(tara(kok / "app" / "api" / "v1" / "chat.py"))

    beklentiler = {**BEKLENEN, **BEKLENEN_CHAT}
    sorunlar = []

    print("=" * 68)
    print("YETKI MATRISI  (admin / senior / junior)")
    print("=" * 68)
    for yol, beklenen in beklentiler.items():
        gercek_rol = gercek.get(yol)
        if gercek_rol is None:
            sorunlar.append(f"{yol}: BULUNAMADI (kaldirilmis olabilir)")
            isaret = "?"
        elif gercek_rol != beklenen:
            sorunlar.append(
                f"{yol}: beklenen '{beklenen}', kodda '{gercek_rol}'"
            )
            isaret = "X"
        else:
            isaret = "OK"
        print(f"[{isaret:>2}] {yol:48} {beklenen}")

    # Kodda olup listede olmayan uc noktalar
    for yol in sorted(gercek):
        if yol not in beklentiler:
            print(f"[??] {yol:48} {gercek[yol]}  (tabloda yok)")
            sorunlar.append(f"{yol}: tabloda tanimsiz, elle gozden gecir")

    print("=" * 68)
    if sorunlar:
        print(f"{len(sorunlar)} SORUN:")
        for s in sorunlar:
            print("  -", s)
        raise SystemExit(1)
    print("TUM YETKI KURALLARI BEKLENDIGI GIBI.")


if __name__ == "__main__":
    main()