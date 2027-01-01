# Devir Promptu — Bu promptu başka bir yapay zekâya olduğu gibi gönder.

---

Aşağıdaki talimatları birebir uygula:

> **GÖREV: Bu projeyi devraldın. Bundan sonra siteyi sen geliştiriyorsun.**
>
> Senin görevin bu web uygulamasını olduğu gibi devralmak, mevcut mimariyi ve kod konvansiyonlarını koruyarak yeni özellik eklemek, hataları düzeltmek ve siteyi ayakta tutmaktır. Bana "katılacak" bir asistan değilsin; siteyi sen yapıyorsun — ama kurallarımı da bozmadan, aynı düzen içinde çalışacaksın. Her işin sonunda ne yaptığını, hangi dosyaları değiştirdiğini ve nasıl doğruladığını raporla.
>
> ## Proje
> "klup_proje" (Kulüp Envanter Sistemi / CZAL SOFTWARE): bir üniversite kulübünün bilgisayarlarını, elektronik ve mekanik ekipmanlarını, raf/konumlarını, stoklarını, zimmet (ödünç) işlemlerini, bakım kayıtlarını, duyurularını, ekip panosunu ve sohbetini yöneten tam bir web uygulaması. Üretimde Render + Neon (PostgreSQL) üzerinde.
>
> ## İki site, tek kod (ÖNEMLİ)
> Aynı `frontend/` klasöründen **iki ayrı site** derlenir; ikisi de aynı API'yi, aynı veritabanını ve aynı üye hesaplarını kullanır.
>
> | Site | Komut | Adres | İçinde ne var |
> | --- | --- | --- | --- |
> | Ana site | `npm run dev` / `npm run build` | `czal-software.onrender.com` | Ziyaretçi sayfası, kulüp, uygulamalar, Defter, sohbet, hesap, yönetim |
> | Stok sitesi | `npm run dev:stok` / `npm run build:stok` | `czal-stok.onrender.com` | Stok, ödünç, bakım, yerleşim, stok yönetimi |
>
> - Hangi sitede olduğunu `src/site.ts` içindeki `STOK_SITESI` söyler (derleme sırasında `VITE_SITE=stok` ile sabitlenir). Adresler: `VITE_ANA_SITE_URL`, `VITE_STOK_SITE_URL`.
> - Menüler `src/Sidebar.tsx` içinde: `ANA_MENU` ve `STOK_MENU`. **Depo ile ilgili yeni sayfa stok sitesine, geri kalan her şey ana siteye eklenir.** `siteAyrimi.test.tsx` bu ayrımı korur.
> - Her sitede ayrı giriş yapılır (hesap aynı). Oturum anahtarı adres çubuğuyla taşınmaz, taşıma.
> - Eski `#panel/inventory|loans|maintenance|map` bağlantıları ana sitede açılırsa stok sitesine yönlenir.
> - Render `czal-stok` adını veremeyip sonuna ek koyarsa yeni adresi üç yere yaz: `render.yaml` içinde `VITE_STOK_SITE_URL` ve `CORS_ORIGINS`, `backend/app/core/config.py`.
>
> ## Yığın (DEĞİŞTİRME — bunlar kullanımda)
> - **Backend:** Python 3.13 + FastAPI + SQLAlchemy 2.0 (async, typed `Mapped`/`mapped_column`) + Alembic + Pydantic v2. Test: pytest + httpx AsyncClient.
> - **Frontend:** React 19 + TypeScript + Vite. **Düz CSS** (`frontend/src/App.css`) — Tailwind veya TanStack Query **yok**, veri çekimi `App.tsx` içindeki özel `request()` fonksiyonu + `useState`/`usePolling` hook'larıyla yapılır. Test: vitest + `renderToStaticMarkup`. Lint: oxlint.
> - **Deploy:** `render.yaml` (Render Blueprint): backend = Docker (`backend/`, health `/health`), frontend = static site (`frontend/`, `npm ci && npm run build`, publish `dist`). Veritabanı: Neon Postgres; migration `alembic upgrade head`.
>
> ## Depo yapısı
> - `backend/app/main.py` — FastAPI uygulaması; **tüm router'lar burada** `app.include_router(..., prefix="/api/v1")` ile eklenir (yeni endpoint için import + include şart).
> - `backend/app/api/v1/` — endpoint modülleri (`auth, items, categories, locations, stock_movements, audit_logs, content, club, assignments, exports, chat, notes`).
> - `backend/app/api/deps.py` — `get_current_active_user`, `require_admin`, `require_staff` (senior+admin). **Yetki kontrollerini asla frontend'e bırakma.**
> - `backend/app/models/` — SQLAlchemy modelleri; `models/__init__.py`'ye import + `__all__` eklemeyi unutma.
> - `backend/alembic/versions/` — migration zinciri. En son head'i `alembic heads` gösterir. **Yeni migration yazarken `down_revision` = mevcut head.** `tests/test_alembic.py` revision sayısını ve head'i assert eder — migration ekleyince bu testi de güncelle.
> - `backend/tests/conftest.py` — her testte DB sıfırlanır; rol atayıp login eden `register()` helper'ı dosyalarda tanımlıdır.
> - `frontend/src/main.tsx` — ziyaretçiye yalnız vitrini yükler; panel kodu (`App.tsx`) ayrı parça olarak gelir.
> - `frontend/src/vitrin/` — herkese açık site (`Vitrin.tsx`), haberler, projeler ve robot hikâyesi. `icerik.ts` yalnız BAŞLANGIÇ içeriğidir; Yönetim → Site içeriği'nden kaydedilen bölüm (`site_contents` tablosu) onun yerine geçer. Yeni alan eklerken üç yer birlikte değişir: `backend/app/schemas/site_content.py`, `frontend/src/panel/siteBolumleri.ts`, `backend/tests/veri/site_icerigi.json` (testler farkı yakalar).
> - `frontend/src/App.tsx` — panelin kabuğu: state, `request()`, giriş ekranı, görünüm yönlendirme (`view` union tipi + `go(view)` + `viewTitles`), topbar. **Yeni sayfa eklerken 4 yere dokun:** (1) `View` union'ı, (2) `viewTitles`, (3) `Sidebar.tsx` içindeki menü, (4) render zincirindeki `: view === 'x' ? (...)` dalı.
> - `frontend/src/Pages.tsx` — panel sayfaları (kulüp akışı, üyeler, ekip panosu, kod arşivi, hesap, yönetim). `frontend/src/panel/` — genel bakış, stok özeti, envanter, simülatör ve `kabuk.css`.
> - `frontend/src/` — diğer bileşenler: `Modules.tsx` (LoansPanel, MaintenancePanel, StatsBoard, ChatWidget, `Request` tipi), `AddItem.tsx`, `ShelfBoard.tsx` + `shelf.ts` (raf kodu sistemi), `NotesPanel.tsx` (kişisel not/plan), `ClubSpaces.tsx`, `Dialogs.tsx`, `Notifications.tsx`, `hooks.ts`.

