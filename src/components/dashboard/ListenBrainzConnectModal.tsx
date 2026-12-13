"use client";

import { FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, ExternalLink, Loader2, ShieldCheck, Waves, X } from "lucide-react";
import { useRouter } from "next/navigation";

type Preview = {
  username: string;
  totalListens: number;
  lastListenAt: string | null;
  topArtists: Array<{ name: string; listens: number }>;
};

type Source = { id: string; username: string };

type ApiResponse<T> = { ok: boolean; data?: T; error?: string };

interface ListenBrainzConnectModalProps {
  onConnected?: () => void;
}

export function ListenBrainzConnectModal({ onConnected }: ListenBrainzConnectModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [connectedSource, setConnectedSource] = useState<Source | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void fetch("/api/sources/listenbrainz")
      .then((response) => response.ok ? response.json() as Promise<ApiResponse<Source[]>> : null)
      .then((result) => setConnectedSource(result?.ok ? result.data?.[0] ?? null : null))
      .catch(() => undefined);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, saving]);

  function close() {
    if (saving) return;
    setOpen(false);
    setError(null);
  }

  async function previewProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim()) return;
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const response = await fetch(`/api/listenbrainz/preview?username=${encodeURIComponent(username.trim())}`);
      const result = await response.json() as ApiResponse<Preview>;
      if (!response.ok || !result.ok || !result.data) throw new Error(result.error ?? "Não foi possível localizar esse perfil público.");
      setPreview(result.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível localizar esse perfil público.");
    } finally {
      setLoading(false);
    }
  }

  async function connectProfile() {
    if (!preview) return;
    setSaving(true);
    setError(null);
    try {
      const sourceResponse = await fetch("/api/sources/listenbrainz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: preview.username }),
      });
      const sourceResult = await sourceResponse.json() as ApiResponse<Source>;
      if (!sourceResponse.ok || !sourceResult.ok || !sourceResult.data) throw new Error(sourceResult.error ?? "Não foi possível salvar essa fonte.");

      const importResponse = await fetch("/api/sources/listenbrainz/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId: sourceResult.data.id, mode: "history" }),
      });
      const importResult = await importResponse.json() as ApiResponse<unknown>;
      if (!importResponse.ok || !importResult.ok) throw new Error(importResult.error ?? "A fonte foi salva, mas a primeira importação não pôde começar.");

      setConnectedSource(sourceResult.data);
      onConnected?.();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível conectar o perfil.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-accent)] hover:text-[var(--text-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]">
        <Waves size={13} />
        {connectedSource ? "Gerenciar ListenBrainz" : "Conectar ListenBrainz"}
      </button>

      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] overflow-y-auto bg-[var(--bg-base)]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="listenbrainz-modal-title"
            >
              <div className="mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-5 py-5 sm:px-8 sm:py-8">
                <header className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]"><Waves size={20} /></span>
                    <div><p className="text-sm font-semibold text-[var(--text-primary)]">Odyssey Tracker</p><p className="text-xs text-[var(--text-tertiary)]">Conexão de histórico musical</p></div>
                  </div>
                  <button type="button" onClick={close} disabled={saving} aria-label="Fechar conexão" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"><X size={18} /></button>
                </header>

                <main className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(26rem,0.75fr)] lg:py-16">
                  <section className="max-w-2xl">
                    <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--text-accent)]">Fonte pública e gratuita</p>
                    <h1 id="listenbrainz-modal-title" className="mt-4 text-4xl font-bold sm:text-5xl">Conecte o seu histórico, <span className="text-gradient-gold">sem depender do Last.fm.</span></h1>
                    <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">O ListenBrainz oferece dados públicos de escuta e uma API gratuita. Informe somente seu username: não pedimos senha, token nem acesso à sua conta.</p>
                    <div className="mt-8 grid gap-3 sm:grid-cols-3">
                      {[["1", "Encontre", "Confira seu perfil público"], ["2", "Confirme", "Veja uma prévia antes de salvar"], ["3", "Importe", "Comece o histórico em lotes"]].map(([step, title, copy]) => <div key={step} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4"><span className="font-stat text-xs text-[var(--text-accent)]">{step}</span><p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{title}</p><p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{copy}</p></div>)}
                    </div>
                    {connectedSource && <div className="mt-7 flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-emerald-300"><CheckCircle2 size={18} /><span>Fonte conectada: <strong>{connectedSource.username}</strong>. Você pode adicionar outra fonte abaixo.</span></div>}
                  </section>

                  <section className="rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
                    <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]"><Waves size={18} /></span><div><h2 className="text-lg font-semibold">Seu perfil ListenBrainz</h2><p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">Use o username público da sua conta.</p></div></div>
                    <form onSubmit={previewProfile} className="mt-7">
                      <label htmlFor="listenbrainz-modal-username" className="text-sm font-semibold text-[var(--text-primary)]">Username público</label>
                      <div className="mt-2 flex flex-col gap-3 sm:flex-row"><input id="listenbrainz-modal-username" autoFocus value={username} onChange={(event) => setUsername(event.target.value)} placeholder="seu-username" maxLength={64} required className="h-12 min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 text-sm outline-none transition focus:border-[var(--border-accent)] focus:ring-2 focus:ring-violet-500/20" /><button disabled={loading || !username.trim()} className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{loading ? <Loader2 size={16} className="animate-spin" /> : <>Ver prévia <ArrowRight size={16} /></>}</button></div>
                    </form>
                    <p className="mt-3 flex gap-2 text-xs leading-relaxed text-[var(--text-tertiary)]"><ShieldCheck size={15} className="shrink-0 text-emerald-400" />A prévia acontece antes de qualquer dado ser salvo.</p>

                    {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-sm leading-relaxed text-red-300">{error}</p>}
                    {preview && <div className="mt-5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4"><p className="flex items-center gap-2 text-sm font-semibold text-emerald-300"><CheckCircle2 size={16} />Perfil encontrado: {preview.username}</p><div className="mt-4 grid grid-cols-2 gap-3"><p className="text-xs text-[var(--text-secondary)]"><strong className="block font-stat text-xl text-[var(--text-primary)]">{preview.totalListens.toLocaleString("pt-BR")}</strong>escutas catalogadas</p><p className="text-xs text-[var(--text-secondary)]"><strong className="block text-sm text-[var(--text-primary)]">{preview.lastListenAt ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(preview.lastListenAt)) : "—"}</strong>último dado</p></div>{preview.topArtists.length > 0 && <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">Mais ouvidos: {preview.topArtists.map((artist) => artist.name).join(", ")}.</p>}<button type="button" onClick={() => void connectProfile()} disabled={saving} className="mt-5 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-50">{saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}{saving ? "Salvando e iniciando importação..." : "Conectar e iniciar importação"}</button></div>}
                    <a href="https://listenbrainz.org" target="_blank" rel="noreferrer" className="mt-6 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text-accent)] hover:text-violet-300">Criar uma conta gratuita no ListenBrainz <ExternalLink size={12} /></a>
                  </section>
                </main>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
