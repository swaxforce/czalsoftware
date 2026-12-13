'use client';

/**
 * React Bits "ProfileCard" — TS uyarlaması.
 * Kaynak: https://reactbits.dev/components/profile-card
 * 3B eğim + imleci takip eden parlama. Üye kartlarında kullanılır.
 */
import React, { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { normalizeDepartment, type DepartmentCode } from '../departments';
import './ProfileCard.css';

const DEFAULT_INNER_GRADIENT = 'linear-gradient(145deg,#60496e8c 0%,#71C4FF44 100%)';

const ANIMATION_CONFIG = {
  INITIAL_DURATION: 1200,
  INITIAL_X_OFFSET: 70,
  INITIAL_Y_OFFSET: 60,
  DEVICE_BETA_OFFSET: 20,
  ENTER_TRANSITION_MS: 180,
};

const clamp = (v: number, min = 0, max = 100) => Math.min(Math.max(v, min), max);
const round = (v: number, precision = 3) => parseFloat(v.toFixed(precision));
const adjust = (v: number, fMin: number, fMax: number, tMin: number, tMax: number) =>
  round(tMin + ((tMax - tMin) * (v - fMin)) / (fMax - fMin));

type TiltEngine = {
  setImmediate: (x: number, y: number) => void;
  setTarget: (x: number, y: number) => void;
  toCenter: () => void;
  beginInitial: (durationMs: number) => void;
  getCurrent: () => { x: number; y: number; tx: number; ty: number };
  cancel: () => void;
};

export type ProfileCardProps = {
  avatarUrl?: string;
  /** avatarUrl bozuk/erişilemez olduğunda gösterilecek yedek görsel. */
  fallbackAvatarUrl?: string;
  iconUrl?: string;
  grainUrl?: string;
  innerGradient?: string;
  behindGlowEnabled?: boolean;
  behindGlowColor?: string;
  behindGlowSize?: string;
  className?: string;
  enableTilt?: boolean;
  enableMobileTilt?: boolean;
  mobileTiltSensitivity?: number;
  miniAvatarUrl?: string;
  name?: string;
  title?: string;
  handle?: string;
  status?: string;
  contactText?: string;
  showUserInfo?: boolean;
  /** Ki`sinin b`l`m`u (`team_role`): kart `u`zerindeki filigran motifini belirler. */
  dept?: string | null;
  onContactClick?: () => void;
};


/** Tek bir parça ikonu (viewBox 24x24, çizgi kalınlığı 1.8). */
const PARTICLE_PATHS: Record<string, string[]> = {
  code: ['M8 7l-4 5 4 5', 'M16 7l4 5-4 5', 'M13.5 4.5l-3 15'],
  bracket: ['M9 4H7v16h2', 'M15 4h2v16h-2'],
  gear: ['M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z', 'M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3M5.4 5.4l2.1 2.1M16.5 16.5l2.1 2.1M18.6 5.4l-2.1 2.1M7.5 16.5l-2.1 2.1'],
  bolt: ['M13 2.5L5 13.5h6l-1 8 8-11h-6l1-8z'],
  star: ['M12 3l2.4 6.4L21 12l-6.6 2.6L12 21l-2.4-6.4L3 12l6.6-2.6L12 3z'],
  spark: ['M12 5v6', 'M9 8h6', 'M17 15.5l2.5 2.5', 'M17.5 18h2.5'],
  diamond: ['M12 3.5L18.5 12 12 20.5 5.5 12 12 3.5z'],
  dot: ['M12 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z'],
};

/**
 * Kart üstündeki çapraz/hareketli bölüm işareti.
 *
 * Kullanıcı isteği: "bölüme özel işaret bir tane ve sabit olmasın çok çapraz ve
 * hareketli olsun kaysın". Her bölüm 4 parça taşır; parçalar kartın dört
 * köşesine dağıtılmış, FARKLI yön ve hızda kendi ekseninde döner.
 *
 * `animation-delay` negatif verildiği için kart yüklenir yüklenmez parçalar
 * dağılmış fazda başlar — hepsi aynı anda başlayınca tek bir blok gibi
 * görünüyordu.
 *
 * pointer-events: none + aria-hidden: hem tıklamayı engellemez hem ekran
 * okuyucudan gizlidir.
 */
function CardMotif({ code, label }: { code: DepartmentCode; label: string }) {
  const parts = CARD_PARTICLES[code]
  return (
    <div className="pc-card-filigran" aria-hidden="true">
      <span className="sr-only">{label}</span>
      {parts.map((p, i) => (
        <svg
          key={`${code}-${i}`}
          className={`pc-part pc-part--${p.icon}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            width: p.size,
            height: p.size,
            left: `${p.x}%`,
            top: `${p.y}%`,
            // Her parça farklı yönde döner: saat yönü / saat tersi karışık
            // durunca "çapraz kayma" izlenimi doğuyor.
            //
            // Gecikme `-(i + 1) * 2.7`: i=0 için -2.7 olmalıydı ama
            // `-i * 2.7` yazılıydı ve -0 = 0 olduğundan İLK parça gecikmesiz
            // başlıyordu (kart yüklenir yüklenmez diğerleri dağınık başlarken
            // o 0'dan başlıyordu → görsel olarak hizalı duruyordu).
            animation: `pc-part-spin ${p.dur}s linear ${-(i + 1) * 2.7}s infinite`,
            animationDirection: p.spin >= 0 ? 'normal' : 'reverse',
          }}
        >
          {PARTICLE_PATHS[p.icon].map((d, j) => <path key={j} d={d} />)}
        </svg>
      ))}
    </div>
  )
}
const CARD_MOTIFS: Record<DepartmentCode, { label: string; paths: string[] }> = {
  yazilim: { label: 'yazilim bolumu', paths: ['M9 8l-5 4 5 4', 'M15 8l5 4-5 4', 'M13 5l-2 14'] },
  mekanik: {
    label: 'mekanik bolumu',
    paths: [
      'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
      'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1',
    ],
  },
  karisik: {
    label: 'karisik bolum',
    paths: [
      'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
      'M12 2v3M12 19v3M2 12h3M19 12h3',
      'M8.5 14.5L6 12l2.5-2.5',
      'M15.5 9.5L18 12l-2.5 2.5',
    ],
  },
  diger: { label: 'diger bolum', paths: ['M12 3l2.3 6.2L20.5 12l-6.2 2.3L12 21l-2.3-6.7L3.5 12l6.2-2.8z'] },
};

/**
 * BOLUME OZEL CAPRAZ ISARET — kartin uzerinde donen parcalar.
 *
 * Kullanici istedi: "kişi kartlarında bölüme özel işaret bir tane ve sabit
 * olmasın çok çapraz ve hareketli olsun kaysın".
 *
 * Onceki hâl `CARD_MOTIFS` ile TEK bir büyük sembol çiziyordu ve o bile
 * görünmüyordu: `.pc-card-filigran` için CSS kuralı HİÇ YAZILMAMIŞTI
 * (sınıf JSX'te vardı, stili yoktu → görünmez öge).
 *
 * Burada her bölüm için birkaç parça tanımlanıyor; `CardMotif` hepsini
 * mutlak konumlandırıp FARKLI hızlarda kendi ekseninde döndürüyor:
 *  - parçalar kart köşelerinden taşarak "çapraz" görünür
 *  - `animation-delay` negatif → kart yüklenir yüklenmez dağılmış başlar
 *    (hepsi aynı anda başlarsa sanki tek blok gibi görünür)
 *  - kartın `overflow: hidden` olması yüzünden kenarlarda kesilir
 */
const CARD_PARTICLES: Record<DepartmentCode, Array<{ icon: string; size: number; x: number; y: number; spin: number; dur: number }>> = {
  // Kod parçaları </> ve prizma
  yazilim: [
    { icon: 'code', size: 34, x: 14, y: 16, spin: 26, dur: 14 },
    { icon: 'code', size: 22, x: 76, y: 62, spin: -34, dur: 19 },
    { icon: 'bracket', size: 26, x: 84, y: 18, spin: 22, dur: 23 },
    { icon: 'dot', size: 14, x: 30, y: 78, spin: 40, dur: 11 },
  ],
  // Dişli, vida, somun — saat yönü/tersi KARIŞTIRILDI (çapraz kayma).
  mekanik: [
    { icon: 'gear', size: 36, x: 12, y: 18, spin: 32, dur: 17 },
    { icon: 'gear', size: 20, x: 80, y: 66, spin: -28, dur: 12 },
    { icon: 'bolt', size: 24, x: 82, y: 16, spin: 18, dur: 21 },
    { icon: 'dot', size: 12, x: 26, y: 80, spin: -44, dur: 10 },
  ],
  // İkisi birden: dişli + köşeli parantez (ters yön ağırlıklı).
  karisik: [
    { icon: 'gear', size: 28, x: 13, y: 20, spin: -24, dur: 16 },
    { icon: 'code', size: 26, x: 78, y: 60, spin: 30, dur: 13 },
    { icon: 'bracket', size: 18, x: 84, y: 20, spin: -20, dur: 22 },
    { icon: 'dot', size: 13, x: 28, y: 79, spin: 38, dur: 11 },
  ],
  // Yıldız, elmas, nokta — karışık yön.
  diger: [
    { icon: 'star', size: 30, x: 14, y: 18, spin: 26, dur: 15 },
    { icon: 'spark', size: 20, x: 78, y: 64, spin: -30, dur: 12 },
    { icon: 'diamond', size: 22, x: 83, y: 19, spin: 20, dur: 20 },
    { icon: 'dot', size: 13, x: 30, y: 79, spin: -42, dur: 10 },
  ],
};

const ProfileCardComponent = ({
  avatarUrl = '',
  fallbackAvatarUrl = '',
  iconUrl = '',
  grainUrl = '',
  innerGradient,
  behindGlowEnabled = true,
  behindGlowColor,
  behindGlowSize,
  className = '',
  enableTilt = true,
  enableMobileTilt = false,
  mobileTiltSensitivity = 5,
  miniAvatarUrl,
  name = 'Üye',
  title = 'Kulüp üyesi',
  handle = 'uye',
  status = 'Çevrimiçi',
  contactText = 'İletişim',
  showUserInfo = true,
  dept,
  onContactClick,
}: ProfileCardProps) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);

  const enterTimerRef = useRef<number | null>(null);
  const leaveRafRef = useRef<number | null>(null);

  const tiltEngine = useMemo<TiltEngine | null>(() => {
    if (!enableTilt) return null;

    let rafId: number | null = null;
    let running = false;
    let lastTs = 0;

    let currentX = 0;
    let currentY = 0;
    let targetX = 0;
    let targetY = 0;

    const DEFAULT_TAU = 0.14;
    const INITIAL_TAU = 0.6;
    let initialUntil = 0;

    const setVarsFromXY = (x: number, y: number) => {
      const shell = shellRef.current;
      const wrap = wrapRef.current;
      if (!shell || !wrap) return;

      const width = shell.clientWidth || 1;
      const height = shell.clientHeight || 1;

      const percentX = clamp((100 / width) * x);
      const percentY = clamp((100 / height) * y);

      const centerX = percentX - 50;
      const centerY = percentY - 50;

      const properties: Record<string, string> = {
        '--pointer-x': `${percentX}%`,
        '--pointer-y': `${percentY}%`,
        '--background-x': `${adjust(percentX, 0, 100, 35, 65)}%`,
        '--background-y': `${adjust(percentY, 0, 100, 35, 65)}%`,
        '--pointer-from-center': `${clamp(Math.hypot(percentY - 50, percentX - 50) / 50, 0, 1)}`,
        '--pointer-from-top': `${percentY / 100}`,
        '--pointer-from-left': `${percentX / 100}`,
        '--rotate-x': `${round(-(centerX / 5))}deg`,
        '--rotate-y': `${round(centerY / 4)}deg`,
      };

      for (const [k, v] of Object.entries(properties)) wrap.style.setProperty(k, v);
    };

    const step = (ts: number) => {
      if (!running) return;
      if (lastTs === 0) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;

      const tau = ts < initialUntil ? INITIAL_TAU : DEFAULT_TAU;
      const k = 1 - Math.exp(-dt / tau);

      currentX += (targetX - currentX) * k;
      currentY += (targetY - currentY) * k;

      setVarsFromXY(currentX, currentY);

      const stillFar = Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05;

      if (stillFar || document.hasFocus()) {
        rafId = requestAnimationFrame(step);
      } else {
        running = false;
        lastTs = 0;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
    };

    const start = () => {
      if (running) return;
      running = true;
      lastTs = 0;
      rafId = requestAnimationFrame(step);
    };

    return {
      setImmediate(x, y) {
        currentX = x;
        currentY = y;
        setVarsFromXY(x, y);
      },
      setTarget(x, y) {
        targetX = x;
        targetY = y;
        start();
      },
      toCenter() {
        const shell = shellRef.current;
        if (!shell) return;
        this.setTarget(shell.clientWidth / 2, shell.clientHeight / 2);
      },
      beginInitial(durationMs: number) {
        initialUntil = performance.now() + durationMs;
        start();
      },
      getCurrent() {
        return { x: currentX, y: currentY, tx: targetX, ty: targetY };
      },
      cancel() {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
        running = false;
        lastTs = 0;
      },
    };
  }, [enableTilt]);

  const getOffsets = (evt: PointerEvent, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  };

  const handlePointerMove = useCallback(
    (event: PointerEvent) => {
      const shell = shellRef.current;
      if (!shell || !tiltEngine) return;
      const { x, y } = getOffsets(event, shell);
      tiltEngine.setTarget(x, y);
    },
    [tiltEngine],
  );

  const handlePointerEnter = useCallback(
    (event: PointerEvent) => {
      const shell = shellRef.current;
      if (!shell || !tiltEngine) return;

      shell.classList.add('active');
      shell.classList.add('entering');
      if (enterTimerRef.current !== null) window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = window.setTimeout(() => {
        shell.classList.remove('entering');
      }, ANIMATION_CONFIG.ENTER_TRANSITION_MS);

      const { x, y } = getOffsets(event, shell);
      tiltEngine.setTarget(x, y);
    },
    [tiltEngine],
  );

  const handlePointerLeave = useCallback(() => {
    const shell = shellRef.current;
    if (!shell || !tiltEngine) return;

    tiltEngine.toCenter();

    const checkSettle = () => {
      if (!shell || !tiltEngine) return;
      const { x, y, tx, ty } = tiltEngine.getCurrent();
      const settled = Math.hypot(tx - x, ty - y) < 0.6;
      if (settled) {
        shell.classList.remove('active');
        leaveRafRef.current = null;
      } else {
        leaveRafRef.current = requestAnimationFrame(checkSettle);
      }
    };
    if (leaveRafRef.current !== null) cancelAnimationFrame(leaveRafRef.current);
    leaveRafRef.current = requestAnimationFrame(checkSettle);
  }, [tiltEngine]);

  const handleDeviceOrientation = useCallback(
    (event: DeviceOrientationEvent) => {
      const shell = shellRef.current;
      if (!shell || !tiltEngine) return;

      const { beta, gamma } = event;
      if (beta == null || gamma == null) return;

      const centerX = shell.clientWidth / 2;
      const centerY = shell.clientHeight / 2;
      const x = clamp(centerX + gamma * mobileTiltSensitivity, 0, shell.clientWidth);
      const y = clamp(
        centerY + (beta - ANIMATION_CONFIG.DEVICE_BETA_OFFSET) * mobileTiltSensitivity,
        0,
        shell.clientHeight,
      );
      tiltEngine.setTarget(x, y);
    },
    [tiltEngine, mobileTiltSensitivity],
  );

  useEffect(() => {
    if (!enableTilt || !tiltEngine) return;

    const shell = shellRef.current;
    if (!shell) return;

    shell.addEventListener('pointerenter', handlePointerEnter as EventListener);
    shell.addEventListener('pointermove', handlePointerMove as EventListener);
    shell.addEventListener('pointerleave', handlePointerLeave as EventListener);
    // DOKUNMATIK KILITLENME DUZELTMESI ("bir kere tiklayinca burasi bozuluyor").
    // Telefonda pointerleave bir kez tetiklendikten sonra GELMIYOR: parmak
    // ekrandan kalkinca hedef degisimi olmadigi icin kart ctive sinifinda
    // kaliyor, egim yerinde donuyor ve parlaklik filtresi karti karartiyordu;
    // yani kart kalici bozuk gorunuyordu. pointerup / pointercancel karti
    // merkeze geri cagirir: dokununca duzelir, birakinca duzelir.
    const handleRelease = () => handlePointerLeave();
    shell.addEventListener('pointerup', handleRelease);
    shell.addEventListener('pointercancel', handleRelease);
    shell.addEventListener('lostpointercapture', handleRelease);

    const handleClick = () => {
      if (!enableMobileTilt || location.protocol !== 'https:') return;
      const anyMotion = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
      if (anyMotion && typeof anyMotion.requestPermission === 'function') {
        anyMotion
          .requestPermission()
          .then((state) => {
            if (state === 'granted') {
              window.addEventListener('deviceorientation', handleDeviceOrientation as EventListener);
            }
          })
          .catch(console.error);
      } else {
        window.addEventListener('deviceorientation', handleDeviceOrientation as EventListener);
      }
    };
    shell.addEventListener('click', handleClick);

    const initialX = (shell.clientWidth || 0) - ANIMATION_CONFIG.INITIAL_X_OFFSET;
    const initialY = ANIMATION_CONFIG.INITIAL_Y_OFFSET;
    tiltEngine.setImmediate(initialX, initialY);
    tiltEngine.toCenter();
    tiltEngine.beginInitial(ANIMATION_CONFIG.INITIAL_DURATION);

    return () => {
      shell.removeEventListener('pointerenter', handlePointerEnter as EventListener);
      shell.removeEventListener('pointermove', handlePointerMove as EventListener);
      shell.removeEventListener('pointerleave', handlePointerLeave as EventListener);
      shell.removeEventListener('pointerup', handleRelease);
      shell.removeEventListener('pointercancel', handleRelease);
      shell.removeEventListener('lostpointercapture', handleRelease);
      shell.removeEventListener('click', handleClick);
      window.removeEventListener('deviceorientation', handleDeviceOrientation as EventListener);
      if (enterTimerRef.current !== null) window.clearTimeout(enterTimerRef.current);
      if (leaveRafRef.current !== null) cancelAnimationFrame(leaveRafRef.current);
      tiltEngine.cancel();
      shell.classList.remove('entering');
    };
  }, [
    enableTilt,
    enableMobileTilt,
    tiltEngine,
    handlePointerMove,
    handlePointerEnter,
    handlePointerLeave,
    handleDeviceOrientation,
  ]);

  // Ki" + [char]0x015F + "sinin b" + [char]0x00F6 + "l" + [char]0x00FC + "m" + [char]0x00FC + "ne g" + [char]0x00F6 + "re animasyonlu isareti. Bolum taninmiyorsa null: kart ustunde motif cizilmez (yanlis bolum gostermemek icin).
  const cardMotif = useMemo(() => {
    const code = normalizeDepartment(dept);
    return code ? { code, label: CARD_MOTIFS[code].label } : null;
  }, [dept]);
  const cardStyle = useMemo(
    () =>
      ({
        '--icon': iconUrl ? `url(${iconUrl})` : 'none',
        '--grain': grainUrl ? `url(${grainUrl})` : 'none',
        '--inner-gradient': innerGradient ?? DEFAULT_INNER_GRADIENT,
        '--behind-glow-color': behindGlowColor ?? 'rgba(91, 91, 246, 0.5)',
        '--behind-glow-size': behindGlowSize ?? '50%',
      }) as React.CSSProperties,
    [iconUrl, grainUrl, innerGradient, behindGlowColor, behindGlowSize],
  );

  const handleContactClick = useCallback(() => {
    onContactClick?.();
  }, [onContactClick]);

  const initialSrc = (avatarUrl || '').trim() || fallbackAvatarUrl || '';
  const [imgSrc, setImgSrc] = useState(initialSrc);
  // Fotoğraf yüklenemezse (bozuk link / çevrimdışı) kart boş kalmasın:
  // çağıranın verdiği yedeğe, o da yoksa isimden üretilen avatara düşer.
  // URL boşsa effect yedek SVG'yi yazar (boş <img> kirik ikon birakiyordu).
  useEffect(() => setImgSrc((avatarUrl || '').trim() || fallbackAvatarUrl || ''), [avatarUrl, fallbackAvatarUrl]);

  const handleAvatarError = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget;
    const next = el.dataset.fallbackTo;
    if (next && el.src !== next) {
      el.dataset.fallbackTo = '';
      setImgSrc(next);
      return;
    }
    el.style.display = 'none';
  }, []);

  return (
    <div ref={wrapRef} className={`pc-card-wrapper ${className}`.trim()} style={cardStyle}>
      {behindGlowEnabled && <div className="pc-behind" />}
      <div ref={shellRef} className="pc-card-shell">
        <section className="pc-card">
          <div className="pc-inside">
            {/* Bölüme göre değişen ÇAPRAZ/HAREKETLİ işaret parçaları. Sayfa filigranı
                içeriğin altında kaldığı için kart kendi işaretini taşır. */}
            {cardMotif && <CardMotif code={cardMotif.code} label={cardMotif.label} />}
            <div className="pc-shine" />
            <div className="pc-glare" />
            <div className="pc-content pc-avatar-content">
              {imgSrc ? (
              <img
                className="avatar"
                src={imgSrc}
                data-fallback-to={fallbackAvatarUrl || ''}
                alt={`${name || 'Üye'} avatar`}
                loading="lazy"
                onError={handleAvatarError}
              />
              ) : null}
              {showUserInfo && (
                <div className="pc-user-info">
                  <div className="pc-user-details">
                    <div className="pc-mini-avatar">
                      {(miniAvatarUrl || imgSrc) ? (
                        <img
                          src={miniAvatarUrl || imgSrc}
                          alt={`${name || 'Üye'} mini avatar`}
                          loading="lazy"
                          onError={handleAvatarError}
                        />
                      ) : null}
                    </div>
                    <div className="pc-user-text">
                      <div className="pc-handle">@{handle}</div>
                      <div className="pc-status">{status}</div>
                    </div>
                  </div>
                  <button
                    className="pc-contact-btn"
                    onClick={handleContactClick}
                    style={{ pointerEvents: 'auto' }}
                    type="button"
                    aria-label={`${name || 'Üye'} ile iletişime geç`}
                  >
                    {contactText}
                  </button>
                </div>
              )}
            </div>
            <div className="pc-content">
              <div className="pc-details">
                <h3>{name}</h3>
                <p>{title}</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

const ProfileCard = React.memo(ProfileCardComponent);
export default ProfileCard;
