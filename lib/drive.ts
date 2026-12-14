// Integração com Google Drive API
// As fotos ficam no Drive. Os JSONs ocultos (_evento.json, _rostos.json, _usuarios.json)
// ficam na mesma pasta, marcados como ocultos (nome começa com _).

const DRIVE_API = "https://www.googleapis.com/drive/v3";

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  thumbnailLink?: string;
  webContentLink?: string;
  createdTime?: string;
  size?: string;
}

export interface EventoMetadata {
  nome: string;
  data: string;
  status: "aberto" | "privado" | "encerrado";
  reconhecimento_facial: boolean;
  download_liberado: boolean;
  acesso: "publico" | "privado" | "link";
  token_convidado?: string;
  total_fotos: number;
  descricao?: string;
}

// Busca todos os arquivos de uma pasta do Drive
export async function listarFotosPasta(
  folderId: string,
  accessToken: string
): Promise<DriveFile[]> {
  const params = new URLSearchParams({
    q: `'${folderId}' in parents and mimeType contains 'image/' and not name contains '_' and trashed = false`,
    fields: "files(id,name,mimeType,thumbnailLink,webContentLink,createdTime,size)",
    pageSize: "1000",
    orderBy: "createdTime desc",
  });

  const res = await fetch(`${DRIVE_API}/files?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) throw new Error(`Drive API error: ${res.status}`);
  const data = await res.json();
  return data.files ?? [];
}

// Lê um arquivo JSON oculto da pasta (ex: _evento.json)
export async function lerArquivoOculto<T>(
  folderId: string,
  fileName: string,
  accessToken: string
): Promise<T | null> {
  const params = new URLSearchParams({
    q: `'${folderId}' in parents and name = '${fileName}' and trashed = false`,
    fields: "files(id,name)",
  });

  const searchRes = await fetch(`${DRIVE_API}/files?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const searchData = await searchRes.json();
  if (!searchData.files?.length) return null;

  const fileId = searchData.files[0].id;
  const contentRes = await fetch(`${DRIVE_API}/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!contentRes.ok) return null;
  return contentRes.json() as Promise<T>;
}

// Salva/atualiza um arquivo JSON oculto na pasta
export async function salvarArquivoOculto(
  folderId: string,
  fileName: string,
  data: unknown,
  accessToken: string
): Promise<void> {
  // Verifica se já existe
  const params = new URLSearchParams({
    q: `'${folderId}' in parents and name = '${fileName}' and trashed = false`,
    fields: "files(id)",
  });

  const searchRes = await fetch(`${DRIVE_API}/files?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!searchRes.ok) {
    throw new Error(`Drive API error: ${searchRes.status}`);
  }
  const searchData = await searchRes.json();
  const existingId = searchData.files?.[0]?.id;

  const content = JSON.stringify(data, null, 2);
  const blob = new Blob([content], { type: "application/json" });

  async function criarNovo() {
    const meta = JSON.stringify({ name: fileName, parents: [folderId] });
    const formData = new FormData();
    formData.append("metadata", new Blob([meta], { type: "application/json" }));
    formData.append("file", blob);

    const createRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    });
    if (!createRes.ok) {
      const detail = await createRes.text().catch(() => "");
      throw new Error(`Drive create error: ${createRes.status} ${detail.slice(0, 200)}`);
    }
  }

  if (existingId) {
    // Atualiza
    const updateRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: content,
    });
    if (!updateRes.ok) {
      // 404/410 → arquivo sumiu entre search e PATCH (deletado por outra aba, caiu na lixeira, etc.)
      // 403 → perdemos permissão no arquivo (foi gravado por conta diferente). Fallback: cria novo.
      if (updateRes.status === 404 || updateRes.status === 410 || updateRes.status === 403) {
        console.warn(`[drive] PATCH ${fileName} → ${updateRes.status}, criando novo arquivo`);
        await criarNovo();
        return;
      }
      const detail = await updateRes.text().catch(() => "");
      throw new Error(`Drive upload error: ${updateRes.status} ${detail.slice(0, 200)}`);
    }
  } else {
    await criarNovo();
  }
}

