# Kulüp Envanter Sistemi - Backend

FastAPI tabanlı backend servisi. Kullanıcı kimlik doğrulama, rol bazlı erişim ve envanter verilerini yönetir.

## Gereksinimler

- Python 3.11+
- pip

## Kurulum

```powershell
cd C:\Users\kerem\OneDrive\Desktop\klup_proje\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Ortam değişkenleri

Projede `.env` dosyası kullanılabilir. Örnek dosya için `.env.example` dosyasına bakın.

```powershell
Copy-Item .env.example .env
```

## Test çalıştırma

```powershell
python -m pytest -q
```

## Uygulamayı çalıştırma

```powershell
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Erişim noktaları

- Swagger UI: http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/api/health

## Temel yapı

- `app.main`: FastAPI uygulaması
- `app.api`: API route katmanı
- `app.models`: SQLAlchemy modelleri
- `app.schemas`: Pydantic şemaları
- `app.db`: veritabanı bağlantısı ve taban sınıfı
- `alembic`: veritabanı migrasyonları

## Notlar

- Varsayılan veritabanı SQLite kullanır.
- Gerçek üretim ortamında PostgreSQL ve güçlü bir secret key kullanılması önerilir.