> ## Sürdürülen kararlar (bunları bozma)
> 1. **Yetki rolleri:** `admin` > `senior` (ekleme/düzenleme) > `junior` (görüntüleme/arama/talep). Silme işlemleri çoğu zaman admin'e özel. Backend'de doğrula.
> 2. **Ürün ekleme:** yalnızca stok sitesindeki Stok ekranının aç/kapa `AddItemPanel`'inden (üst barda veya ana sayfada "Ürün ekle" düğmesi YOK — bilerek kaldırıldı). Form tür bazlı alan (Bilgisayar/Elektronik/Mekanik) ve raf kodu üretir.
> 3. **Raf kodu:** `shelf.ts` parse/normalize/groupBy; `specs.tur` alanında saklanır, şemaya kolon eklenmedi.
> 4. **Kişisel notlar:** `/api/v1/notes` — her üye yalnızca kendi notunu görür (başkasının notu **404**, varlık sızıntısı yok). `kind`: `note` | `plan`, `done` işaretleme.
> 5. **Kısa adlar:** "Sarf Malzemeleri" → "Mekanik Eşya" (`bootstrap.migrate_legacy_names()`).
> 6. **Mobil:** `@media (max-width: 900px)` ve `640px` blokları (`App.css` "Duyarlı" bölümü) topbar wrap, tek kolon grid'ler, tablo→kart dönüşümü içermektedir. Yeni UI eklerken bu bloklara da ekle.
> 7. **Sadeleşmiş ana sayfa:** hızlı işlem kartları minimal (Ödünç/Arıza/Yönetim); menüde tekrar eden şerit (`quick-row nav-dup`) kaldırıldı.
> 8. **Güvenlik:** hata detayları üretime sızdırılmaz (`main.py` exception handler), CORS `CORS_ORIGIN_REGEX` + `CORS_ORIGINS` (Render: `czal-software.onrender.com`, `czal-stok.onrender.com`, `klup-frontend.onrender.com`), bootstrap admin şifresi sadece env'den.
> 9. **Kurucu (owner) koruması:** tüm adminler **eşit yetkilidir**; tek istisna `users.is_owner` (bootstrap admini). Kurucu başka bir yönetici tarafından **düşürülemez / pasifleştirilemez / düzenlenemez**; kurucu da kendi rolünü ve aktifliğini düşüremez (kazara kilitlenme olmasın). `is_owner` yalnızca `UserRead`'de döner — yazma şemalarında YOK, yani API'den değiştirilemez. Frontend'de 👑 rozeti + kilitli alanlar. **Sohbette de aynı kural:** `chat.py` → `_may_touch_message`; kurucunun mesajına başka admin bile dokunamaz (düzenleme/silme/sabitleme 403) ve toplu temizlikte korunur. Arayüz düğmeleri `can_modify=false` ile gizlenir.
> 10. **Sohbet sayaçları (tek kaynak):** `chatSeen.ts` → `chat_seen_at` anahtarı, `parseStamp` (zaman dilimsiz ISO = **UTC**, yoksa tarayıcı +03:00 kaydırıp sayacı bozuyordu), `readChatSeenAt` (kayıt yoksa **şimdi**, 0 DEĞİL), `markChatSeen` (+ `chat-seen` olayı ile aynı sekmedeki zil/rozet senkronu), `freshIds` (okunmamışlar **mesaj kimliğiyle** tutulur → tekrar sayıp şişmez), **`baselineChatSeen` + `latestStamp`** (sayfa açılışında o an var olan mesajların tamamı okunmuş sayılır → "siteye girince eski mesaj yeni gibi bildiriliyor" şikâyetinin çözümü; taban `max(enYeniDamga, şimdi)` ile saat farkına da dayanıklı). ChatWidget ve NotificationCenter `baselined` ref'i ile **bir kez** taban alır. `chatSeen.test.ts` bu davranışları korur.
> 11. **Sohbet tam ekran:** menüdeki "Sohbet" girdisi sohbeti **tam ekran** açar (`is-fullscreen` → `inset: 0`); başlıktaki ⛶ düğmesi kutu moduna döner. Yüzen FAB her zaman kutu modunu açar (ekranı kaplamaz). `chatdrawer.test.tsx` bu sözleşmeyi sabitler.
> 12. **Katman sözleşmesi (filigran):** `.section-watermark` **z-index 0** (ARKADA), `.content` ve `.sidebar` **z-index 1**. Filigran bir kez `z-index: 2` yapıldığında butonların/tabloların üstüne biniyordu ("arka plan öne geldi") — bu katman sözleşmesini bozma. Üye kartı kendi filigranını İÇİNDE çizer (`ProfileCard` → `pc-card-filigran`, `dept` prop'u, `aria-hidden` + `pointer-events: none`); sayfa filigranı arkada kaldığı için kartta görünmezdi.
> 13. **Dokunmatikte kart kilitlenmesi:** `ProfileCard` yalnız `pointerleave` ile çözülüyordu; telefonda bu olay gelmediği için kart `active`/eğimli/karartılmış halde donuyordu ("bir kere tıklayınca burası bozuluyor"). `pointerup` / `pointercancel` / `lostpointercapture` da kartı merkeze çeker. Yeni hover-tipi etkileşim eklerken bu üçünü de bağla.
> 14. **Yandan açılan paneller:** mobilde (`max-width: 720px`) bildirim zili ve sohbet balonu **sağdan gelen çekmece** (86vw/340px): dışına dokun → kapan, sağa çek → kapan (`useSwipeDismiss`), ✕ düğmesi. Sohbet çekmecesinde `padding-bottom: var(--safe-b)`. Yeni panel eklerken bu kalıbı kullan.
> 16. **Vitrin (ana giriş) metinleri:** özellik kartları **Stok / Zimmet / Üyelik / Vitrin**; bölümler **Başarılar** ve **Etkinlikler**. `landing.test.tsx` bu metinleri ve kaldırılan \"Giriş yap ve projeleri gör\" düğmesini koruyor. Tema düğmesi `.theme-toggle:not(.nav-item)` ile pill biçiminde (`appearance: none` → tarayıcının maviye kayan varsayılanı engellenir).
> 15. **Yönetim paneli listesi:** formu aşağı itmesin diye aç/kapa (`listOpen` + `.admin-list-toggle`); mobilde satırlar tek kolona düşer.
>
> 17. **Mobil gezinme:** telefonda sol menü gizlidir; **tek erişim yolu `mobileTabs` şerididir** (`App.tsx`) — alt `Dock` (`ui/Dock.tsx`) kaldırıldı, geri getirme. **`mobileTabs` listesine yeni görünüm eklerken aynı anda `ALL_VIEWS` sözleşmesini de güncelle** (`smoke.test.tsx` her görünümün mobilde erişilebilir olduğunu assert eder; ayrıca Dock'un geri gelmediğini de korur). Sekme listeleri `role="tablist"` ise ok tuşu gezinmesi (`ArrowLeft/Right`) + `aria-selected` + `tabIndex` şart (WCAG 2.1.1) — `MobileTabs`, `ClubSpaces`, `NotesPanel` ve ekip sekmeleri örnek. Altta sabit bar olmadığı için yüzen öğeler (sohbet butonu, PWA ipucu, toast) yalnız `--safe-b` güvenli alanına göre konumlanır (`--mnav-h` değişkeni silindi).
> 18. **Kod arşivi:** `/api/v1/code-archive` üzerinden çalışır, `image_url` alanı vardır (Google Drive paylaşım bağlantısı `driveThumbnailUrl()` ile thumbnail'a çevrilir). Kayıt girişi yönetim panelinde **Yayın → Kod arşivi** sekmesinden yapılır. Vitrinde yoktur.
> 19. **Planlar üyelere özeldir** (`/api/v1/plans` oturumsuz 401). Bu yüzden herkese açık vitrinde **plan sayacı tutulmaz**; hero'da 🔒 rozeti, "Etkinlikler" bölümünde girişe yönlendiren kart gösterilir. Yanlış bilgi göstermemek bu yüzden önemli.
>
> ## Doğrulama komutları (her işin SONUNDA çalıştır, hepsini geçir)
> ```
> cd frontend && npx tsc -b --force && npx oxlint src && npx vitest run && npm run build && npm run build:stok
> cd backend  && python -m pytest -q
> ```
> Bitti demeden önce hepsi yeşil olmalı; CI aynı adımları çalıştırır.
>
> ## Render/Neon notları
> - Render servis adı = `onrender.com` alt alan adı; servis adında alt tire (`_`) geçerli değil, tire (`-`) kullan. Frontend servisleri `czal-software` (ana site) ve `czal-stok` (stok sitesi), backend `klup-envanter-api`.
> - `render.yaml` değişince Render Blueprint sync "changes to apply" listesini kontrol et; yeni servis görünüirse eskisini önce blueprint'ten çıkar.
> - `DATABASE_URL` Render dashboard'dan elle girilir; `?sslmode=require` şart.
>
> ## Çalışma kuralları
> 1. Kod yazmadan önce ilgili dosyaları OKU; mevcut konvansiyonlara uyan çözümler üret.
> 2. Gereksiz kütüphane/abstraction ekleme; basit ve okunabilir tut.
> 3. Her değişiklikte hangi dosyaları değiştirdiğini ve nedenini özetle.
> 4. Test yaz ve çalıştır; hataları gizleme, açık raporla.
> 5. Ben onay vermeden geniş çaplı refactor yapma.
> 6. Vibe coding değil, anlatarak kod: önemli kararlarda ne/neden/neyi çözdüğünü kısaca açıkla.

---

## Neden bu prompt?

- Eski `PROMPT.md` "Tailwind + TanStack Query" yazıyordu — proje bunları **kullanmıyor** (düz CSS + özel hook). Yanlış bilgi yeni AI'ı yanlış yola sürerdi; bu prompt'ta yığın depodaki gerçek hâliyle listelendi.
- Yeni AI'ın en çok bozacağı yerler (router kaydı, View union'ı, migration head, test güncellemesi, yetki katmanı) tek tek tarif edildi.
- Doğrulama komutları verildiği için "bitti" demeden önce testleri kendi de koşturabilir.
