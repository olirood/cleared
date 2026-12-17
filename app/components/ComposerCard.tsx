'use client';
import { useEffect, useRef, useState } from 'react';
import { kindLabel, missing, type Person } from '@/lib/people';
import { grainTile } from './glass/GlassPage';
import { GlassButton, GlassCard } from './liquid-glass';
import Icon from './Icon';

// Prueba de Liquid Glass: tarjeta de compositor con sus datos autorales.
// Detrás va un arte propio de cada persona (color sacado de su nombre + iniciales gigantes);
// encima, una tarjeta de vidrio que lo dobla.

// Paletas para el arte de cada tarjeta: cada persona cae siempre en la misma (por su nombre)
const PALETTES: [string, string, string][] = [
  ['#ff7a59', '#8b5cf6', '#1d1033'], ['#2dd4bf', '#4f46e5', '#0b1533'], ['#fbbf24', '#e11d48', '#2a0a14'],
  ['#38bdf8', '#10b981', '#062420'], ['#ec4899', '#f97316', '#2b0a1c'], ['#a3e635', '#06b6d4', '#0a2224'],
  ['#ef4444', '#f59e0b', '#250a0a'], ['#a78bfa', '#f472b6', '#1a1030'],
];
function paletteOf(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTES[h % PALETTES.length];
}
function initials(name: string) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : w[0]?.[1] ?? '')).toUpperCase();
}
const fmtIsni = (v: string) => v.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');

/** El texto que se copia: listo para pegar en un label copy, un registro o un correo. */
export function composerText(p: Person) {
  const lines = [
    p.credit_name && p.credit_name !== p.legal_name ? `${p.legal_name} (${p.credit_name})` : p.legal_name,
    [p.kinds.map(kindLabel).join(', '), p.nationality?.trim()].filter(Boolean).join(' · '),
    [p.pro && p.pro !== 'Ninguna' ? p.pro : p.pro === 'Ninguna' ? 'Sin sociedad de gestión' : '', p.pro_member_no && `Socio ${p.pro_member_no}`, p.ipi && `IPI ${p.ipi}`].filter(Boolean).join(' · '),
    p.isni ? `ISNI ${fmtIsni(p.isni)}` : '',
    p.kinds.includes('songwriter') ? `Editora: ${p.publishers?.name ? `${p.publishers.name}${p.publishers.ipi ? ` (IPI ${p.publishers.ipi})` : ''}` : 'sin editora'}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

export default function ComposerCard({ person: p }: { person: Person }) {
  const [grain, setGrain] = useState('');
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { setGrain(grainTile()); return () => clearTimeout(timer.current); }, []);

  const writer = p.kinds.includes('songwriter');
  const name = p.credit_name?.trim() || p.legal_name;
  const [ca, cb, cc] = paletteOf(p.legal_name);
  const lack = missing(p);
  const rows: [string, string | null | undefined, boolean?][] = writer
    ? [
        ['IPI', p.ipi, true],
        [p.pro && p.pro !== 'Ninguna' ? `Socio ${p.pro}` : 'Sociedad', p.pro === 'Ninguna' ? 'Ninguna' : p.pro_member_no || (p.pro ? '—' : null), true],
        ['Editora', p.publishers?.name || 'Sin editora'],
        ['IPI editora', p.publishers?.ipi, true],
        ...(p.isni ? [['ISNI', fmtIsni(p.isni), true] as [string, string, boolean]] : []),
        ['Nacionalidad', p.nationality?.trim()],
      ]
    : [
        ['Hace', p.kinds.map(kindLabel).join(', ')],
        ...(p.instruments ? [['Instrumentos', p.instruments] as [string, string]] : []),
        ...(p.isni ? [['ISNI', fmtIsni(p.isni), true] as [string, string, boolean]] : []),
        ['Nacionalidad', p.nationality?.trim()],
      ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(composerText(p));
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2200);
    } catch { /* sin permiso de portapapeles: no pasa nada */ }
  };

  return (
    <section className="lg-ccard" aria-label={`Tarjeta de ${name}`}
      style={{ ['--cc-a' as string]: ca, ['--cc-b' as string]: cb, ['--cc-c' as string]: cc }}>
      <div className="lg-cc-art" aria-hidden="true">
        <span className="lg-cc-ini">{initials(p.legal_name)}</span>
        {grain && <span className="lg-grain" style={{ backgroundImage: `url(${grain})` }} />}
      </div>
      <GlassCard tint={0.42} blur={4} className="lg-cc-glass rounded-[20px]">
        <div className="lg-cc-top">
          <span className="lg-cc-eyebrow">{writer ? 'Tarjeta de compositor' : 'Tarjeta de créditos'}</span>
          {writer && p.pro && p.pro !== 'Ninguna' && <span className="lg-cc-chip">{p.pro}</span>}
        </div>
        <h3 className="lg-cc-name">{name}</h3>
        {name !== p.legal_name && <p className="lg-cc-legal">{p.legal_name}</p>}
        <p className="lg-cc-kinds">{p.kinds.map(kindLabel).join(' · ')}</p>
        <dl className="lg-cc-grid">
          {rows.map(([k, v, mono]) => (
            <div key={k}><dt>{k}</dt><dd className={v ? (mono ? 'mono' : '') : 'lack'}>{v || 'Falta'}</dd></div>
          ))}
        </dl>
        <div className="lg-cc-foot">
          {lack.length ? <span className="lg-cc-warn">Falta {lack.join(', ')}</span> : <span className="lg-cc-ok"><Icon name="check" size={13} /> Datos completos</span>}
          <GlassButton type="button" size="sm" tint={0.25} onClick={copy} icon={<Icon name={copied ? 'check' : 'copy'} size={14} />} iconPosition="start">
            {copied ? 'Copiado' : 'Copiar datos'}
          </GlassButton>
        </div>
      </GlassCard>
    </section>
  );
}
