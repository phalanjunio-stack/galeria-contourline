import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { auth } from "@/auth";
import { lerEventosLocal } from "@/lib/eventos-cache";
import { lerPerfis as lerPerfisStore } from "@/lib/perfis-store";

/** Diagnóstico: por que um visitante não encontra as próprias fotos.
 *  Lê o que a indexação já gravou em data/descritores/{folderId}/ e cruza
 *  com os perfis cadastrados. Só leitura — não dispara nada. */

const DESCRITORES = path.join(process.cwd(), "data", "descritores");
const PERFIS = path.join(process.cwd(), "data", "perfis.json");

export interface CoberturaEvento {
  id: string;
  nome: string;
  data: string;
  status: string;
  reconhecimentoFacial: boolean;
  indexado: boolean;
  processadoEm: string | null;
  totalFotos: number;
  fotosIndexadas: number;
  fotosComRosto: number;
  fotosAtribuidas: number;
  rostosDetectados: number;
  pessoasDistintas: number;
  /** Clusters de uma foto só: rosto de passagem, ou detecção ruim. */
  pessoasUmaFoto: number;
  usuariosEncontrados: number;
  /** Fotos com rosto que ninguém reclamou. O número que importa. */
  fotosSemDono: number;
}

export interface CoberturaPerfil {
  email: string;
  nome: string;
  selfies: number;
  criadoEm: string | null;
  totalFotos: number;
  /** Nome dos eventos em que esse perfil tem pelo menos uma foto. */
  eventos: string[];
}

interface ResultadoMatches {
  eventoId?: string;
  processadoEm?: string;
  totalFotos?: number;
  fotosComRosto?: number;
  usuarios?: { email?: string; nome?: string; fotosIds?: string[] }[];
}

interface ArquivoPessoas {
  clusters?: { fotos?: string[]; rostosDetectados?: number }[];
}

interface FotoDescritores {
  rostos?: unknown[];
}

interface Perfil {
  email?: string;
  nome?: string;
  criado_em?: string;
  descriptor?: unknown[];
  descriptors?: unknown[];
}

async function lerJson<T>(arquivo: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(arquivo, "utf-8")) as T;
  } catch {
    return null;
  }
}

/** Acha o arquivo cujo nome começa com o prefixo (o sufixo é o id do evento). */
function achar(arquivos: string[], prefixo: string) {
  return arquivos.find((nome) => nome.startsWith(prefixo)) ?? null;
}

