import { type FC, Suspense, useRef, useLayoutEffect, useEffect, useMemo, useState, useCallback } from 'react';
import { Canvas, useFrame, useThree, invalidate } from '@react-three/fiber';
import { OrbitControls, useProgress, Html, ContactShadows } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import * as THREE from 'three';
import { Icon } from './ui/Icon';

const isMeshObject = (object: THREE.Object3D): object is THREE.Mesh => {
  return 'isMesh' in object && object.isMesh === true;
};

const isLightObject = (object: THREE.Object3D): object is THREE.Light => {
  return 'isLight' in object && object.isLight === true;
};

export interface ViewerProps {
  url: string;
  width?: number | string;
  height?: number | string;
  modelXOffset?: number;
  modelYOffset?: number;
  defaultRotationX?: number;
  defaultRotationY?: number;
  defaultZoom?: number;
  minZoomDistance?: number;
  maxZoomDistance?: number;
  enableMouseParallax?: boolean;
  enableManualRotation?: boolean;
  enableHoverRotation?: boolean;
  enableManualZoom?: boolean;
  ambientIntensity?: number;
  keyLightIntensity?: number;
  fillLightIntensity?: number;
  rimLightIntensity?: number;
  environmentPreset?: 'city' | 'sunset' | 'night' | 'dawn' | 'studio' | 'apartment' | 'forest' | 'park' | 'none';
  autoFrame?: boolean;
  placeholderSrc?: string;
  showScreenshotButton?: boolean;
  fadeIn?: boolean;
  autoRotate?: boolean;
  autoRotateSpeed?: number;
  onModelLoaded?: () => void;
}

const isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
const deg2rad = (d: number) => (d * Math.PI) / 180;
const DECIDE = 8; // px before we decide horizontal vs vertical
const ROTATE_SPEED = 0.005;
const INERTIA = 0.925;
const PARALLAX_MAG = 0.05;
const PARALLAX_EASE = 0.12;
const HOVER_MAG = deg2rad(6);
const HOVER_EASE = 0.15;

const Loader: FC<{ placeholderSrc?: string }> = ({ placeholderSrc }) => {
  const { progress, active } = useProgress();
  if (!active && placeholderSrc) return null;
  return (
    <Html center>
      {placeholderSrc ? (
        <img src={placeholderSrc} width={128} height={128} style={{ filter: 'blur(8px)', borderRadius: 8 }} />
      ) : (
        `${Math.round(progress)} %`
      )}
    </Html>
  );
};

/**
 * Model yüklenirken gösterilen tarayıcı-dışı katman.
 *
 * Neden Canvas içinde değil: model ~5.8 MB ve ağdan geliyor; kullanıcı
 * "yükleniyor / indirilemedi" bilgisini DOM üzerinde görmeli (ekran
 * okuyucu da duyabilmeli). `role="status"` + `aria-live` bu yüzden var.
 */
const StatusOverlay: FC<{ durum: 'yukleniyor' | 'hata' | null; mesaj: string }> = ({ durum, mesaj }) => {
  if (!durum) return null;
  /* Bilincli olarak INLINE stil: bu katman ModelViewer'a ait ve
     App.css'e bagimli olmamalidir. ModelViewer her zaman lazy chunk
     olarak yuklendigi icin global CSS henuz gelmemis olabilir ya da
     bu bilesen baska bir yerde (orn. mobil vitrin) kullanilabilir;
     boyle bir durumda mesaj katlanip okunmaz hale gelirdi. */
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 12,
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        textAlign: 'center',
        pointerEvents: 'none',
        fontSize: 14,
        fontWeight: durum === 'hata' ? 600 : 500,
        color: durum === 'hata' ? '#ffd9d2' : '#e8ecf5',
        background:
          durum === 'hata' ? 'rgba(70,20,16,.62)' : 'rgba(10,13,20,.55)',
      }}
    >
      {mesaj}
    </div>
  );
};

