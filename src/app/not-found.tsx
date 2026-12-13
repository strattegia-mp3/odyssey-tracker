import Link from "next/link";

export default function NotFound() { return <main className="grid min-h-dvh place-items-center bg-[var(--bg-base)] px-6 text-center"><div><p className="font-stat text-sm text-[var(--text-accent)]">404</p><h1 className="mt-3 text-4xl font-bold">Esta faixa não existe.</h1><p className="mt-3 text-[var(--text-secondary)]">Volte para o início e encontre sua próxima descoberta.</p><Link href="/" className="mt-7 inline-flex rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-sm font-semibold text-white">Ir para o início</Link></div></main>; }
