'use client';
import { useEffect, useState } from 'react';
import './glass.css';

// Prueba de Liquid Glass: fondo de degradado con grano detrás de la página.
// El vidrio dobla lo que pinta este fondo (degradados e imagen), así que no usa filtros de CSS.

let tile: string | null = null;
/** Un mosaico de ruido de 160×160, hecho una sola vez en el navegador. */
export function grainTile() {
  if (tile) return tile;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.floor(Math.random() * 26);   // hasta ~10 % de opacidad
  }
  ctx.putImageData(img, 0, 0);
  tile = c.toDataURL('image/png');
  return tile;
}

export function GlassBackdrop() {
  const [grain, setGrain] = useState('');
  useEffect(() => setGrain(grainTile()), []);
  return (
    <div className="lg-backdrop" aria-hidden="true">
      {grain && <div className="lg-grain" style={{ backgroundImage: `url(${grain})` }} />}
    </div>
  );
}

export default function GlassPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg-page">
      <GlassBackdrop />
      {children}
    </div>
  );
}