const DesktopControls: FC<{
  pivot: THREE.Vector3;
  min: number;
  max: number;
  zoomEnabled: boolean;
}> = ({ pivot, min, max, zoomEnabled }) => {
  const ref = useRef<any>(null);
  useFrame(() => ref.current?.target.copy(pivot));
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      enablePan={false}
      enableRotate={false}
      enableZoom={zoomEnabled}
      minDistance={min}
      maxDistance={max}
    />
  );
};

/**
 * TELEFON KONTROLLERİ.
 *
 * Neden ayrı: masaüstünde dönüş kendi (fare + hover) yapılır, dokunmatikte
 * `DesktopControls` hiç render EDİLMEZ (`{!isTouch && ...}`). Sonuç:
 * telefonda model ne döndürülebiliyor ne yakınlaştırılabiliyordu —
 * yani vitrin "kullanılması çok zor" diye bir ekrandı.
 *
 * Dokunmatik çözüm:
 *   - TEK parmak → sürükle (yörünge ekseninde döndürür)
 *   - İKİ parmak → pinch ile yakınlaştır + iki parmakla kaydırma
 *   - `touchAction: 'none'` ZORUNLU: aksi halde tarayıcı sayfayı kaydırır,
 *     model dönmez. Dikey sayfa kaydırma bu yüzden modelin ÜSTÜNDE/ALTINDA
 *     yapılabilir (aşağıdaki bileşende `touchAction: 'pan-y'` sadece
 *     tutamaçlarda uygulanır).
 *   - `enableDamping` ile hareket yumuşak, `makeDefault` ile ModelInner
 *     kendi kamerasıyla çakışmaz.
 */
const TouchControls: FC<{
  pivot: THREE.Vector3;
  min: number;
  max: number;
}> = ({ pivot, min, max }) => {
  const ref = useRef<any>(null);
  useFrame(() => ref.current?.target.copy(pivot));
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      enablePan={false}
      enableRotate
      enableZoom
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.9}
      zoomSpeed={0.8}
      minDistance={min}
      maxDistance={max}
      // Sayfa kaydırması modelin üstünde çalışmasın.
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
    />
  );
};

/**
 * Telefonda yakınlaştırma için düğmeler: OrbitControls'in iki parmak
 * hareketi tek elle zor yapılır. Bu üç düğme (yakınlaştır / uzaklaştır /
 * sığdır) tek elle erişilebilir ve `touch-action: manipulation` taşır,
 * yani dokunulduğunda sayfa da kaymaz.
 *
 * Canvas DIŞINDA çizilir: düğmeler DOM'da olmalı ki ekran okuyucu onları
 * duyurabilsin ve 44px dokunma alanı garantisini CSS versin.
 */
const TouchZoomBar: FC<{
  min: number;
  max: number;
  uzaklik: number | null;
  onZoom: (delta: number) => void;
  onReset: () => void;
}> = ({ min, max, uzaklik, onZoom, onReset }) => (
  <div className="mv-zoombar" role="group" aria-label="Yakınlaştırma">
    <button
      type="button"
      aria-label="Yakınlaştır"
      onClick={() => onZoom(1)}
      disabled={uzaklik != null && uzaklik <= min}
    >
      <Icon name="add" />
    </button>
    <button
      type="button"
      aria-label="Uzaklaştır"
      onClick={() => onZoom(-1)}
      disabled={uzaklik != null && uzaklik >= max}
    >
      <Icon name="minus" />
    </button>
    <button type="button" aria-label="Modeli sığdır" onClick={onReset}>
      ⤢
    </button>
  </div>
);

interface ModelInnerProps {
  url: string;
  xOff: number;
  yOff: number;
  pivot: THREE.Vector3;
  initYaw: number;
  initPitch: number;
  minZoom: number;
  maxZoom: number;
  enableMouseParallax: boolean;
  enableManualRotation: boolean;
  enableHoverRotation: boolean;
  enableManualZoom: boolean;
  autoFrame: boolean;
  fadeIn: boolean;
  autoRotate: boolean;
  autoRotateSpeed: number;
  onLoaded?: () => void;
  /** Yukleniyor / hata durumu ust katmana bildirilir. */
  onState?: (durum: 'yukleniyor' | 'hata' | null) => void;
  /** autoFrame sonrasi model yaricapina gore zoom sinirlari (ust bilesene bildirilir). */
  onZoomSinir?: (sinir: { min: number; max: number; uzaklik: number }) => void;
}

