import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { ApiResult } from "@/types";

export const runtime = "nodejs";

type ProfilePayload = {
  name: string | null;
  profileNameCompleted: boolean;
};

function normalizeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 40 || /[\u0000-\u001F\u007F]/.test(name)) return null;
  return name;
}

export async function GET(): Promise<NextResponse<ApiResult<ProfilePayload>>> {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, profileNameSetAt: true },
    });
    return NextResponse.json({
      ok: true,
      data: { name: user?.name ?? null, profileNameCompleted: Boolean(user?.profileNameSetAt) },
    });
  } catch (error) {
    console.error("[GET /api/profile]", error);
    return NextResponse.json(
      { ok: false, error: "Não foi possível acessar seu perfil. Atualize o banco de dados e tente novamente." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse<ApiResult<ProfilePayload>>> {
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
      select: { name: true, profileNameSetAt: true },
    });
    return NextResponse.json({ ok: true, data: { name: user.name, profileNameCompleted: Boolean(user.profileNameSetAt) } });
  } catch (error) {
    console.error("[POST /api/profile]", error);
    return NextResponse.json(
      { ok: false, error: "Não foi possível salvar seu nome. Atualize o banco de dados e tente novamente." },
      { status: 503 },
    );
  }
}
