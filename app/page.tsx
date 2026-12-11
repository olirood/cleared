import { requireSession, signedUrls } from '@/lib/session';
import { SUMMARY_SELECT, summarize, type AgreementSummary } from '@/lib/splitStatus';
import { buildReps, repLabel, type RepRow } from '@/lib/reps';
import { labelCopyStates, splitStates } from '@/lib/composition';
import { ASSET_COLS, RECORDING_COLS, checklist, fmtDate, missingOf, type Asset, type Recording, type WorkspaceLegal } from '@/lib/tracks';
import { daysUntil, greeting, longDate, nowInMexico } from '@/lib/greeting';
import TopBar from './components/TopBar';
import { type Note } from './components/NotesCard';
import { type IconName } from './components/Icon';
import HomeView, { type HomeRelease, type HomeStat } from './components/HomeView';
import GlassPage from './components/glass/GlassPage';

type Signer = { id: string; snapshot: { legal_name?: string; credit_name?: string } | null; signatures: { status: string; expires_at: string } | { status: string; expires_at: string }[] | null };
type Reminder = { key: string; text: string; href: string; urgency: number; tone: 'crit' | 'warn' | 'info' };

// en minúscula salvo siglas (WFH, ISRC)
const low = (s: string) => (/^[A-Z]{2,}/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const enDias = (n: number) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
const haceDias = (n: number) => (n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`);
const sigOf = (s: Signer['signatures']) => (Array.isArray(s) ? s[0] : s) ?? null;
const who = (p: Signer) => p.snapshot?.credit_name || p.snapshot?.legal_name?.split(' ')[0] || 'Alguien';

export default async function Home() {
  const { sb, user, memberships, name } = await requireSession();
  const mine = new Set(memberships.map((m) => m.workspace_id));
  const today = nowInMexico().ymd;
  const now = Date.now();

  const [works, ags, repRows, sent, wsQ, recQ, notesQ, logQ, allAgs, namesQ] = await Promise.all([
    sb.from('works').select('id, title, workspace_id, created_at'),
    sb.from('split_agreements').select(SUMMARY_SELECT).neq('status', 'void'),
    sb.rpc('workspace_reps'),
    sb.from('split_agreements').select('id, work_id, sent_at, split_participants(id, snapshot, signatures(status, expires_at))').eq('status', 'sent'),
    sb.from('workspaces').select('id, name, label_handles_legal'),
    sb.from('recordings').select(RECORDING_COLS),
    sb.from('notes').select('id, body, due_on, done_at, created_at').order('created_at'),   // si la migración no corre aún, falla sin romper
    sb.from('audit_events').select('id, action, detail, at, actor, workspace_id, entity_id').eq('entity', 'split').not('action', 'in', '(link_issued,final_sent)').order('at', { ascending: false }).limit(14),
    sb.from('split_agreements').select('id, work_id, version'),
    sb.from('memberships').select('user_id, display_name'),
  ]);
  const reps = buildReps((repRows.data ?? []) as RepRow[]);
  const workOf = (id: string) => (works.data ?? []).find((w) => w.id === id);
  const items = ((ags.data ?? []) as unknown as AgreementSummary[]).map((a) => {
    const w = workOf(a.work_id);
    return { a, w, s: summarize(a, w?.workspace_id ?? '', reps) };
  }).filter((x) => x.w);
  const toApprove = items.filter((x) => x.a.status === 'draft' && x.s.reps.some((r) => mine.has(r.ws) && r.state !== 'ok'));
  const changed = items.filter((x) => x.a.status === 'sent' && (x.a.change_requests?.length ?? 0) > 0 && mine.has(x.w!.workspace_id));
  const inSigning = items.filter((x) => x.a.status === 'sent' && !(x.a.change_requests?.length) && mine.has(x.w!.workspace_id));
  const drafts = items.filter((x) => x.a.status === 'draft' && mine.has(x.w!.workspace_id) && !toApprove.includes(x));

  // quién falta de firmar en cada split enviado
  const sentRows = (sent.data ?? []) as unknown as { id: string; work_id: string; sent_at: string | null; split_participants: Signer[] }[];
  const pendingOf = (workId: string) => {
    const a = sentRows.find((x) => x.work_id === workId);
    return { sentAt: a?.sent_at ?? null, people: (a?.split_participants ?? []).filter((p) => sigOf(p.signatures)?.status !== 'signed') };
  };

  // tracks: lo que falta y el próximo lanzamiento
  const recordings = ((recQ.data ?? []) as Recording[]).filter((r) => mine.has(r.workspace_id));
  const wsList = (wsQ.data ?? []) as WorkspaceLegal[];
  const [assetsQ, splits, lc] = recordings.length
    ? await Promise.all([
      sb.from('assets').select(ASSET_COLS).in('recording_id', recordings.map((r) => r.id)),
      splitStates(sb, recordings.filter((r) => r.work_id).map((r) => ({ id: r.work_id!, workspace_id: r.workspace_id }))),
      labelCopyStates(sb, recordings.map((r) => r.id), Object.fromEntries(recordings.map((r) => [r.id, r.work_id]))),
    ])
    : [{ data: [] }, {}, {}] as const;
  const assets = (assetsQ.data ?? []) as Asset[];
  const missing = (r: Recording) => missingOf(checklist(r, assets, wsList.find((w) => w.id === r.workspace_id), r.work_id ? (splits as Record<string, never>)[r.work_id] : undefined, (lc as Record<string, { ok: boolean; why: string }>)[r.id]));
  const incomplete = recordings.filter((r) => missing(r).length > 0);
  const upcoming = recordings.filter((r) => r.release_date && r.release_date >= today).sort((a, b) => a.release_date!.localeCompare(b.release_date!));
  const next = upcoming[0];
  const nextCover = next ? assets.find((a) => a.recording_id === next.id && a.kind === 'cover') : undefined;
  const thumbs = nextCover?.thumb_key ? await signedUrls(sb, [nextCover.thumb_key]) : {};

  // recordatorios automáticos, lo más urgente primero
  const reminders: Reminder[] = [];
  for (const r of upcoming) {
    const d = daysUntil(r.release_date!, today), m = missing(r);
    if (d <= 21 && m.length) reminders.push({ key: 'rel' + r.id, href: `/tracks/${r.id}`, urgency: 100 - d * 3, tone: d <= 7 ? 'crit' : 'warn',
      text: `“${r.title}” sale ${enDias(d)} y falta ${m.slice(0, 2).map((x) => low(x.label)).join(' y ')}${m.length > 2 ? ` (+${m.length - 2})` : ''}` });
  }
  for (const x of inSigning) {
    const p = pendingOf(x.w!.id);
    const days = p.sentAt ? Math.floor((now - Date.parse(p.sentAt)) / 86400000) : 0;
    for (const s of p.people) {
      const exp = sigOf(s.signatures)?.expires_at;
      const left = exp ? Math.ceil((Date.parse(exp) - now) / 86400000) : 99;
      if (left <= 5) reminders.push({ key: 'exp' + s.id, href: `/splits/${x.w!.id}`, urgency: 90 - left, tone: 'warn', text: left <= 0 ? `El enlace de ${who(s)} para “${x.w!.title}” ya venció` : `El enlace de ${who(s)} para “${x.w!.title}” vence ${enDias(left)}` });
      else if (days >= 3) reminders.push({ key: 'sig' + s.id, href: `/splits/${x.w!.id}`, urgency: 40 + Math.min(days, 30), tone: 'info', text: `${who(s)} lleva ${plural(days, 'día', 'días')} sin firmar “${x.w!.title}”` });
    }
  }
  for (const r of recordings) {
    if (!r.release_date || r.release_date >= today) continue;
    const ago = -daysUntil(r.release_date, today), m = missing(r);
    if (ago <= 45 && m.length) reminders.push({ key: 'out' + r.id, href: `/tracks/${r.id}`, urgency: 60, tone: 'crit', text: `“${r.title}” ya salió y le falta ${m.slice(0, 2).map((x) => low(x.label)).join(' y ')}` });
  }
  for (const x of drafts) {
    const age = Math.floor((now - Date.parse((x.w as { created_at?: string }).created_at ?? new Date().toISOString())) / 86400000);
    if (age >= 7) reminders.push({ key: 'dr' + x.a.id, href: `/splits/${x.w!.id}`, urgency: 10 + Math.min(age, 30), tone: 'info', text: `“${x.w!.title}” lleva ${plural(age, 'día', 'días')} en borrador` });
  }
  reminders.sort((a, b) => b.urgency - a.urgency);

  const attention = changed.length + toApprove.length;
  const summaryLine = memberships.length === 0 ? ''
    : attention ? `Tienes ${plural(attention, 'cosa', 'cosas')} por atender${inSigning.length ? ` y ${plural(inSigning.length, 'split', 'splits')} en firma` : ''}.`
      : inSigning.length ? `Nada urgente. ${plural(inSigning.length, 'split espera', 'splits esperan')} firmas.`
        : 'Todo al día.';

  type Row = { key: string; href: string; title: string; sub: string; pill: string; tone: string };
  const todo: Row[] = [
    ...changed.map((x) => ({ key: 'c' + x.a.id, href: `/splits/${x.w!.id}`, title: x.w!.title, sub: 'Un firmante pidió un cambio', pill: 'Pidieron cambio', tone: 'crit' })),
    ...toApprove.map((x) => ({ key: 'a' + x.a.id, href: `/splits/${x.w!.id}`, title: x.w!.title, sub: 'Revisa la parte de quien representas', pill: 'Te toca aprobar', tone: 'warn' })),
    ...inSigning.map((x) => {
      const p = pendingOf(x.w!.id);
      const names = p.people.map(who);
      return { key: 's' + x.a.id, href: `/splits/${x.w!.id}`, title: x.w!.title,
        sub: `${names.length ? `Falta ${names.slice(0, 2).join(' y ')}${names.length > 2 ? ` y ${names.length - 2} más` : ''}` : 'Firmando'}${p.sentAt ? ` · enviado ${haceDias(Math.floor((now - Date.parse(p.sentAt)) / 86400000))}` : ''}`,
        pill: x.s.label.replace(/^v\d+ · /, ''), tone: 'info' };
    }),
  ];

  // ---------- actividad reciente: bitácora de splits + tracks nuevos ----------
  const nameOf = new Map(((namesQ.data ?? []) as { user_id: string; display_name: string | null }[]).filter((m) => m.display_name).map((m) => [m.user_id, m.display_name!]));
  const agWork = new Map(((allAgs.data ?? []) as { id: string; work_id: string; version: number }[]).map((a) => [a.id, a]));
  const actor = (id: string | null, ws: string | null) => (id && id === user.id ? 'Tú' : (id && nameOf.get(id)) || (ws ? repLabel(reps, ws, (wsList.find((w) => w.id === ws) as { name?: string } | undefined)?.name ?? '') : '') || 'Alguien');
  const short = (n?: unknown) => String(n ?? '').trim().split(/\s+/).slice(0, 2).join(' ') || 'Un firmante';
  type Act = { key: string; at: string; icon: IconName; tone: string; who: string; what: string; title: string; href: string };
  const acts: Act[] = [];
  for (const e of (logQ.data ?? []) as { id: number; action: string; detail: Record<string, unknown> | null; at: string; actor: string | null; workspace_id: string | null; entity_id: string }[]) {
    const ag = agWork.get(e.entity_id), w = ag ? workOf(ag.work_id) : undefined;
    if (!w) continue;
    const base = { key: 'e' + e.id, at: e.at, title: w.title, href: `/splits/${w.id}` };
    const A: Record<string, [IconName, string, string, string]> = {
      created: ['doc', '', actor(e.actor, e.workspace_id), 'creó el split de'],
      sent: ['send', 'info', actor(e.actor, e.workspace_id), 'mandó a firma'],
      approved: ['shield', 'ok', actor(e.actor, e.workspace_id), 'aprobó'],
      changes_requested: ['message', 'warn', actor(e.actor, e.workspace_id), 'pidió cambios en'],
      change_requested: ['message', 'crit', 'Un firmante', 'pidió un cambio en'],
      signed: ['pen', 'ok', short(e.detail?.typed_name), 'firmó'],
      completed: ['checkCircle', 'ok', 'Todas las partes', 'firmaron'],
      new_version: ['refresh', '', actor(e.actor, e.workspace_id), `creó la versión ${ag?.version ?? ''} de`],
    };
    const m = A[e.action];
    // cuando fuiste tú: "Mandaste a firma…" en vez de "Tú mandó…"
    const TU: Record<string, string> = { created: 'Creaste el split de', sent: 'Mandaste a firma', approved: 'Aprobaste', changes_requested: 'Pediste cambios en', new_version: `Creaste la versión ${ag?.version ?? ''} de` };
    if (m && m[2] === 'Tú' && TU[e.action]) acts.push({ ...base, icon: m[0], tone: m[1], who: TU[e.action], what: '' });
    else if (m) acts.push({ ...base, icon: m[0], tone: m[1], who: m[2], what: m[3] });
  }
  for (const r of recordings) acts.push({ key: 'r' + r.id, at: r.created_at, icon: 'music', tone: '', who: 'Nuevo track', what: '', title: r.title, href: `/tracks/${r.id}` });
  acts.sort((a, b) => b.at.localeCompare(a.at));
  const ago = (iso: string) => {
    const m = Math.floor((now - Date.parse(iso)) / 60000);
    if (m < 1) return 'ahora'; if (m < 60) return `hace ${m} min`;
    const h = Math.floor(m / 60); if (h < 24) return `hace ${h} h`;
    const d = Math.floor(h / 24); if (d === 1) return 'ayer'; if (d < 7) return `hace ${d} días`;
    return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' });
  };

  // ---------- números del resumen ----------
  const sigTotals = inSigning.reduce((t, x) => ({ s: t.s + x.s.signed, n: t.n + x.s.total }), { s: 0, n: 0 });
  const ready = recordings.length - incomplete.length;

  // ---------- lo que dibuja la pantalla (HomeView) ----------
  const stats: HomeStat[] = [
    { n: attention, label: 'Por atender', href: '/splits', tone: 'crit', icon: 'alert', foot: attention ? [changed.length && `${changed.length} con cambio`, toApprove.length && `${toApprove.length} por aprobar`].filter(Boolean).join(' · ') : 'Nada urgente' },
    { n: inSigning.length, label: 'En firma', href: '/splits', tone: 'warn', icon: 'pen', bar: sigTotals.n ? sigTotals.s / sigTotals.n : undefined, foot: sigTotals.n ? `${sigTotals.s} de ${sigTotals.n} firmas` : 'Sin splits en firma' },
    { n: drafts.length, label: 'Borradores', href: '/splits', icon: 'layers', foot: drafts.length ? 'Sin enviar a firma' : 'Sin borradores' },
    { n: incomplete.length, label: incomplete.length === 1 ? 'Track por completar' : 'Tracks por completar', href: '/tracks', icon: 'music', bar: recordings.length ? ready / recordings.length : undefined, foot: recordings.length ? `${ready} de ${recordings.length} listos` : 'Sin tracks' },
  ];
  const nextView: HomeRelease | undefined = next ? {
    href: `/tracks/${next.id}`, title: next.title, dateText: fmtDate(next.release_date), days: daysUntil(next.release_date!, today),
    sub: `${next.main_artist}${next.release_title && next.release_title.toLowerCase() !== next.title.toLowerCase() ? ` · ${next.release_title}` : ''}`,
    thumb: nextCover?.thumb_key ? thumbs[nextCover.thumb_key] : undefined,
    items: checklist(next, assets, wsList.find((w) => w.id === next.workspace_id), next.work_id ? (splits as Record<string, never>)[next.work_id] : undefined, (lc as Record<string, { ok: boolean; why: string }>)[next.id]).filter((i) => !i.optional).map((i) => ({ key: i.key, label: i.label, ok: i.ok })),
    after: upcoming.length > 1 ? upcoming.slice(1, 3).map((r) => `${r.title} · ${fmtDate(r.release_date)}`).join('   ·   ') : undefined,
  } : undefined;

  return (
    <GlassPage>
      <TopBar name={name} />
      <HomeView
        dateLine={longDate()} greeting={greeting(name)} summaryLine={summaryLine} hasSpaces={memberships.length > 0}
        stats={stats} next={nextView} todo={todo} acts={acts.map((a) => ({ ...a, ago: ago(a.at) }))}
        reminders={reminders} drafts={drafts.map((x) => ({ key: x.a.id, href: `/splits/${x.w!.id}`, title: x.w!.title, tone: x.s.tone, pill: x.s.label.replace(/^v\d+ · /, '') }))}
        notes={(notesQ.data ?? []) as Note[]} notesReady={!notesQ.error} today={today}
      />
    </GlassPage>
  );
}