const ModelInner: FC<ModelInnerProps> = ({
  url,
  xOff,
  yOff,
  pivot,
  initYaw,
  initPitch,
  minZoom,
  maxZoom,
  enableMouseParallax,
  enableManualRotation,
  enableHoverRotation,
  enableManualZoom,
  autoFrame,
  fadeIn,
  autoRotate,
  autoRotateSpeed,
  onLoaded,
  onState,
  onZoomSinir
}) => {
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);
  const { camera, gl } = useThree();

  const vel = useRef({ x: 0, y: 0 });
  const tPar = useRef({ x: 0, y: 0 });
  const cPar = useRef({ x: 0, y: 0 });
  const tHov = useRef({ x: 0, y: 0 });
  const cHov = useRef({ x: 0, y: 0 });

  // MODEL YÜKLEME — koşullu hook çağrısı YAPILMAZ.
  // React kuralları gereği `useGLTF()/useFBX()/useLoader()` bir `useMemo`
  // içinde `if` ile seçilemez (rules-of-hooks ihlali + render sırasında
  // farklı hook sayısı). Doğru yol: uygun loader sınıfı seçilip
  // `loadAsync` ile `useState` üzerinden model alınır.
  //
  // UZANTI ÇIKARMA DİKKATİ: vitrin modelleri uzantısız sunulur
  // (`/api/v1/showroom/models/avocado` — dosya adı sunucuda biliniyor).
  // `url.split('.').pop()` böyle bir adreste SON SEGMENTİN KENDİSİNİ
  // ("avocado") döndürür; uzantı olmadığı için `ext` boş kalır ve model
  // "Unsupported format" ile HATA verir. Bu yüzden yalnız UZANTISI
  // GERÇEKTEN OLAN adreslerde biçim seçilir, aksi halde GLB varsayılır
  // (sunucu yalnız .glb servis ediyor).
  const ext = useMemo(() => {
    const ham = url.split(/[?#]/)[0].toLowerCase();
    const son = ham.slice(ham.lastIndexOf('/') + 1);
    // Nokta YOKSA veya nokta segmentin başında ise (gizli dosya gibi)
    // uzantı yoktur → boş döner.
    const nokta = son.lastIndexOf('.');
    return nokta > 0 ? son.slice(nokta + 1) : '';
  }, [url]);
  const [content, setContent] = useState<THREE.Object3D | null>(null);
  useEffect(() => {
    let alive = true;
    setContent(null);
    // Model buyuk (MB'larca) ve agdan geliyor: "yukleniyor" bilgisini
    // ust katmana bildir, kullanici bos ekrana bakmasin.
    onState?.('yukleniyor');
    let pending: Promise<THREE.Object3D | null>;
    if (ext === 'glb' || ext === 'gltf' || ext === '' || ext === '') {
      // `ext === ''`: uzantısız adres → backend yalnız GLB servis ediyor.
      pending = new GLTFLoader().loadAsync(url).then((gltf) => gltf.scene);
    } else if (ext === 'fbx') {
      pending = new FBXLoader().loadAsync(url);
    } else if (ext === 'obj') {
      pending = new OBJLoader().loadAsync(url);
    } else {
      console.error('Unsupported format:', ext);
      pending = Promise.resolve(null);
    }
    pending
      .then((obj) => {
        if (!alive) return;
        setContent(obj ?? null);
        // Model gercekten nesne dondurmediyse (desteklenmeyen format
        // vb.) sessizce bos sahne birakmak yerine hatayi goster.
        if (!obj) onState?.('hata');
        else onState?.(null);
      })
      .catch((err: unknown) => {
        console.error('Model yuklenemedi:', url, err);
        if (!alive) return;
        setContent(null);
        onState?.('hata');
      });
    return () => { alive = false; };
  }, [url, ext]);

  const pivotW = useRef(new THREE.Vector3());
  // Ref'ler `useLayoutEffect` icinde henuz NULL olabiliyor; yalnizca
  // `content` bagimliligina bakmak bu durumda kamerayi bir daha hic
  // konumlandirmiyordu ve sahne bozuk kaliyordu:
  //   Uncaught TypeError: Cannot read properties of null (reading 'position')
  // KOK NEDEN: `useLayoutEffect` yalnizca `content` DEGISTIGINDE calisir.
  // Buyuk modellerde (12 MB) model ref'i bir sonraki frame'de baglanir;
  // effect cok erken calisip null'a takiliyor, sonra tekrarlanmIYORDU.
  // Cozum: null'a baglanan `inner`/`outer` ref'lerini effect'i TETIKLEYICI
  // yap. `useRef` nesnesi degismez ama `.current` degisimi yeniden render
  // uretmez; bu yuzden hazir bir "versiyon" sayaci tutuyoruz.
  const [hazir, setHazir] = useState(0);
  useLayoutEffect(() => {
    // Iki ref de baglandiginda sayaci artir -> asagidaki effect yeniden calisir.
    if (inner.current && outer.current && hazir === 0) setHazir(1);
  });

  useLayoutEffect(() => {
    if (!content) return;
    // Ref'ler henuz baglanmamissa (ilk render, ya da model
    // değişip yeniden bağlanırken) erken çık. Bu artık kalıcı bir sorun
    // değil: `hazir` sayacı sayesinde ref'ler bağlanınca effect TEKRAR
    // çalışır ve model doğru konumlanır.
    if (!inner.current || !outer.current) return;
    const g = inner.current;
    g.updateWorldMatrix(true, true);

    const sphere = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
    const s = 1 / (sphere.radius * 2);
    g.position.set(-sphere.center.x, -sphere.center.y, -sphere.center.z);
    g.scale.setScalar(s);

    g.traverse((o: THREE.Object3D) => {
      if (isMeshObject(o)) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (fadeIn) {
          const materials = Array.isArray(o.material) ? o.material : [o.material];
          materials.forEach(material => {
            material.transparent = true;
            material.opacity = 0;
          });
        }
      }
    });

    g.getWorldPosition(pivotW.current);
    pivot.copy(pivotW.current);
    outer.current.rotation.set(initPitch, initYaw, 0);

    if (autoFrame && (camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const persp = camera as THREE.PerspectiveCamera;
      const fitR = sphere.radius * s;
      const d = (fitR * 1.2) / Math.sin((persp.fov * Math.PI) / 180 / 2);
      persp.position.set(pivotW.current.x, pivotW.current.y, pivotW.current.z + d);
      persp.near = d / 10;
      persp.far = d * 10;
      persp.updateProjectionMatrix();

      // Zoom sinirlarini modelin OLCEKLENMIS yaricapina gore ayarla.
      // `fitR` modelin ekrandaki gercek yaricapidir; kamera `d` birimde
      // durur. Sabit 0.5-10 araligi buyuk modellerde kamerayi geri itiyor,
      // kucuk modellerde ise modelin icine sokup birbirine giriyordu.
      // Aralik: modele 0.15 karindan (cok yakin) 6 katina kadar (tumune bak).
      const r = Math.max(fitR, 1e-3);
      // UST bilesene bildir: zoom cubugu ve OrbitControls burada.
      onZoomSinir?.({
        min: Math.max(r * 0.15, 0.01),
        max: r * 6,
        uzaklik: d,
      });
    }

    /* optional fade-in */
    if (fadeIn) {
      let t = 0;
      const id = setInterval(() => {
        t += 0.05;
        const v = Math.min(t, 1);
        g.traverse((o: THREE.Object3D) => {
          if (isMeshObject(o)) {
            const materials = Array.isArray(o.material) ? o.material : [o.material];
            materials.forEach(material => {
              material.opacity = v;
            });
          }
        });
        invalidate();
        if (v === 1) {
          clearInterval(id);
          onLoaded?.();
        }
      }, 16);
      return () => clearInterval(id);
    } else onLoaded?.();

    /* KRITIK: frameloop=demand kullanildigi icin sahne YALNIZCA
       invalidate() cagrisiyla yeniden cizilir. Model az once eklendi ve
       konumlandirildi; bu satir olmadan ilk kare modeli gormeden bos
       ekran kalir (model degistirince de ayni sorun tekrarlar). */
    invalidate();
  }, [content, hazir]);   // `hazir`: ref'ler baglaninca yeniden konumlandir

  useEffect(() => {
    if (!enableManualRotation || isTouch) return;
    const el = gl.domElement;
    let drag = false;
    let lx = 0,
      ly = 0;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      drag = true;
      lx = e.clientX;
      ly = e.clientY;
      window.addEventListener('pointerup', up);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      outer.current.rotation.y += dx * ROTATE_SPEED;
      outer.current.rotation.x += dy * ROTATE_SPEED;
      vel.current = { x: dx * ROTATE_SPEED, y: dy * ROTATE_SPEED };
      invalidate();
    };
    const up = () => (drag = false);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [gl, enableManualRotation]);

  useEffect(() => {
    if (!isTouch) return;
    const el = gl.domElement;
    const pts = new Map<number, { x: number; y: number }>();
    type Mode = 'idle' | 'decide' | 'rotate' | 'pinch';
    let mode: Mode = 'idle';
    let sx = 0,
      sy = 0,
      lx = 0,
      ly = 0,
      startDist = 0,
      startZ = 0;

    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        mode = 'decide';
        sx = lx = e.clientX;
        sy = ly = e.clientY;
      } else if (pts.size === 2 && enableManualZoom) {
        mode = 'pinch';
        const [p1, p2] = [...pts.values()];
        startDist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        startZ = camera.position.z;
        e.preventDefault();
      }
      invalidate();
    };

    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;

      if (mode === 'decide') {
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (Math.abs(dx) > DECIDE || Math.abs(dy) > DECIDE) {
          if (enableManualRotation && Math.abs(dx) > Math.abs(dy)) {
            mode = 'rotate';
            el.setPointerCapture(e.pointerId);
          } else {
            mode = 'idle';
            pts.clear();
          }
        }
      }

      if (mode === 'rotate') {
        e.preventDefault();
        const dx = e.clientX - lx;
        const dy = e.clientY - ly;
        lx = e.clientX;
        ly = e.clientY;
        outer.current.rotation.y += dx * ROTATE_SPEED;
        outer.current.rotation.x += dy * ROTATE_SPEED;
        vel.current = { x: dx * ROTATE_SPEED, y: dy * ROTATE_SPEED };
        invalidate();
      } else if (mode === 'pinch' && pts.size === 2) {
        e.preventDefault();
        const [p1, p2] = [...pts.values()];
        const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        const ratio = startDist / d;
        camera.position.z = THREE.MathUtils.clamp(startZ * ratio, minZoom, maxZoom);
        invalidate();
      }
    };

    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (mode === 'rotate' && pts.size === 0) mode = 'idle';
      if (mode === 'pinch' && pts.size < 2) mode = 'idle';
    };

    el.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [gl, enableManualRotation, enableManualZoom, minZoom, maxZoom]);

  useEffect(() => {
    if (isTouch) return;
    const mm = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      if (enableMouseParallax) tPar.current = { x: -nx * PARALLAX_MAG, y: -ny * PARALLAX_MAG };
      if (enableHoverRotation) tHov.current = { x: ny * HOVER_MAG, y: nx * HOVER_MAG };
      invalidate();
    };
    window.addEventListener('pointermove', mm);
    return () => window.removeEventListener('pointermove', mm);
  }, [enableMouseParallax, enableHoverRotation]);

  useFrame((_, dt) => {
    if (!outer.current) return;
    let need = false;
    cPar.current.x += (tPar.current.x - cPar.current.x) * PARALLAX_EASE;
    cPar.current.y += (tPar.current.y - cPar.current.y) * PARALLAX_EASE;
    const phx = cHov.current.x,
      phy = cHov.current.y;
    cHov.current.x += (tHov.current.x - cHov.current.x) * HOVER_EASE;
    cHov.current.y += (tHov.current.y - cHov.current.y) * HOVER_EASE;

    const ndc = pivotW.current.clone().project(camera);
    ndc.x += xOff + cPar.current.x;
    ndc.y += yOff + cPar.current.y;
    outer.current.position.copy(ndc.unproject(camera));

    outer.current.rotation.x += cHov.current.x - phx;
    outer.current.rotation.y += cHov.current.y - phy;

    if (autoRotate) {
      outer.current.rotation.y += autoRotateSpeed * dt;
      need = true;
    }

    outer.current.rotation.y += vel.current.x;
    outer.current.rotation.x += vel.current.y;
    vel.current.x *= INERTIA;
    vel.current.y *= INERTIA;
    if (Math.abs(vel.current.x) > 1e-4 || Math.abs(vel.current.y) > 1e-4) need = true;

    if (
      Math.abs(cPar.current.x - tPar.current.x) > 1e-4 ||
      Math.abs(cPar.current.y - tPar.current.y) > 1e-4 ||
      Math.abs(cHov.current.x - tHov.current.x) > 1e-4 ||
      Math.abs(cHov.current.y - tHov.current.y) > 1e-4
    )
      need = true;

    if (need) invalidate();
  });

  if (!content) return null;
  return (
    <group ref={outer}>
      <group ref={inner}>
        <primitive object={content} />
      </group>
    </group>
  );
};

