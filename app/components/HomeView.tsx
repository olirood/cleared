import Link from 'next/link';
import NotesCard, { type Note } from './NotesCard';
import Icon, { type IconName } from './Icon';
import { SearchButton } from './SearchPalette';
// Prueba de Liquid Glass: estadísticas, accesos y lanzamiento en vidrio (el fondo lo pone app/page.tsx)
import { GlassButton, GlassCard } from './liquid-glass';

// Lo que dibuja el inicio. Los datos se calculan en app/page.tsx; aquí solo se pintan.
export type HomeRow = { key: string; href: string; title: string; sub?: string; pill: string; tone: string };
export type HomeAct = { key: string; at: string; ago: string; icon: IconName; tone: string; who: string; what: string; title: string; href: string };
export type HomeReminder = { key: string; text: string; href: string; tone: 'crit' | 'warn' | 'info' };
export type HomeStat = { n: number; label: string; href: string; tone?: string; icon: IconName; bar?: number; foot?: string };
export type HomeRelease = {
  href: string; title: string; sub: string; dateText: string; days: number; thumb?: string;
  items: { key: string; label: string; ok: boolean }[]; after?: string;
};
export type HomeViewProps = {
  dateLine: string; greeting: string; summaryLine: string; hasSpaces: boolean;
  stats: HomeStat[]; next?: HomeRelease; todo: HomeRow[]; acts: HomeAct[];
  reminders: HomeReminder[]; drafts: HomeRow[]; notes: Note[]; notesReady: boolean; today: string;
};

function Stat({ n, label, href, tone, icon, bar, foot }: HomeStat) {
  return (
    <GlassCard tint={0.5} className={`stat lg-stat rounded-[22px]${tone ? ` ${tone}` : ''}${n ? '' : ' zero'}`}>
      <Link href={href} className="lg-fill" aria-label={`${n} ${label}`} />
      <span className="stat-ic"><Icon name={icon} size={17} /></span>
      <span className="stat-n">{n}</span>
      <span className="stat-l">{label}</span>
      {bar !== undefined && <span className="stat-bar" aria-hidden="true"><i style={{ width: `${Math.round(bar * 100)}%` }} /></span>}
      {foot && <span className="stat-foot">{foot}</span>}
    </GlassCard>
  );
}

function Head({ icon, title, n, href, more }: { icon: IconName; title: string; n?: number; href?: string; more?: string }) {
  return (
    <header><h2 className="h-ic"><span><Icon name={icon} size={16} /></span>{title}</h2>
      <span className="row" style={{ gap: 8 }}>{n ? <span className="pill">{n}</span> : null}{href && <Link href={href} className="see-all">{more ?? 'Ver todo'}<Icon name="arrow" size={13} /></Link>}</span></header>
  );
}

function Release({ r }: { r: HomeRelease }) {
  const left = r.items.filter((i) => !i.ok).length;
  return (
    <Link href={r.href} className="release-banner lg-release">
      {/* La portada nítida detrás: el vidrio la dobla en su borde */}
      {r.thumb ? <img className="lg-rb-bg" src={r.thumb} alt="" aria-hidden="true" /> : <span className="lg-rb-bg blank" aria-hidden="true" />}
      <span className="lg-rb-shade" aria-hidden="true" />
      <GlassCard tint={0.42} blur={6} className="lg-rb-card rounded-[18px]">
        <div className="rb-in">
          {r.thumb ? <img className="rb-cover" src={r.thumb} alt="" /> : <span className="rb-cover blank" aria-hidden="true"><Icon name="disc" size={34} /></span>}
          <div className="rb-main">
            <span className="rb-eyebrow">Próximo lanzamiento · {r.dateText}</span>
            <b className="rb-title">{r.title}</b>
            <span className="rb-sub">{r.sub}</span>
            <span className="rb-chips">
              {r.items.map((i) => <span key={i.key} className={`rb-chip${i.ok ? ' ok' : ''}`}>{i.ok ? <Icon name="check" size={12} /> : <span className="rb-dot" />}{i.label}</span>)}
            </span>
          </div>
          <div className="rb-count">
            <span className="rb-n">{r.days === 0 ? '¡Hoy!' : r.days}</span>
            {r.days > 0 && <span className="rb-u">{r.days === 1 ? 'día' : 'días'}</span>}
            <span className="rb-state">{left ? `Faltan ${left}` : 'Listo'}</span>
          </div>
        </div>
        {r.after && <div className="rb-after">Después: {r.after}</div>}
      </GlassCard>
    </Link>
  );
}

