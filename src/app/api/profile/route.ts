import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { ApiResult, ProfileData } from "@/types";

export const runtime = "nodejs";

function serializeProfile(user: {
  name: string | null;
  email: string | null;
  image: string | null;
  profileNameSetAt: Date | null;
  listenBrainzSources: Array<{
    username: string;
    historyImportedCount: number;
    totalListensEstimate: number | null;
    lastImportedAt: Date | null;
    historyImportComplete: boolean;
  }>;
  _count: { listenBrainzListens: number };
} | null): ProfileData {
  const source = user?.listenBrainzSources[0] ?? null;
  return {
    name: user?.name ?? null,
    email: user?.email ?? null,
    image: user?.image ?? null,
    profileNameCompleted: Boolean(user?.profileNameSetAt),
    importedListens: user?._count.listenBrainzListens ?? 0,
    source: source ? {
      username: source.username,
      importedCount: source.historyImportedCount,
      totalEstimate: source.totalListensEstimate,
      lastImportedAt: source.lastImportedAt?.toISOString() ?? null,
      importComplete: source.historyImportComplete,
    } : null,
  };
}

function normalizeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 40 || /[\u0000-\u001F\u007F]/.test(name)) return null;
  return name;
}

export async function GET(): Promise<NextResponse<ApiResult<ProfileData>>> {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        name: true, email: true, image: true, profileNameSetAt: true,
        listenBrainzSources: {
          orderBy: { lastImportedAt: "desc" }, take: 1,
          select: { username: true, historyImportedCount: true, totalListensEstimate: true, lastImportedAt: true, historyImportComplete: true },
        },
        _count: { select: { listenBrainzListens: true } },
      },
    });
    return NextResponse.json({
      ok: true,
      data: serializeProfile(user),
    });
  } catch (error) {
    console.error("[GET /api/profile]", error);
    return NextResponse.json(
      { ok: false, error: "Não foi possível acessar seu perfil. Atualize o banco de dados e tente novamente." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse<ApiResult<ProfileData>>> {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null) as { name?: unknown } | null;
  const name = normalizeName(body?.name);
  if (!name) {
    return NextResponse.json({ ok: false, error: "Use um nome entre 2 e 40 caracteres." }, { status: 400 });
  }

  try {
    // Uma sessão JWT pode sobreviver a uma restauração ou troca de banco.
    // Nesse caso, o token ainda é válido, mas o registro User correspondente
    // pode não existir mais. Upsert recupera esse estado sem bloquear a
    // primeira definição de nome.
    const user = await prisma.user.upsert({
      where: { id: session.user.id },
      create: {
        id: session.user.id,
        name,
        onboardingCompletedAt: new Date(),
        profileNameSetAt: new Date(),
      },
      update: { name, profileNameSetAt: new Date() },
      select: {
        name: true, email: true, image: true, profileNameSetAt: true,
        listenBrainzSources: {
          orderBy: { lastImportedAt: "desc" }, take: 1,
          select: { username: true, historyImportedCount: true, totalListensEstimate: true, lastImportedAt: true, historyImportComplete: true },
        },
        _count: { select: { listenBrainzListens: true } },
      },
    });
    return NextResponse.json({ ok: true, data: serializeProfile(user) });
  } catch (error) {
    console.error("[POST /api/profile]", error);
    return NextResponse.json(
      { ok: false, error: "Não foi possível salvar seu nome. Atualize o banco de dados e tente novamente." },
      { status: 503 },
    );
  }
}
