"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { CheckCircle2, LibraryBig, Loader2, Pencil, Radio, Save, Sparkles, Trophy, UserRound } from "lucide-react";

import { Header } from "@/components/ThemeLanguageToggle";
import { useAchievements, useProfile } from "@/hooks/useOdyssey";

function formatNumber(value: number) { return value.toLocaleString("pt-BR"); }
function formatDate(iso: string) { return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso)).replace(".", ""); }

export default function ProfilePage() {
  const router = useRouter();
  const { status, update } = useSession();
  const { data: profile, error, isLoading, mutate } = useProfile();
  const { data: achievements } = useAchievements();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { if (status === "unauthenticated") router.replace("/login"); }, [router, status]);
  useEffect(() => { if (profile?.name) setName(profile.name); }, [profile?.name]);
  async function saveName() {
    setSaving(true); setMessage(null);
    try {
      const response = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const json = await response.json() as { ok: boolean; error?: string };
      if (!json.ok) throw new Error(json.error ?? "Não foi possível salvar seu nome.");
      await update({ profileNameCompleted: true });
      await mutate(); setEditing(false); setMessage("Nome atualizado com sucesso.");
    } catch (saveError) { setMessage(saveError instanceof Error ? saveError.message : "Não foi possível salvar seu nome."); }
    finally { setSaving(false); }
  }
  if (status === "loading") return <main className="min-h-dvh bg-[var(--bg-base)]" />;
  return <div className="min-h-dvh bg-[var(--bg-base)]"><Header syncState={{ isSyncing: false, lastSyncedAt: null, error: null }} onSync={() => router.push("/sources")} syncLabel="Atualizar escutas" />
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <section className="overflow-hidden rounded-3xl border border-[var(--border-default)] bg-[linear-gradient(125deg,rgba(124,58,237,.2),transparent_54%,rgba(34,211,238,.08))] p-6 sm:p-8"><div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-4"><span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-violet-400/25 bg-violet-500/15 text-violet-100"><UserRound size={29} /></span><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[.14em] text-violet-200">Perfil Odyssey</p><h1 className="mt-2 truncate font-display text-3xl font-bold text-[var(--text-primary)]">{profile?.name ?? "Viajante"}</h1><p className="mt-1 truncate text-sm text-[var(--text-secondary)]">{profile?.email ?? "Sua identidade musical"}</p></div></div><Link href="/achievements" className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-100 transition hover:bg-amber-400/15"><Trophy size={16} /> {achievements ? `${achievements.summary.unlockedCount} conquistas` : "Conquistas"}</Link></div></section>
      {isLoading ? <div className="skeleton mt-6 h-72 rounded-2xl" /> : error ? <p className="mt-6 rounded-2xl border border-red-500/25 bg-red-500/5 p-5 text-sm text-red-200">Não foi possível carregar seu perfil.</p> : <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]"><Pencil size={17} className="text-[var(--text-accent)]" /> Sua identidade</p><p className="mt-1 text-sm text-[var(--text-secondary)]">Como o Odyssey apresenta sua jornada.</p></div>{!editing && <button type="button" onClick={() => { setEditing(true); setMessage(null); }} className="cursor-pointer rounded-lg border border-[var(--border-default)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]">Editar</button>}</div><label className="mt-6 block text-sm font-medium text-[var(--text-primary)]">Seu nome no Odyssey<input disabled={!editing} value={name} onChange={(event) => setName(event.target.value)} maxLength={40} className="mt-2 h-12 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 text-sm outline-none transition focus:border-violet-400 disabled:cursor-default disabled:opacity-75" /></label>{editing && <div className="mt-3 flex gap-2"><button type="button" onClick={() => void saveName()} disabled={saving || name.trim().length < 2} className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Salvar</button><button type="button" onClick={() => { setName(profile?.name ?? ""); setEditing(false); }} className="cursor-pointer px-3 text-sm text-[var(--text-secondary)]">Cancelar</button></div>}{message && <p className={`mt-3 text-sm ${message.includes("sucesso") ? "text-emerald-300" : "text-red-300"}`}>{message}</p>}</section>
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><p className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]"><Radio size={17} className="text-cyan-200" /> Fonte conectada</p>{profile?.source ? <div className="mt-5"><div className="flex items-center justify-between"><div><p className="font-semibold text-[var(--text-primary)]">ListenBrainz</p><p className="text-xs text-[var(--text-secondary)]">@{profile.source.username}</p></div><CheckCircle2 size={18} className="text-emerald-400" /></div><div className="mt-5 grid grid-cols-2 gap-3"><MiniStat label="Escutas importadas" value={formatNumber(profile.importedListens)} /><MiniStat label="Status" value={profile.source.importComplete ? "Completo" : "Em andamento"} /></div>{profile.source.lastImportedAt && <p className="mt-4 text-xs text-[var(--text-tertiary)]">Última importação: {formatDate(profile.source.lastImportedAt)}</p>}</div> : <div className="mt-5"><p className="text-sm leading-relaxed text-[var(--text-secondary)]">Ainda não há uma fonte conectada à sua conta.</p><Link href="/sources" className="mt-4 inline-flex cursor-pointer text-sm font-semibold text-[var(--text-accent)]">Conectar ListenBrainz</Link></div>}</section>
      </div>}
      <section className="mt-6 grid gap-3 sm:grid-cols-3"><QuickLink href="/library" icon={<LibraryBig size={18} />} title="Biblioteca" detail="Explore suas faixas" /><QuickLink href="/reports" icon={<Sparkles size={18} />} title="Relatórios" detail="Veja seus hábitos" /><QuickLink href="/achievements" icon={<Trophy size={18} />} title="Conquistas" detail="Avance sua jornada" /></section>
    </main>
  </div>;
}
function MiniStat({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"><p className="text-[.65rem] font-semibold uppercase tracking-[.08em] text-[var(--text-tertiary)]">{label}</p><p className="mt-1 font-stat text-lg font-bold text-[var(--text-primary)]">{value}</p></div>; }
function QuickLink({ href, icon, title, detail }: { href: string; icon: React.ReactNode; title: string; detail: string }) { return <Link href={href} className="group rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 transition hover:-translate-y-0.5 hover:border-violet-400/30"><span className="text-[var(--text-accent)]">{icon}</span><p className="mt-3 font-semibold text-[var(--text-primary)]">{title}</p><p className="mt-1 text-sm text-[var(--text-secondary)]">{detail}</p></Link>; }
