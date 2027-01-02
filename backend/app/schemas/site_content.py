"""Site içeriği bölümlerinin şemaları.

İçerik herkese açık sayfada çizildiği için her alanın türü, uzunluğu ve
bağlantısı burada denetlenir; bilinmeyen alan kabul edilmez.
"""
import re
from typing import Annotated, Any, Literal
from urllib.parse import urlsplit

from pydantic import (
    AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter,
    model_validator,
)

_SITE_GORSELI = re.compile(r"vitrin/[A-Za-z0-9_-]+\.(?:webp|png|jpg|jpeg)")
_YUKLENEN_GORSEL = re.compile(r"/api/v1/site-content/images/\d{1,9}")
_YASAK = re.compile(r"[\s\x00-\x1f\x7f\"'<>\\`]")


def _baglanti(deger: str) -> str:
    try:
        adres = urlsplit(deger)
        gecerli = adres.scheme in ("http", "https") and bool(adres.hostname)
    except ValueError:
        gecerli = False
    if not gecerli or _YASAK.search(deger) or "@" in adres.netloc:
        raise ValueError("Bağlantı https:// ile başlayan geçerli bir adres olmalı")
    return deger


def _gorsel(deger: str) -> str:
    if _SITE_GORSELI.fullmatch(deger) or _YUKLENEN_GORSEL.fullmatch(deger):
        return deger
    if deger.startswith("https://"):
        return _baglanti(deger)
    raise ValueError("Görsel yüklenmiş bir dosya ya da https:// adresi olmalı")


def _metin(en_cok: int, en_az: int = 1):
    return Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=en_az, max_length=en_cok)
    ]


Kisa = _metin(160)
Orta = _metin(500)
Uzun = _metin(3000)
Baglanti = Annotated[str, StringConstraints(strip_whitespace=True, max_length=600), AfterValidator(_baglanti)]
GorselAdresi = Annotated[str, StringConstraints(strip_whitespace=True, max_length=600), AfterValidator(_gorsel)]
Kimlik = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=60)]


class _Sema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Gorsel(_Sema):
    src: GorselAdresi
    alt: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    caption: Orta | None = None
    # False ise sitede "Görsel temsilîdir" notu çıkar.
    real: bool = False
    full: bool = False


class EtiketliBaglanti(_Sema):
    label: Kisa
    href: Baglanti


class Bolum(_Sema):
    title: Kisa
    text: list[Uzun] | None = Field(default=None, max_length=20)
    rows: list[Annotated[list[Orta], Field(min_length=2, max_length=2)]] | None = Field(
        default=None, max_length=30
    )
    image: Gorsel | None = None


class Madde(_Sema):
    title: Kisa
    text: Orta


class Sponsor(_Sema):
    name: Kisa
    text: Orta | None = None
    href: Baglanti | None = None
    logo: GorselAdresi | None = None


class Giris(_Sema):
    title: Kisa
    text: Orta
    image: Gorsel


class Ekip(_Sema):
    name: Kisa
    text: Orta
    prefix: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] | None = None


class Kulup(_Sema):
    text: Uzun
    teams: list[Ekip] = Field(max_length=12)


class Uye(_Sema):
    name: Kisa
    team: Kisa
    does: Orta | None = None
    photo: GorselAdresi | None = None


class Mezun(_Sema):
    name: Kisa
    year: Annotated[str, StringConstraints(pattern=r"^(?:19|20)\d\d$")]
    now: Orta | None = None
    quote: Orta | None = None
    photo: GorselAdresi | None = None


class Katilim(_Sema):
    text: Orta
    steps: list[Madde] = Field(max_length=12)
    parents: list[Orta] = Field(max_length=12)


class Soru(_Sema):
    q: Kisa
    a: Uzun


class Destek(_Sema):
    text: Orta
    ways: list[Madde] = Field(max_length=12)


Eposta = Annotated[
    str, StringConstraints(pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$", max_length=160)
]


class Iletisim(_Sema):
    instagram: Baglanti
    school: Baglanti
    email: Eposta | None = None
    # Siteyi gelistiren ekip; bos birakilirsa sitede gorunmez.
    developer: Kisa | None = None
    developerEmail: Eposta | None = None


class Proje(_Sema):
    id: Kimlik
    name: Kisa
    tagline: Orta
    visitorDetail: Uzun
    image: Gorsel | None = None
    how: list[Orta] | None = Field(default=None, max_length=20)
    sections: list[Bolum] | None = Field(default=None, max_length=20)
    now: Uzun | None = None
    kind: Literal["yazilim", "robotik", "yapay-zeka", "okul"]
    status: Literal["aktif", "gelistirme", "tasarim", "proje", "deneme", "tamam"]
    stack: list[Kisa] = Field(default_factory=list, max_length=30)
    view: Annotated[str, StringConstraints(pattern=r"^[a-z_]{1,40}$")] | None = None
    link: EtiketliBaglanti | None = None
    watch: EtiketliBaglanti | None = None
    public: bool = True


class Haber(_Sema):
    id: Kimlik
    tag: Kisa
    title: Kisa
    leadTitle: Kisa | None = None
    leadText: Orta | None = None
    projects: list[Kimlik] | None = Field(default=None, max_length=10)
    ranks: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=12)]] | None = Field(
        default=None, max_length=8
    )
    ranksNote: Kisa | None = None
    summary: Orta
    source: Kisa | None = None
    href: Baglanti | None = None
    when: Kisa | None = None
    image: Gorsel | None = None
    extra: Gorsel | None = None
    watch: EtiketliBaglanti | None = None
    body: list[Uzun] = Field(min_length=1, max_length=40)
    sections: list[Bolum] | None = Field(default=None, max_length=20)


