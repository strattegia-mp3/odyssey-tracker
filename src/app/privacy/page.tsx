import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacidade",
  description: "Como o Odyssey Tracker trata os seus dados musicais.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-dvh bg-[var(--bg-base)] px-5 py-8 sm:px-8">
      <article className="mx-auto max-w-3xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <ArrowLeft size={16} /> Voltar ao início
        </Link>
        <header className="mt-14">
          <ShieldCheck className="text-emerald-400" size={28} />
          <h1 className="mt-4 font-display text-4xl font-bold sm:text-5xl">Privacidade sem ruído.</h1>
          <p className="mt-4 text-sm text-[var(--text-secondary)]">Última atualização: 13 de dezembro de 2026.</p>
        </header>
        <div className="mt-10 space-y-8 text-sm leading-relaxed text-[var(--text-secondary)]">
          <section><h2 className="font-body text-lg font-semibold text-[var(--text-primary)]">O que armazenamos</h2><p className="mt-2">Armazenamos a conta usada para acesso, o username público conectado do ListenBrainz e as escutas importadas necessárias para construir as métricas. Quando você usa Spotify ou Last.fm, os dados dessas integrações são usados somente para as funcionalidades escolhidas por você.</p></section>
          <section><h2 className="font-body text-lg font-semibold text-[var(--text-primary)]">O que não fazemos</h2><p className="mt-2">Não controlamos reprodução, não alteramos playlists e não vendemos seu histórico musical. O username do ListenBrainz é público; ainda assim, ele só é associado ao seu dashboard após sua confirmação.</p></section>
          <section><h2 className="font-body text-lg font-semibold text-[var(--text-primary)]">E-mail e sessão</h2><p className="mt-2">O login por magic link usa seu e-mail exclusivamente para enviar o link de acesso. O token expira e não é armazenado como senha. Sessões usam cookies seguros do provedor de autenticação.</p></section>
          <section><h2 className="font-body text-lg font-semibold text-[var(--text-primary)]">Serviços de terceiros</h2><p className="mt-2">ListenBrainz, Spotify, Last.fm, Vercel Analytics e o provedor de e-mail podem processar dados conforme suas próprias políticas. Analytics só é usado para métricas técnicas agregadas do site.</p></section>
          <section><h2 className="font-body text-lg font-semibold text-[var(--text-primary)]">Seus controles</h2><p className="mt-2">Você pode desconectar fontes e solicitar remoção dos dados associados à sua conta ao responsável pelo projeto. Antes de publicar, substitua este texto pelo seu canal de contato oficial.</p></section>
        </div>
      </article>
    </main>
  );
}
