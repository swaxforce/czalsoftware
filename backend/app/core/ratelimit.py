"""IP tabanli hiz siniri (slowapi).

Yalnizca urretimde aktif: SQLite ile lokal gelistirmede testler/panel
ayni IP'den cok fazla login yapabildigi icin sinir devre disi birakilir
(bkz. Settings._uretimde_guvenli_varsayilanlari_reddet).
"""
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import get_settings

limiter = Limiter(
    key_func=get_remote_address,
    enabled=get_settings().RATE_LIMIT_ENABLED,
)
