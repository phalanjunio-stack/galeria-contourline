import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { auth, getAccessTokenFromEnv } from "@/auth";

// Cache em memória do servidor (sobrevive entre requests, reseta no restart).
// Só guarda imagens já reduzidas — nunca o original de dezenas de MB.
const cache = new Map<string, { data: ArrayBuffer; type: string; ts: number }>();
const TTL          = 1000 * 60 * 60 * 6;  // 6 horas  — miniaturas
const TTL_ORIGINAL = 1000 * 60 * 60 * 24; // 24 horas — arquivos originais
const MAX_ITENS    = 1500;

function guardar(chave: string, data: ArrayBuffer, type: string) {
  if (cache.size >= MAX_ITENS) {
    const velho = cache.keys().next().value;
    if (velho) cache.delete(velho);
  }
  cache.set(chave, { data, type, ts: Date.now() });
}

// Quando o servidor de miniaturas do Drive falha, pula ele por um tempo
// (evita uma ida e volta perdida em cada foto).
let pularMiniDriveAte = 0;
// thumbnailLink de cada arquivo (vale algumas horas no Google): evita perguntar de novo
// quando a mesma foto é pedida em outro tamanho.
const links = new Map<string, { link: string; ts: number }>();
const TTL_LINK = 1000 * 60 * 60;
// Pedidos iguais ao mesmo tempo esperam o mesmo trabalho.
const emAndamento = new Map<string, Promise<{ data: ArrayBuffer; type: string } | NextResponse>>();
const TAMANHOS = [120, 160, 200, 300, 400, 500, 600, 800, 1000, 1200, 1600, 2000, 2400];

/** Já tem essa foto no cache num tamanho maior? Então só reduz aqui (milissegundos). */
function maiorNoCache(id: string, largura: number) {
  for (const t of TAMANHOS) {
    if (t <= largura) continue;
    const c = cache.get(`${id}_${t}`);
    if (c && Date.now() - c.ts < TTL) return c;
  }
  return null;
}

function paraArrayBuffer(b: Buffer): ArrayBuffer {
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

// Reduz uma imagem para a largura pedida (corrige a rotação do celular pelo EXIF)
async function reduzir(data: ArrayBuffer, largura: number): Promise<ArrayBuffer> {
  const out = await sharp(Buffer.from(data), { failOn: "none" })
    .rotate()
    .resize({ width: largura, height: largura, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
  return paraArrayBuffer(out);
}

// GET /api/thumb?id=FILE_ID&sz=400
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const sz = req.nextUrl.searchParams.get("sz") ?? "400";
  if (!id) return new NextResponse("id obrigatório", { status: 400 });

  const original = sz === "original";
  const largura = original ? 0 : Math.min(2400, Math.max(64, parseInt(sz, 10) || 400));
  const cacheKey = `${id}_${original ? "original" : largura}`;
  const ttlAtivo = original ? TTL_ORIGINAL : TTL;
  const cacheHeader = original ? "public, max-age=86400" : "public, max-age=604800, stale-while-revalidate=86400";

  // Serve do cache se ainda válido
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < ttlAtivo) {
    return new NextResponse(cached.data, {
      headers: { "Content-Type": cached.type, "Cache-Control": cacheHeader, "X-Cache": "HIT" },
    });
  }

  const pendente = emAndamento.get(cacheKey);
  if (pendente) {
    const r = await pendente;
    if (r instanceof NextResponse) return r;
    return new NextResponse(r.data, { headers: { "Content-Type": r.type, "Cache-Control": cacheHeader, "X-Cache": "SHARED" } });
  }
  const trabalho = buscar(id, original, largura, cacheKey);
  emAndamento.set(cacheKey, trabalho);
  try {
    const r = await trabalho;
    if (r instanceof NextResponse) return r;
    return new NextResponse(r.data, { headers: { "Content-Type": r.type, "Cache-Control": cacheHeader, "X-Cache": "MISS" } });
  } finally {
    emAndamento.delete(cacheKey);
  }
}

async function buscar(id: string, original: boolean, largura: number, cacheKey: string): Promise<{ data: ArrayBuffer; type: string } | NextResponse> {
  if (!original) {
    const maior = maiorNoCache(id, largura);
    if (maior) {
      try {
        const data = await reduzir(maior.data, largura);
        guardar(cacheKey, data, "image/jpeg");
        return { data, type: "image/jpeg" };
      } catch { /* segue o caminho normal */ }
    }
  }

  const session = await auth();
  // Service account primeiro — sempre fresco; OAuth expira em 1 hora
  const accessToken = (await getAccessTokenFromEnv()) ?? session?.accessToken;
  if (!accessToken) return new NextResponse("Sem token de acesso", { status: 401 });
  const headers = { Authorization: `Bearer ${accessToken}` };

  try {
    let data: ArrayBuffer | null = null;
    let type = "image/jpeg";

    if (!original) {
      // 1) Servidor de miniaturas do Drive (rápido, mas nem sempre tem a miniatura pronta)
      if (Date.now() >= pularMiniDriveAte) {
        const thumbRes = await fetch(`https://drive.google.com/thumbnail?id=${id}&sz=w${largura}`, { headers });
        const ct = thumbRes.headers.get("content-type") ?? "";
        // Drive ocasionalmente retorna 200 + text/html (página de erro). Só aceita imagem real.
        if (thumbRes.ok && ct.startsWith("image/")) {
          data = await thumbRes.arrayBuffer();
          type = ct;
        } else {
          pularMiniDriveAte = Date.now() + 15 * 60_000;
        }
      }

      // 2) thumbnailLink do arquivo, no tamanho pedido
      if (!data) {
        let link: string | undefined;
        const guardado = links.get(id);
        if (guardado && Date.now() - guardado.ts < TTL_LINK) link = guardado.link;
        else {
          const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=thumbnailLink&supportsAllDrives=true`, { headers });
          link = meta.ok ? ((await meta.json()) as { thumbnailLink?: string }).thumbnailLink : undefined;
          if (link) {
            if (links.size > 5000) links.clear();
            links.set(id, { link, ts: Date.now() });
          }
        }
        if (link) {
          const r = await fetch(link.replace(/=s\d+[^/]*$/, `=s${largura}`), { headers });
          const ct2 = r.headers.get("content-type") ?? "";
          if (r.ok && ct2.startsWith("image/")) {
            data = await r.arrayBuffer();
            type = ct2;
          }
        }
      }
    }

    // 3) Último caso: arquivo completo (também usado p/ sz=original).
    //    Para miniatura, reduz aqui no servidor — nunca manda dezenas de MB para o navegador.
    if (!data) {
      const fullRes = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers });
      if (!fullRes.ok) return new NextResponse("Erro ao buscar imagem", { status: fullRes.status });
      data = await fullRes.arrayBuffer();
      type = fullRes.headers.get("content-type") ?? "image/jpeg";
      if (!original) {
        try {
          data = await reduzir(data, largura);
          type = "image/jpeg";
        } catch { /* formato que o sharp não lê: entrega como veio */ }
      }
    }

    // Segurança extra: miniatura que veio grande demais também é reduzida
    if (!original && data.byteLength > largura * largura * 0.5 + 200_000) {
      try { data = await reduzir(data, largura); type = "image/jpeg"; } catch { /* mantém */ }
    }

    if (!original || data.byteLength < 8_000_000) guardar(cacheKey, data, type);

    return { data, type };
  } catch {
    return new NextResponse("Erro interno", { status: 500 });
  }
}
