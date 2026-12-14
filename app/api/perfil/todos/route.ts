import { NextResponse } from "next/server";
import { auth, getAccessTokenFromEnv } from "@/auth";
import { lerArquivoOculto } from "@/lib/drive";
import type { PerfilUsuario } from "@/app/api/perfil/route";
import fs from "fs";
import path from "path";
import { lerPerfis as lerPerfisStore } from "@/lib/perfis-store";

const ROOT_FOLDER = process.env.DRIVE_ROOT_FOLDER_ID!;
const PERFIS_PATH = path.join(process.cwd(), "data", "perfis.json");

async function lerTodosPerfis(): Promise<PerfilUsuario[]> {
  return lerPerfisStore();
}

/**
 * GET /api/perfil/todos
 * Retorna todos os perfis com descriptor (para reconhecimento facial em lote).
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }
  const perfis = await lerTodosPerfis();

  const resultado = perfis
    .filter((p) =>
      (Array.isArray(p.descriptors) && p.descriptors.length > 0) ||
      (Array.isArray(p.descriptor) && p.descriptor.length > 0)
    )
    .map(({ email, nome, descriptor, descriptors, notificar_site, foto_rastreio }) => ({
      email,
      nome,
      descriptor: descriptor ?? descriptors?.[0],
      descriptors: descriptors?.length ? descriptors : descriptor ? [descriptor] : [],
      notificar_site,
      thumb: foto_rastreio ?? null,
    }));

  return NextResponse.json(resultado);
}