class Yil(_Sema):
    year: Annotated[str, StringConstraints(pattern=r"^(?:19|20)\d\d$")]
    result: Kisa
    text: Orta
    club: bool = False


class HikayeAdimi(_Sema):
    title: Kisa
    when: Kisa | None = None
    text: list[Uzun] = Field(min_length=1, max_length=20)
    image: Gorsel | None = None
    image2: Gorsel | None = None


class KodArena(_Sema):
    show: bool = True
    title: Kisa
    text: Orta
    features: list[Kisa] = Field(default_factory=list, max_length=12)
    label: Kisa
    href: Baglanti
    note: Kisa | None = None
    # Siteden ayrilmadan cozulen ornek soru; kod bossa cizilmez.
    question: Kisa | None = None
    code: Annotated[str, StringConstraints(max_length=600)] | None = None
    options: Annotated[list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]], Field(max_length=6)] = Field(default_factory=list)
    answer: Kisa | None = None
    why: Kisa | None = None

    @model_validator(mode="after")
    def _cevap_siklarda(self):
        if self.code and self.answer not in self.options:
            raise ValueError("Doğru şık, şıklardan biriyle aynı yazılmalı")
        return self


class UygulamaIndir(_Sema):
    """Kulüp uygulamasının indirme bölümü; kapalıyken ziyaretçiye gönderilmez."""
    show: bool = False
    title: Kisa
    text: Orta
    label: Kisa
    href: Baglanti | None = None
    # Uygulamanın tarayıcıda açılan hâli; boşsa yalnız indirme sunulur.
    web: Baglanti | None = None
    note: Kisa | None = None
    steps: list[Madde] = Field(default_factory=list, max_length=8)

    @model_validator(mode="after")
    def _acikken_dosya_olmali(self):
        if self.show and not self.href:
            raise ValueError("Bölümü açmadan önce kurulum dosyasının adresini yaz")
        return self


class AydinlatmaMetni(_Sema):
    # Kapalıyken ne sitede ne kayıt formunda görünür, ziyaretçiye de gönderilmez.
    published: bool = False
    updated: Kisa | None = None
    sections: list[Bolum] = Field(default_factory=list, max_length=30)


def _benzersiz(alan: str):
    def denetle(liste: list) -> list:
        gorulen = [getattr(oge, alan) for oge in liste]
        if len(set(gorulen)) != len(gorulen):
            raise ValueError("Aynı ad ya da kimlik listede iki kez var")
        return liste
    return AfterValidator(denetle)


BOLUMLER: dict[str, TypeAdapter] = {
    "hero": TypeAdapter(Giris),
    "sponsors": TypeAdapter(Annotated[list[Sponsor], Field(max_length=30), _benzersiz("name")]),
    "club": TypeAdapter(Kulup),
    "members": TypeAdapter(Annotated[list[Uye], Field(max_length=100), _benzersiz("name")]),
    "alumni": TypeAdapter(Annotated[list[Mezun], Field(max_length=200), _benzersiz("name")]),
    "projects": TypeAdapter(Annotated[list[Proje], Field(max_length=60), _benzersiz("id")]),
    "news": TypeAdapter(Annotated[list[Haber], Field(max_length=100), _benzersiz("id")]),
    "years": TypeAdapter(Annotated[list[Yil], Field(max_length=60)]),
    "story": TypeAdapter(Annotated[list[HikayeAdimi], Field(max_length=20), _benzersiz("title")]),
    "join": TypeAdapter(Katilim),
    "faq": TypeAdapter(Annotated[list[Soru], Field(max_length=40), _benzersiz("q")]),
    "support": TypeAdapter(Destek),
    "arena": TypeAdapter(KodArena),
    "kuzgun": TypeAdapter(UygulamaIndir),
    "contact": TypeAdapter(Iletisim),
    "privacy": TypeAdapter(AydinlatmaMetni),
}


class IcerikKaydi(_Sema):
    data: Any
    # Düzenlemeye başlanan sürüm; hiç kaydedilmemişse 0.
    version: int = Field(default=0, ge=0)


class IcerikYaniti(BaseModel):
    data: Any
    version: int


class GorselYaniti(BaseModel):
    src: str