const ModelViewer: FC<ViewerProps> = ({
  url,
  width = 400,
  height = 400,
  modelXOffset = 0,
  modelYOffset = 0,
  defaultRotationX = -50,
  defaultRotationY = 20,
  defaultZoom = 0.5,
  minZoomDistance = 0.5,
  maxZoomDistance = 10,
  enableMouseParallax = true,
  enableManualRotation = true,
  enableHoverRotation = true,
  enableManualZoom = true,
  ambientIntensity = 0.3,
  keyLightIntensity = 1,
  fillLightIntensity = 0.5,
  rimLightIntensity = 0.8,
  environmentPreset = 'forest',
  autoFrame = false,
  placeholderSrc,
  showScreenshotButton = true,
  fadeIn = false,
  autoRotate = false,
  autoRotateSpeed = 0.35,
  onModelLoaded
}) => {
  const pivot = useRef(new THREE.Vector3()).current;
  const contactRef = useRef<THREE.Mesh>(null);
  const rendererRef = useRef<THREE.WebGLRenderer>(null);
  const sceneRef = useRef<THREE.Scene>(null);
  const cameraRef = useRef<THREE.Camera>(null);
  // Yukleniyor / hata durumu: model agdan geldigi icin kullanici bos
  // ekrana bakmasin diye Canvas disinda bir katman gosterilir.
  const [durum, setDurum] = useState<'yukleniyor' | 'hata' | null>('yukleniyor');
  // Telefondaki yakınlaştırma düğmeleri kameraya bağlıdır: düğmelerin
  // "sınıra dayandım" durumu buradan okunur. `null` = sahne hazır değil.
  const [uzaklik, setUzaklik] = useState<number | null>(null);
  // ⚠️ YAKINLAŞTIRMA SINIRLARI SABİT DEĞİLDİR (kullanıcı geri bildirimi:
  //    "vitrinde yakınlaştıramıyorum").
  //    `min/maxZoomDistance` props olarak 0.5–10 geliyordu. Model kadraja
  //    oturtulunca `autoFrame` kamerayi modelin yaricapina gore ~30-60 birim
  //    geriye cekiyor; OrbitControls'in `maxDistance=10` degeri kamerayi
  //    10 birime GERI ITIYOR ve kullanici modele bir turunde hic
  //    yaklasamiyor. Buyuk modellerde (12 MB ejderha) etki daha da belirgin.
  //    Cozum: model yuklenince gercek yaricap hesaplanir ve sinirlar
  //    [0.15*r, 6*r] araligina OTOMATIK ayarlanir. Kullanicinin gecersek
  //    deger verirse o deger korunur.
  const [zoomSinir, setZoomSinir] = useState<{ min: number; max: number } | null>(null);
  // ModelInner icindeki autoFrame, gercek yaricapi buraya bildirir.
  const zoomSinirBildir = useCallback(
    (s: { min: number; max: number; uzaklik: number }) => {
      setZoomSinir({ min: s.min, max: s.max });
      setUzaklik(s.uzaklik);
    },
    [],
  );
  const etkinMin = zoomSinir?.min ?? minZoomDistance;
  const etkinMax = zoomSinir?.max ?? maxZoomDistance;
  const durumMesaji = durum === 'hata'
    ? 'Model yüklenemedi. Sunucuya ulaşılamıyor olabilir — biraz sonra tekrar dene veya bağlantını kontrol et.'
    : '3B model yükleniyor…';

  const initYaw = deg2rad(defaultRotationX);
  const initPitch = deg2rad(defaultRotationY);
  // Varsayilan kamera uzakligi da sinirlara gore kilitlenir.
  const camZ = Math.min(Math.max(defaultZoom, etkinMin), etkinMax);
  /* `environmentPreset` props sozlesmesini korur ama artik CDN'den HDR
     INDIRMEZ (o CDN 404 donuyordu ve sahne hic cizilmiyordu).
     Deger yalnizca dolgu isiginin yogunlugunu ayarlar: 'none' en
     dusuk, geri kalanlar ayni dengeli aydinlatma. */
  const dolguCarpani = environmentPreset === 'none' ? 0.35 : 1;

  const capture = () => {
    const g = rendererRef.current,
      s = sceneRef.current,
      c = cameraRef.current;
    if (!g || !s || !c) return;
    g.shadowMap.enabled = false;
    const tmp: { l: THREE.Light; cast: boolean }[] = [];
    s.traverse((o: THREE.Object3D) => {
      if (isLightObject(o)) {
        tmp.push({ l: o, cast: o.castShadow });
        o.castShadow = false;
      }
    });
    if (contactRef.current) contactRef.current.visible = false;
    g.render(s, c);
    const urlPNG = g.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.download = 'model.png';
    a.href = urlPNG;
    a.click();
    g.shadowMap.enabled = true;
    tmp.forEach(({ l, cast }) => (l.castShadow = cast));
    if (contactRef.current) contactRef.current.visible = true;
    invalidate();
  };

  return (
    <div
      style={{
        width,
        height,
        position: 'relative',
        /* Dokunmatikte `none` ZORUNLU: 'pan-y' olursa tarayıcı dikey
           hareketi sayfa kaydırmaya ayırır ve model parmakla DÖNMEZ.
           Dikey kaydırma, modelin altındaki/üstündeki diğer öğelerde
           yapılabilir; kullanıcı istediği yeri kaydırır. */
        touchAction: isTouch ? 'none' : 'pan-y pinch-zoom',
      }}
    >
      <StatusOverlay durum={durum} mesaj={durumMesaji} />

      {/* Telefonda yakınlaştırma tutamaçları (Canvas dışında: DOM'da
          olmalı ki ekran okuyucu duyurabilsin ve 44px alan garantisi
          CSS'ten gelsin). Sahne hazır olmadan gösterilmez. */}
      {isTouch && durum === null && (
        <TouchZoomBar
          min={etkinMin}
          max={etkinMax}
          uzaklik={uzaklik}
          onZoom={(delta) => {
            const cam = cameraRef.current as THREE.PerspectiveCamera | null
            if (!cam) return
            const hedef = THREE.MathUtils.clamp(
              cam.position.length() * (delta > 0 ? 0.8 : 1.25),
              minZoomDistance,
              maxZoomDistance,
            )
            cam.position.setLength(hedef)
            setUzaklik(hedef)
            rendererRef.current && invalidate()
          }}
          onReset={() => {
            const cam = cameraRef.current as THREE.PerspectiveCamera | null
            if (!cam) return
            cam.position.setLength(camZ)
            setUzaklik(camZ)
            rendererRef.current && invalidate()
          }}
        />
      )}

      {showScreenshotButton && (
        <button
          onClick={capture}
          style={{
            position: 'absolute',
            border: '1px solid #fff',
            right: 16,
            top: 16,
            zIndex: 10,
            cursor: 'pointer',
            padding: '8px 16px',
            borderRadius: 10
          }}
        >
          Ekran görüntüsü al
        </button>
      )}

      <Canvas
        shadows
        frameloop="demand"
        gl={{ preserveDrawingBuffer: true }}
        onCreated={({ gl, scene, camera }) => {
          rendererRef.current = gl;
          sceneRef.current = scene;
          cameraRef.current = camera;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
        camera={{ fov: 50, position: [0, 0, camZ], near: 0.01, far: 100 }}
        style={{ touchAction: isTouch ? 'none' : 'pan-y pinch-zoom' }}
      >
        {/* Ortam haritasi yerine SADECE yerel isiklar kullanilir.
         *  drei <Environment preset=...> bir CDN'den HDR indirir ve o
         *  CDN 404 dondugu icin sahne hic cizilmiyordu (bos ekran).
         *  Dis aga bagimli kalmamak icin harita tamamen kaldirildi. */}

        {/* Ortam haritasi olmadigi icin isiklar biraz daha guclu: eski
         *  degerler haritanin ekledigi dolgu ışığını varsayıyordu ve
         *  model simdi koyu görünürdü. */}
        <ambientLight intensity={ambientIntensity * 2.2 * dolguCarpani} />
        <hemisphereLight args={[0xffffff, 0x4a5568, 0.7]} />
        <directionalLight position={[5, 5, 5]} intensity={keyLightIntensity * 2.4} castShadow />
        <directionalLight position={[-5, 2, 5]} intensity={fillLightIntensity * 2} />
        <directionalLight position={[0, 4, -5]} intensity={rimLightIntensity * 1.6} />

        <ContactShadows ref={contactRef as any} position={[0, -0.5, 0]} opacity={0.35} scale={10} blur={2} />

        <Suspense fallback={<Loader placeholderSrc={placeholderSrc} />}>
          <ModelInner
            url={url}
            xOff={modelXOffset}
            yOff={modelYOffset}
            pivot={pivot}
            initYaw={initYaw}
            initPitch={initPitch}
            minZoom={minZoomDistance}
            maxZoom={maxZoomDistance}
            enableMouseParallax={enableMouseParallax}
            enableManualRotation={enableManualRotation}
            enableHoverRotation={enableHoverRotation}
            enableManualZoom={enableManualZoom}
            autoFrame={autoFrame}
            fadeIn={fadeIn}
            autoRotate={autoRotate}
            autoRotateSpeed={autoRotateSpeed}
            onLoaded={onModelLoaded}
            onState={setDurum}
            onZoomSinir={zoomSinirBildir}
          />
        </Suspense>

        {!isTouch && (
          <DesktopControls pivot={pivot} min={etkinMin} max={etkinMax} zoomEnabled={enableManualZoom} />
        )}
        {/* Telefonda model döndürülebilir/yakınlaştırılabilir olmalı;
            yoksa sahne elle tutulan bir resim gibi duruyor. */}
        {isTouch && (
          <TouchControls pivot={pivot} min={etkinMin} max={etkinMax} />
        )}
      </Canvas>
    </div>
  );
};

export default ModelViewer;
