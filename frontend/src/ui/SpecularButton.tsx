'use client';

/**
 * SpecularButton — ana CTA'lar için imleci takip eden "specular" parlama.
 * React Bits Specular bileşeninin sade CSS uyarlaması (WebGL yerine;
 * aynı his: tıklanabilir alan üzerinde kayan ışık lekesi).
 * Tüm primary butonlarda tek satırla kullanılabilir.
 */
import { useRef } from 'react';
import './SpecularButton.css';

export type SpecularButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Işık lekesinin rengi (varsayılan sıcak altın). */
  glow?: string;
  children?: React.ReactNode;
};

export default function SpecularButton({
  glow = 'rgba(255, 255, 255, 0.55)',
  className = '',
  children,
  onPointerMove,
  onPointerLeave,
  ...rest
}: SpecularButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(e);
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spec-x', `${((e.clientX - rect.left) / rect.width) * 100}%`);
    el.style.setProperty('--spec-y', `${((e.clientY - rect.top) / rect.height) * 100}%`);
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    ref.current?.style.setProperty('--spec-opacity', '0');
  };

  return (
    <button
      ref={ref}
      type="button"
      className={`specular-button ${className}`.trim()}
      onPointerMove={handleMove}
      onPointerEnter={handleMove}
      onPointerLeave={handleLeave}
      style={{ '--spec-glow': glow } as React.CSSProperties}
      {...rest}
    >
      <span className="specular-button__shine" aria-hidden="true" />
      <span className="specular-button__label">{children}</span>
    </button>
  );
}
