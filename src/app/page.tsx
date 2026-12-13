import Link from "next/link";
import { ArrowRight, Database, Disc3, LineChart, Sparkles } from "lucide-react";

const benefits = [
  { icon: LineChart, title: "Uma história, não só números", text: "Transforme escutas em hábitos, fases e descobertas." },
  { icon: Disc3, title: "Feito para qualquer player", text: "Seu histórico importa mais do que onde você apertou play." },
  { icon: Database, title: "Dados sob seu controle", text: "Veja as fontes conectadas, a cobertura e quando atualizar." },
];

export default function RootPage() {
  return (
    <main className="min-h-dvh overflow-hidden bg-[var(--bg-base)]">
      <div className="fixed inset-0 pointer-events-none" aria-hidden="true">
        <div className="aura-blob aura-blob--purple" style={{ width: 720, height: 720, top: "-25%", left: "-12%" }} />
        <div className="aura-blob aura-blob--gold" style={{ width: 460, height: 460, right: "-8%", bottom: "8%" }} />
      </div>
      <section className="relative z-10 mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-8 sm:px-8">
        <nav className="flex items-center justify-between" aria-label="Principal">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--accent-primary)] to-[var(--accent-secondary)] shadow-[var(--shadow-glow-purple)]"><Disc3 size={19} /></span>
            <span className="font-display text-sm font-bold uppercase tracking-[0.22em]">Odyssey Tracker</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]">Privacidade</Link>
            <Link href="/login" className="text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]">Entrar</Link>
          </div>
        </nav>

        <div className="my-auto grid gap-14 py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <p className="mb-5 flex items-center gap-2 text-sm text-[var(--text-accent)]"><Sparkles size={15} /> Sua escuta, em contexto</p>
            <h1 className="max-w-3xl text-4xl font-bold leading-[1.06] sm:text-6xl">Sua jornada musical merece mais do que um <span className="text-gradient-gold">ranking.</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[var(--text-secondary)]">Centralize seu histórico, descubra seus épicos e acompanhe a música que marcou cada fase da sua vida.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/login" className="inline-flex h-12 items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]">Criar minha odisseia <ArrowRight size={16} /></Link>
              <Link href="/login" className="inline-flex h-12 items-center rounded-xl border border-[var(--border-default)] px-5 text-sm font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]">Já tenho uma conta</Link>
            </div>
            <p className="mt-4 text-xs text-[var(--text-tertiary)]">Sem controle de reprodução. Sem vender sua história musical.</p>
          </div>
          <div className="glass-card relative overflow-hidden p-6 sm:p-8">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--text-tertiary)]">O que você vai encontrar</p>
            <div className="mt-6 space-y-5">
              {benefits.map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]"><Icon size={18} /></span><div><h2 className="font-body text-base font-semibold">{title}</h2><p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">{text}</p></div></div>)}
            </div>
          </div>
        </div>
        <footer className="relative z-10 flex flex-wrap justify-between gap-3 pt-6 text-xs text-[var(--text-tertiary)]">
          <span>Odyssey Tracker · Música em contexto.</span>
          <Link href="/privacy" className="hover:text-[var(--text-secondary)]">Política de privacidade</Link>
        </footer>
      </section>
    </main>
  );
}