const QUICK: { href: string; icon: IconName; label: string }[] = [
  { href: '/tracks?nuevo=1', icon: 'music', label: 'Nuevo track' },
  { href: '/splits?nuevo=1', icon: 'doc', label: 'Split de sesión' },
  { href: '/directorio?nuevo=1', icon: 'userPlus', label: 'Nuevo perfil' },
];

export default function HomeView(p: HomeViewProps) {
  return (
      <main className="wrap stack home">
        <section className="home-hero">
          <div className="hh-main">
            <p className="eyebrow">{p.dateLine}</p>
            <h1>{p.greeting}</h1>
            {p.summaryLine && <p className="muted">{p.summaryLine}</p>}
          </div>
          {p.hasSpaces && (
            <div className="hh-side">
              <SearchButton wide />
              <div className="lg-quick">
                {QUICK.map((q) => (
                  <GlassButton key={q.href} asChild tint={0.45} className="lg-quick-b" icon={<Icon name={q.icon} size={16} />} iconPosition="start">
                    <Link href={q.href}>{q.label}</Link>
                  </GlassButton>
                ))}
              </div>
            </div>
          )}
        </section>

        {!p.hasSpaces ? (
          <section className="card glass empty">
            <h2>Tu cuenta aún no tiene espacios</h2>
            <p>Pide a quien te invitó que te agregue a un espacio. Mientras tanto no verás ningún dato.</p>
          </section>
        ) : (
          <>
            <section className="stats" aria-label="Resumen">
              {p.stats.map((s) => <Stat key={s.label} {...s} />)}
            </section>

            {p.next && <Release r={p.next} />}

            <div className="dash-grid">
              <div className="stack">
                <section className="card glass">
                  <Head icon="doc" title="Splits en curso" n={p.todo.length} href="/splits" />
                  {p.todo.length ? (
                    <ul className="dash-list">
                      {p.todo.slice(0, 7).map((t) => (
                        <li key={t.key}><Link href={t.href}><span className={`dl-dot ${t.tone}`} /><span className="dl-main"><b>{t.title}</b><span className="muted small">{t.sub}</span></span><span className={`pill ${t.tone}`}>{t.pill}</span></Link></li>
                      ))}
                    </ul>
                  ) : <p className="muted small">Nada esperando por ti. Lo que mandes a firma aparece aquí.</p>}
                </section>
                <section className="card glass">
                  <Head icon="activity" title="Actividad reciente" />
                  {p.acts.length ? (
                    <ol className="timeline">
                      {p.acts.slice(0, 8).map((a) => (
                        <li key={a.key} className={a.tone}>
                          <span className="tl-ic"><Icon name={a.icon} size={14} /></span>
                          <Link href={a.href} className="tl-txt"><span><b>{a.who}</b>{a.what ? ` ${a.what} ` : ' '}<i>“{a.title}”</i></span><time dateTime={a.at}>{a.ago}</time></Link>
                        </li>
                      ))}
                    </ol>
                  ) : <p className="muted small">Aquí verás lo que vaya pasando: firmas, aprobaciones, tracks nuevos.</p>}
                </section>
              </div>

              <div className="stack">
                <NotesCard notes={p.notes} today={p.today} ready={p.notesReady} />
                <section className="card glass">
                  <Head icon="bell" title="Recordatorios" n={p.reminders.length || undefined} />
                  {p.reminders.length ? (
                    <ul className="reminders">
                      {p.reminders.slice(0, 5).map((r) => <li key={r.key} className={r.tone}><Link href={r.href}>{r.text}</Link></li>)}
                    </ul>
                  ) : <p className="muted small">Todo al día. Aquí te avisamos de lanzamientos cerca con cosas pendientes, firmas que tardan y enlaces por vencer.</p>}
                </section>
                {p.drafts.length > 0 && (
                  <section className="card glass">
                    <Head icon="layers" title="Borradores" n={p.drafts.length} />
                    <ul className="dash-list">
                      {p.drafts.slice(0, 5).map((x) => (
                        <li key={x.key}><Link href={x.href}><span className={`dl-dot ${x.tone}`} /><span className="dl-main"><b>{x.title}</b></span><span className={`pill ${x.tone}`}>{x.pill}</span></Link></li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </main>
  );
}
