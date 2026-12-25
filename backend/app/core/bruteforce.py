"""Kaba kuvvet (brute-force) koruması: kademeli kilitleme + güvenli istemci IP tespiti.

Bellek içi kayan pencere (15 dk) ile hem IP, hem kullanıcı tanımlayıcısı,
hem de (IP, tanımlayıcı) çifti bazında hatalı denemeler izlenir:
  - 5 hata  -> 60 sn kilit
  - 8 hata  -> 300 sn (5 dk) kilit
  - 12 hata -> 900 sn (15 dk) kilit
  - 15+ hata -> 1800 sn (30 dk, üst sınır) kilit

Thread-safe ve async-safe (CPython'da kilitleme süresi nanosaniye mertebesinde).
Not: Çoklu worker dağıtımlarında merkezi depo (Redis) tercih edilebilir;
Render Free Tek-worker konteyner için sıfır-bağımlılık bellek içi yapı idealdir.
"""
from __future__ import annotations

import ipaddress
import math
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Callable

from fastapi import Request

from app.core.config import get_settings

WINDOW_SECONDS = 15 * 60  # 15 dk kayan pencere
MAX_LOCKOUT_SECONDS = 1800  # 30 dk üst sınır
PRUNE_INTERVAL_SECONDS = 300
MAX_BUCKETS = 10_000

# (asgari hata sayisi, kilit suresi saniye) — azalan sirada kontrol edilir.
LOCKOUT_TIERS: tuple[tuple[int, int], ...] = (
    (15, 1800),
    (12, 900),
    (8, 300),
    (5, 60),
)


def _monotonic() -> float:
    return time.monotonic()


def _lockout_duration(failure_count: int) -> int:
    for threshold, duration in LOCKOUT_TIERS:
        if failure_count >= threshold:
            return min(duration, MAX_LOCKOUT_SECONDS)
    return 0


def _validate_ip(raw: str | None) -> str | None:
    """Başlıktan gelen IP metnini doğrula; geçersiz veya aşırı uzun değerleri reddet."""
    if not raw:
        return None
    candidate = raw.strip()
    if not candidate or len(candidate) > 64:
        return None
    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError:
        return None


def get_client_ip(request: Request) -> str:
    """Proxy arkasında gerçek istemci IP adresini güvenli şekilde çözümle.

    Öncelik sırası:
      1) `CF-Connecting-IP` (Cloudflare kenar başlığı)
      2) `X-Forwarded-For` ilk geçerli IP girdisi
      3) `request.client.host`
    """
    cf_ip = _validate_ip(request.headers.get("cf-connecting-ip"))
    if cf_ip:
        return cf_ip

    xff = request.headers.get("x-forwarded-for") or ""
    if xff:
        first_hop = xff.split(",", 1)[0]
        xff_ip = _validate_ip(first_hop)
        if xff_ip:
            return xff_ip

    if request.client and request.client.host:
        client_ip = _validate_ip(request.client.host)
        return client_ip or request.client.host.strip()[:64]
    return "unknown"


@dataclass
class _Bucket:
    failures: deque[float] = field(default_factory=deque)
    locked_until: float = 0.0
    last_seen: float = 0.0


class BruteForceGuard:
    """IP, tanımlayıcı ve (IP, tanımlayıcı) bazlı kademeli kilitleme koruyucusu."""

    def __init__(self, clock: Callable[[], float] | None = None) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[tuple[str, str, str], _Bucket] = {}
        self._last_prune: float = 0.0
        self._clock = clock

    def _now(self) -> float:
        if self._clock is not None:
            return self._clock()
        return _monotonic()

    @staticmethod
    def _is_enabled() -> bool:
        return bool(get_settings().BRUTEFORCE_PROTECTION_ENABLED)

    @staticmethod
    def _keys(scope: str, ip: str, identifier: str) -> list[tuple[str, str, str]]:
        norm_scope = (scope or "login").strip().lower()
        norm_ip = (ip or "unknown").strip().lower()[:64]
        norm_id = (identifier or "").strip().lower()[:128]
        keys: list[tuple[str, str, str]] = [(norm_scope, "ip", norm_ip)]
        if norm_id:
            keys.append((norm_scope, "id", norm_id))
            keys.append((norm_scope, "pair", f"{norm_ip}|{norm_id}"))
        return keys

    def _trim_bucket(self, bucket: _Bucket, now: float) -> None:
        cutoff = now - WINDOW_SECONDS
        while bucket.failures and bucket.failures[0] <= cutoff:
            bucket.failures.popleft()

    def _prune_if_needed(self, now: float) -> None:
        if (
            len(self._buckets) < 2048
            and now - self._last_prune < PRUNE_INTERVAL_SECONDS
        ):
            return
        self._last_prune = now
        stale_keys: list[tuple[str, str, str]] = []
        for key, bucket in self._buckets.items():
            self._trim_bucket(bucket, now)
            if not bucket.failures and bucket.locked_until <= now:
                stale_keys.append(key)
        for key in stale_keys:
            self._buckets.pop(key, None)

        # Yoğun saldırıda bellek taşmasını önlemek için en eski kovaları at.
        if len(self._buckets) > MAX_BUCKETS:
            overflow = len(self._buckets) - MAX_BUCKETS
            oldest = sorted(self._buckets.items(), key=lambda kv: kv[1].last_seen)[:overflow]
            for key, _ in oldest:
                self._buckets.pop(key, None)

    def check_allowed(self, scope: str, ip: str, identifier: str = "") -> int:
        """İstek izinliyse 0, kilitliyse kalan saniye (en az 1) döndürür."""
        if not self._is_enabled():
            return 0
        now = self._now()
        with self._lock:
            self._prune_if_needed(now)
            max_retry = 0.0
            for key in self._keys(scope, ip, identifier):
                bucket = self._buckets.get(key)
                if bucket is None:
                    continue
                self._trim_bucket(bucket, now)
                if bucket.locked_until > now:
                    max_retry = max(max_retry, bucket.locked_until - now)
                elif not bucket.failures:
                    self._buckets.pop(key, None)
            return math.ceil(max_retry) if max_retry > 0 else 0

    def record_failure(self, scope: str, ip: str, identifier: str = "") -> int:
        """Hatalı denemeyi kaydet; kilit tetiklendiyse süresini (sn), değilse 0 döndürür."""
        if not self._is_enabled():
            return 0
        now = self._now()
        with self._lock:
            self._prune_if_needed(now)
            applied_lock = 0
            for key in self._keys(scope, ip, identifier):
                bucket = self._buckets.get(key)
                if bucket is None:
                    bucket = _Bucket()
                    self._buckets[key] = bucket
                self._trim_bucket(bucket, now)
                bucket.failures.append(now)
                bucket.last_seen = now
                duration = _lockout_duration(len(bucket.failures))
                if duration > 0:
                    target_until = now + duration
                    if target_until > bucket.locked_until:
                        bucket.locked_until = target_until
                    applied_lock = max(applied_lock, duration)
            return min(applied_lock, MAX_LOCKOUT_SECONDS)

    def record_success(self, scope: str, ip: str, identifier: str = "") -> None:
        """Başarılı işlem sonrası ilgili kovaları sıfırla."""
        with self._lock:
            for key in self._keys(scope, ip, identifier):
                self._buckets.pop(key, None)

    def reset(self) -> None:
        """Tüm sayaç ve kilitleri temizle (testler için)."""
        with self._lock:
            self._buckets.clear()
            self._last_prune = 0.0


bruteforce_guard = BruteForceGuard()