// Deleta (move pra lixeira) um arquivo oculto, se existir
export async function deletarArquivoOculto(
  folderId: string,
  fileName: string,
  accessToken: string,
): Promise<boolean> {
  const params = new URLSearchParams({
    q: `'${folderId}' in parents and name = '${fileName}' and trashed = false`,
    fields: "files(id)",
  });
  const searchRes = await fetch(`${DRIVE_API}/files?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await searchRes.json();
  const id = data.files?.[0]?.id;
  if (!id) return false;
  // Move pra lixeira (recuperável). Use ?deletePermanent=true se quiser permanente.
  const delRes = await fetch(`${DRIVE_API}/files/${id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
  return delRes.ok;
}

// Gera URL de thumbnail do Drive (serve pelo CDN do Google, bem rápido)
export function thumbnailUrl(fileId: string, width = 400): string {
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}`;
}

// Gera URL de download direto
export function downloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${fileId}`;
}

// ─── Pastas e arquivos (usado pela Área RH) ───────────────────────────────────

export interface DrivePasta { id: string; name: string; }

/** Subpastas diretas de uma pasta. */
export async function listarSubpastas(folderId: string, accessToken: string): Promise<DrivePasta[]> {
  const params = new URLSearchParams({
    q: `'${folderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: "files(id,name)",
    pageSize: "1000",
  });
  const res = await fetch(`${DRIVE_API}/files?${params}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`Drive API error: ${res.status}`);
  return (await res.json()).files ?? [];
}

/** Todas as imagens de uma pasta (com paginação), sem filtrar nomes. */
export async function listarImagens(folderId: string, accessToken: string): Promise<{ id: string; name: string; appProperties?: Record<string, string> }[]> {
  const todas: { id: string; name: string; appProperties?: Record<string, string> }[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and mimeType contains 'image/' and trashed = false and not name contains '_banner_'`,
      fields: "nextPageToken, files(id,name,appProperties)",
      pageSize: "1000",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const res = await fetch(`${DRIVE_API}/files?${params}`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) throw new Error(`Drive API error: ${res.status}`);
    const data = await res.json();
    todas.push(...(data.files ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return todas;
}

/** Pais de um arquivo/pasta (pra conferir se está dentro da área certa). */
export async function paisDoArquivo(fileId: string, accessToken: string): Promise<string[]> {
  const res = await fetch(`${DRIVE_API}/files/${fileId}?fields=parents`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return [];
  return (await res.json()).parents ?? [];
}

export async function criarPasta(nome: string, parentId: string, accessToken: string): Promise<DrivePasta> {
  const res = await fetch(`${DRIVE_API}/files?fields=id,name`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: nome, mimeType: "application/vnd.google-apps.folder", parents: [parentId] }),
  });
  if (!res.ok) throw new Error(`Drive create folder error: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

/** Envia um arquivo binário pra uma pasta. Devolve id e nome. */
export async function enviarArquivo(
  folderId: string, nome: string, mimeType: string, conteudo: ArrayBuffer, accessToken: string,
): Promise<{ id: string; name: string }> {
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify({ name: nome, parents: [folderId] })], { type: "application/json" }));
  form.append("file", new Blob([conteudo], { type: mimeType }));
  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Drive upload error: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export async function renomearArquivo(fileId: string, nome: string, accessToken: string): Promise<void> {
  const res = await fetch(`${DRIVE_API}/files/${fileId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: nome }),
  });
  if (!res.ok) throw new Error(`Drive rename error: ${res.status}`);
}

/** Grava propriedades do app no arquivo (ex.: aniversário do funcionário). Valor null apaga. */
export async function definirPropriedades(fileId: string, props: Record<string, string | null>, accessToken: string): Promise<void> {
  const res = await fetch(`${DRIVE_API}/files/${fileId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ appProperties: props }),
  });
  if (!res.ok) throw new Error(`Drive appProperties error: ${res.status}`);
}

/** Move um arquivo de uma pasta para outra. */
export async function moverArquivo(fileId: string, de: string, para: string, accessToken: string): Promise<void> {
  const res = await fetch(`${DRIVE_API}/files/${fileId}?addParents=${para}&removeParents=${de}&fields=id`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(`Drive move error: ${res.status}`);
}

/** Move pra lixeira do Drive (dá pra recuperar por 30 dias). */
export async function moverParaLixeira(fileId: string, accessToken: string): Promise<void> {
  const res = await fetch(`${DRIVE_API}/files/${fileId}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
  if (!res.ok) throw new Error(`Drive trash error: ${res.status}`);
}
