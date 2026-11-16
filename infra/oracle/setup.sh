#!/usr/bin/env bash
# KLUP backend kurulumu — Oracle Cloud Always Free VM (Ubuntu 22.04) üzerinde çalıştırılır.
# Kullanım: bash setup.sh /tmp/klup.env [repo-url] [branch]
# NOT: Bu dosya elle çalıştırılabilir ya da deploy.ps1 ile VM'ye kopyalanıp çalıştırılır.
set -euo pipefail

ENV_FILE="${1:-/tmp/klup.env}"
REPO_URL="${2:-https://github.com/swaxforce/czalsoftware.git}"
BRANCH="${3:-main}"
APP_DIR="$HOME/klup"

if [ ! -f "$ENV_FILE" ]; then
  echo "HATA: env dosyası bulunamadı: $ENV_FILE"
  echo "Önce deploy.ps1 ile .env kopyalayın ya da dosyayı elle oluşturun (bkz. .env.example)."
  exit 1
fi

# 1) Docker kur (yoksa). Yerel Postgres'e gerek YOK — DB Neon'da (dışarıda).
if ! command -v docker >/dev/null 2>&1; then
  echo ">>> Docker kuruluyor..."
  sudo apt-get update
  sudo apt-get install -y docker.io curl git
  sudo systemctl enable --now docker
fi

# 2) Repo klonla / güncelle
if [ -d "$APP_DIR/.git" ]; then
  echo ">>> Repo güncelleniyor ($BRANCH)..."
  git -C "$APP_DIR" fetch origin
  git -C "$APP_DIR" checkout "$BRANCH"
  git -C "$APP_DIR" pull origin "$BRANCH"
else
  echo ">>> Repo klonlanıyor..."
  git clone -b "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

# 3) Image build (Dockerfile CMD: alembic upgrade head && uvicorn → migration otomatik)
echo ">>> Docker image build ediliyor..."
docker build -t klup-backend "$APP_DIR/backend"

# 4) Eski container varsa sil, yenisini başlat (--env-file ile quoting sorunu yok)
echo ">>> Container başlatılıyor..."
docker rm -f klup-backend 2>/dev/null || true
docker run -d --name klup-backend --restart unless-stopped \
  -p 8000:8000 --env-file "$ENV_FILE" klup-backend

# 5) Sağlık kontrolü (migration bitene kadar /health 200 döner, /ready 503 olabilir)
echo ">>> Sağlık kontrolü bekleniyor..."
for _ in $(seq 1 30); do
  if curl -sf http://localhost:8000/health >/dev/null 2>&1; then
    echo "OK: backend ayakta."
    curl -s http://localhost:8000/health; echo
    echo "Log için: docker logs -f klup-backend"
    exit 0
  fi
  sleep 5
done
echo "HATA: backend 150 sn içinde açılmadı. Son loglar:"
docker logs --tail 50 klup-backend || true
exit 1