function contarSelfies(perfil: Perfil) {
  if (Array.isArray(perfil.descriptors) && perfil.descriptors.length > 0) {
    return perfil.descriptors.length;
  }
  return Array.isArray(perfil.descriptor) && perfil.descriptor.length === 128 ? 1 : 0;
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }

  const eventos = lerEventosLocal();
  const perfis = (await lerPerfisStore().catch(() => [])) as unknown as Perfil[];

  // email -> { nome do evento -> nº de fotos }
  const porPerfil = new Map<string, Map<string, number>>();

  const cobertura: CoberturaEvento[] = await Promise.all(
    eventos.map(async (evento): Promise<CoberturaEvento> => {
      const base: CoberturaEvento = {
        id: evento.id,
        nome: evento.nome,
        data: evento.data,
        status: evento.status,
        reconhecimentoFacial: Boolean(evento.reconhecimento_facial),
        indexado: false,
        processadoEm: null,
        totalFotos: Number(evento.total_fotos) || 0,
        fotosIndexadas: 0,
        fotosComRosto: 0,
        fotosAtribuidas: 0,
        rostosDetectados: 0,
        pessoasDistintas: 0,
        pessoasUmaFoto: 0,
        usuariosEncontrados: 0,
        fotosSemDono: 0,
      };

      if (!evento.folder_id) return base;

      const pasta = path.join(DESCRITORES, evento.folder_id);
      let arquivos: string[];
      try {
        arquivos = await fs.readdir(pasta);
      } catch {
        return base; // pasta nunca criada = evento nunca indexado
      }

      const nomeDesc = achar(arquivos, "_desc_");
      const nomeMatches = achar(arquivos, "_matches_");
      const nomePessoas = achar(arquivos, "_pessoas_");

      const [desc, matches, pessoas] = await Promise.all([
        nomeDesc ? lerJson<FotoDescritores[]>(path.join(pasta, nomeDesc)) : null,
        nomeMatches ? lerJson<ResultadoMatches>(path.join(pasta, nomeMatches)) : null,
        nomePessoas ? lerJson<ArquivoPessoas>(path.join(pasta, nomePessoas)) : null,
      ]);

      const fotos = Array.isArray(desc) ? desc : [];
      const comRosto = fotos.filter((foto) => (foto.rostos?.length ?? 0) > 0);
      const rostos = fotos.reduce((soma, foto) => soma + (foto.rostos?.length ?? 0), 0);

      const atribuidas = new Set<string>();
      for (const usuario of matches?.usuarios ?? []) {
        const ids = usuario.fotosIds ?? [];
        ids.forEach((id) => atribuidas.add(id));

        const chave = usuario.email ?? usuario.nome ?? "";
        if (!chave) continue;
        const mapa = porPerfil.get(chave) ?? new Map<string, number>();
        mapa.set(evento.nome, ids.length);
        porPerfil.set(chave, mapa);
      }

      const clusters = pessoas?.clusters ?? [];

      return {
        ...base,
        indexado: fotos.length > 0,
        processadoEm: matches?.processadoEm ?? null,
        fotosIndexadas: fotos.length,
        fotosComRosto: comRosto.length,
        fotosAtribuidas: atribuidas.size,
        rostosDetectados: rostos,
        pessoasDistintas: clusters.length,
        pessoasUmaFoto: clusters.filter((c) => (c.fotos?.length ?? 0) === 1).length,
        usuariosEncontrados: matches?.usuarios?.length ?? 0,
        fotosSemDono: Math.max(0, comRosto.length - atribuidas.size),
      };
    })
  );

  const perfisCobertura: CoberturaPerfil[] = perfis.map((perfil) => {
    const chave = perfil.email ?? perfil.nome ?? "";
    const mapa = porPerfil.get(chave) ?? porPerfil.get(perfil.nome ?? "") ?? new Map();
    const eventosDoPerfil = [...mapa.entries()].filter(([, n]) => n > 0);

    return {
      email: perfil.email ?? "",
      nome: perfil.nome ?? "(sem nome)",
      selfies: contarSelfies(perfil),
      criadoEm: perfil.criado_em ?? null,
      totalFotos: eventosDoPerfil.reduce((soma, [, n]) => soma + n, 0),
      eventos: eventosDoPerfil.map(([nome]) => nome),
    };
  });

  perfisCobertura.sort((a, b) => a.totalFotos - b.totalFotos);

  const indexados = cobertura.filter((e) => e.indexado);
  const comRosto = indexados.reduce((s, e) => s + e.fotosComRosto, 0);
  const atribuidas = indexados.reduce((s, e) => s + e.fotosAtribuidas, 0);

  return NextResponse.json({
    eventos: cobertura,
    perfis: perfisCobertura,
    resumo: {
      eventosTotal: cobertura.length,
      eventosIndexados: indexados.length,
      eventosPendentes: cobertura.filter((e) => e.reconhecimentoFacial && !e.indexado).length,
      perfisTotal: perfisCobertura.length,
      perfisSemFoto: perfisCobertura.filter((p) => p.totalFotos === 0).length,
      perfisSemSelfie: perfisCobertura.filter((p) => p.selfies === 0).length,
      fotosComRosto: comRosto,
      fotosAtribuidas: atribuidas,
      fotosSemDono: Math.max(0, comRosto - atribuidas),
      pctCobertura: comRosto > 0 ? Math.round((atribuidas / comRosto) * 100) : 0,
    },
  });
}
