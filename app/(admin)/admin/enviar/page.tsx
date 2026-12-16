"use client";

// Enviar fotos pelo sistema: escolhe o evento, solta as fotos e o sistema
// separa por dia (data da câmera) ou manda para uma pasta escolhida.
// Ao terminar, dispara o reconhecimento de rosto do evento.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Upload, Loader2, Check, AlertTriangle, CalendarDays, FolderOpen, FolderPlus, X, ScanFace, ExternalLink, RotateCcw } from "lucide-react";
import { dataDaFoto } from "@/lib/data-da-foto";

interface Pasta { folder_id: string; titulo: string; data?: string }
interface Evento { id: string; nome: string; data: string; data_fim?: string; auto: boolean; pastas: Pasta[] }
type Modo = "dia" | "pasta" | "nova";
type Estado = "fila" | "enviando" | "ok" | "erro";
interface Item { key: string; file: File; data: string; daCamera: boolean; estado: Estado; enviado: number; erro?: string }

const SIMULTANEOS = 3;
const dataBR = (iso: string) => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };
const mb = (b: number) => (b / 1024 / 1024).toFixed(b > 100 * 1024 * 1024 ? 0 : 1) + " MB";

async function json<T>(r: Response): Promise<T> {
  const j = await r.json().catch(() => ({ error: `Erro ${r.status}` }));
  if (!r.ok || (j as { error?: string }).error) throw new Error((j as { error?: string }).error ?? `Erro ${r.status}`);
  return j as T;
}

export default function EnviarFotosPage() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [parte, setParte] = useState(8 * 1024 * 1024);
  const [max, setMax] = useState(200 * 1024 * 1024);
  const [eventoId, setEventoId] = useState("");
  const [modo, setModo] = useState<Modo>("dia");
  const [pastaId, setPastaId] = useState("");
  const [novaNome, setNovaNome] = useState("");
  const [itens, setItens] = useState<Item[]>([]);
  const [lendo, setLendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [fim, setFim] = useState<{ ok: number; falhas: number; rostos: string } | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/admin/enviar").then((r) => json<{ eventos: Evento[]; parte: number; max: number }>(r))
      .then((j) => { setEventos(j.eventos); setParte(j.parte); setMax(j.max); })
      .catch((e) => setErro(e.message));
  }, []);

  // Não deixa fechar a aba no meio do envio
  useEffect(() => {
    if (!enviando) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [enviando]);

  const evento = eventos?.find((e) => e.id === eventoId) ?? null;
  const pendentes = itens.filter((i) => i.estado !== "ok");
  const totalBytes = itens.reduce((s, i) => s + i.file.size, 0);
  const enviadoBytes = itens.reduce((s, i) => s + (i.estado === "ok" ? i.file.size : i.enviado), 0);
  const porDia = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of itens) m.set(i.data, (m.get(i.data) ?? 0) + 1);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [itens]);
  const semCamera = itens.filter((i) => !i.daCamera).length;

  function escolherEvento(id: string) {
    setEventoId(id); setFim(null); setAviso(""); setErro("");
    const ev = eventos?.find((e) => e.id === id);
    setPastaId(ev?.pastas[0]?.folder_id ?? "");
    if (ev?.auto && modo === "nova") setModo("dia");
  }

  async function adicionar(lista: FileList | File[]) {
    const arquivos = [...lista].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
    const grandes = arquivos.filter((f) => f.size > max);
    if (grandes.length) setErro(`${grandes.length} arquivo(s) passam de ${mb(max)} e ficaram de fora.`);
    const validos = arquivos.filter((f) => f.size <= max);
    if (!validos.length) return;
    setLendo(true); setFim(null);
    const novos: Item[] = [];
    for (const f of validos) {
      const key = `${f.name}-${f.size}-${f.lastModified}`;
      if (itens.some((i) => i.key === key) || novos.some((i) => i.key === key)) continue;
      const { data, daCamera } = await dataDaFoto(f);
      novos.push({ key, file: f, data, daCamera, estado: "fila", enviado: 0 });
    }
    setItens((atual) => [...atual, ...novos]);
    setLendo(false);
  }

  function atualizar(key: string, mud: Partial<Item>) {
    setItens((l) => l.map((i) => (i.key === key ? { ...i, ...mud } : i)));
  }

  async function enviarUm(item: Item, folderId: string) {
    const f = item.file;
    const mime = f.type || "image/jpeg";
    atualizar(item.key, { estado: "enviando", enviado: 0, erro: undefined });
    const { uploadId } = await json<{ uploadId: string }>(await fetch("/api/admin/enviar", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "iniciar", folderId, nome: f.name, mime, tamanho: f.size }),
    }));
    let inicio = 0;
    while (inicio < f.size) {
      const pedaco = f.slice(inicio, Math.min(inicio + parte, f.size));
      let r: { fim: boolean; proximo?: number } | null = null;
      for (let tentativa = 0; tentativa < 3 && !r; tentativa++) {
        try {
          r = await json(await fetch(`/api/admin/enviar?u=${uploadId}&inicio=${inicio}`, { method: "PUT", body: pedaco }));
        } catch (e) {
          if (tentativa === 2) throw e;
          await new Promise((ok) => setTimeout(ok, 1500 * (tentativa + 1)));
        }
      }
      if (r!.fim) break;
      inicio = r!.proximo ?? inicio + pedaco.size;
      atualizar(item.key, { enviado: inicio });
    }
    atualizar(item.key, { estado: "ok", enviado: f.size });
  }

  async function enviar() {
    if (!evento || !pendentes.length) return;
    setErro(""); setAviso(""); setFim(null); setEnviando(true);
    try {
      const alvo = modo === "dia"
        ? { modo, datas: [...new Set(pendentes.map((i) => i.data))] }
        : modo === "pasta" ? { modo, folderId: pastaId }
        : { modo, nome: novaNome, data: porDia[0]?.[0] };
      const prep = await json<{ porData?: Record<string, string>; pasta?: string; todasPastas: string[]; aviso?: string }>(
        await fetch("/api/admin/enviar", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ acao: "preparar", eventoId: evento.id, alvo }),
        }),
      );
      if (prep.aviso) setAviso(prep.aviso);
      if (modo === "nova") { setModo("pasta"); setPastaId(prep.pasta ?? ""); setNovaNome(""); }

      const fila = [...pendentes];
      let ok = 0, falhas = 0;
      const trabalhador = async () => {
        for (let item = fila.shift(); item; item = fila.shift()) {
          const destino = prep.pasta ?? prep.porData?.[item.data];
          try {
            if (!destino) throw new Error("Sem pasta de destino");
            await enviarUm(item, destino);
            ok++;
          } catch (e) {
            falhas++;
            atualizar(item.key, { estado: "erro", erro: e instanceof Error ? e.message : String(e) });
          }
        }
      };
      await Promise.all(Array.from({ length: SIMULTANEOS }, trabalhador));

      // Reconhecimento de rosto do evento (todas as pastas dele)
      let rostos = "";
      if (ok > 0) {
        try {
          await json(await fetch("/api/indexar-remoto/iniciar", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ eventoId: evento.id, eventoNome: evento.nome, folderId: prep.todasPastas[0], folderIds: prep.todasPastas }),
          }));
          rostos = "Reconhecimento de rosto iniciado. Quem estiver nas fotos é avisado quando terminar.";
        } catch (e) {
          rostos = `Fotos enviadas, mas o reconhecimento de rosto não começou: ${e instanceof Error ? e.message : e}. Rode pelo Motor IA.`;
        }
        fetch("/api/admin/enviar", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ acao: "concluido", evento: evento.nome, eventoId: evento.id, total: ok }),
        }).catch(() => {});
        // Atualiza a lista de pastas (pode ter ganho dias/pastas novas)
        fetch("/api/admin/enviar").then((r) => json<{ eventos: Evento[] }>(r)).then((j) => setEventos(j.eventos)).catch(() => {});
      }
      setFim({ ok, falhas, rostos });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setEnviando(false);
    }
  }

  const podeEnviar = !!evento && pendentes.length > 0 && !enviando && !lendo &&
    (modo !== "pasta" || !!pastaId) && (modo !== "nova" || novaNome.trim().length >= 2);
  const pct = totalBytes ? Math.round((enviadoBytes / totalBytes) * 100) : 0;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0D2B4E]"><Upload size={22} className="text-[#2E7DD1]" /> Enviar fotos</h1>
        <p className="mt-0.5 text-sm text-gray-500">Envie as fotos do evento direto por aqui, sem abrir o Drive. O sistema coloca cada foto na pasta certa e, no fim, roda o reconhecimento de rosto.</p>
      </div>

      {erro && <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {erro}</p>}
      {!eventos && !erro && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={15} className="animate-spin" /> Carregando eventos…</p>}

      {eventos && (
        <section className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <label className="block">
            <span className="text-sm font-semibold text-[#0D2B4E]">1. Evento</span>
            <select value={eventoId} disabled={enviando} onChange={(e) => escolherEvento(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-[#0D2B4E] outline-none focus:border-[#2E7DD1]">
              <option value="">Escolha o evento…</option>
              {eventos.map((e) => <option key={e.id} value={e.id}>{e.nome} — {dataBR(e.data.slice(0, 10))}</option>)}
            </select>
          </label>

          {evento && (
            <div>
              <span className="text-sm font-semibold text-[#0D2B4E]">2. Onde colocar</span>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
                {([
                  ["dia", CalendarDays, "Separar por dia", "Pela data da câmera de cada foto"],
                  ["pasta", FolderOpen, "Pasta do evento", "Uma pasta que já existe"],
                  ["nova", FolderPlus, "Nova pasta", evento.auto ? "Este evento já separa por dia sozinho" : "Ex.: Palestra, Jantar"],
                ] as const).map(([m, Icon, titulo, desc]) => {
                  const off = enviando || (m === "nova" && evento.auto);
                  return (
                    <button key={m} type="button" disabled={off} onClick={() => setModo(m)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-40 ${modo === m ? "border-[#2E7DD1] bg-[#2E7DD1]/5" : "border-gray-200 hover:bg-gray-50"}`}>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-[#0D2B4E]"><Icon size={15} className="text-[#2E7DD1]" /> {titulo}</span>
                      <span className="mt-0.5 block text-xs text-gray-500">{desc}</span>
                    </button>
                  );
                })}
              </div>
              {modo === "pasta" && (
                <select value={pastaId} disabled={enviando} onChange={(e) => setPastaId(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2E7DD1]">
                  {evento.pastas.map((p) => <option key={p.folder_id} value={p.folder_id}>{p.titulo}{p.data ? ` — ${dataBR(p.data.slice(0, 10))}` : ""}</option>)}
                </select>
              )}
              {modo === "nova" && (
                <input value={novaNome} disabled={enviando} maxLength={80} onChange={(e) => setNovaNome(e.target.value)}
                  placeholder="Nome da pasta (aparece como um dia no evento)"
                  className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#2E7DD1]" />
              )}
            </div>
          )}

          {evento && (
            <div>
              <span className="text-sm font-semibold text-[#0D2B4E]">3. Fotos</span>
              <div
                onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
                onDragLeave={() => setArrastando(false)}
                onDrop={(e) => { e.preventDefault(); setArrastando(false); if (!enviando) adicionar(e.dataTransfer.files); }}
                onClick={() => !enviando && inputRef.current?.click()}
                className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors ${arrastando ? "border-[#2E7DD1] bg-[#2E7DD1]/5" : "border-gray-200 hover:bg-gray-50"}`}>
                {lendo ? <Loader2 size={26} className="animate-spin text-[#2E7DD1]" /> : <Upload size={26} className="text-[#2E7DD1]" />}
                <p className="text-sm font-semibold text-[#0D2B4E]">{lendo ? "Lendo as datas das fotos…" : "Arraste as fotos aqui ou clique para escolher"}</p>
                <p className="text-xs text-gray-500">JPG, PNG, HEIC · até {mb(max)} cada · pode mandar centenas de uma vez</p>
                <input ref={inputRef} type="file" accept="image/*,.heic,.heif" multiple hidden
                  onChange={(e) => { if (e.target.files) adicionar(e.target.files); e.target.value = ""; }} />
              </div>
            </div>
          )}

          {itens.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-[#0D2B4E]">{itens.length} fotos · {mb(totalBytes)}</span>
                {modo === "dia" && porDia.map(([d, n]) => (
                  <span key={d} className="rounded-full bg-[#2E7DD1]/10 px-2.5 py-0.5 text-xs font-medium text-[#2E7DD1]">{dataBR(d)}: {n}</span>
                ))}
                {!enviando && (
                  <button onClick={() => { setItens([]); setFim(null); }} className="ml-auto text-xs text-gray-500 hover:text-red-600">Limpar lista</button>
                )}
              </div>
              {modo === "dia" && semCamera > 0 && (
                <p className="text-xs text-amber-700">{semCamera} foto(s) sem data da câmera: usei a data do arquivo.</p>
              )}

              {(enviando || fim) && (
                <div>
                  <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-[#2E7DD1] transition-[width] duration-300" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">{pct}% · {mb(enviadoBytes)} de {mb(totalBytes)}{enviando ? " — não feche esta aba" : ""}</p>
                </div>
              )}

              <ul className="max-h-72 divide-y divide-gray-50 overflow-y-auto rounded-xl border border-gray-100 text-sm">
                {itens.map((i) => (
                  <li key={i.key} className="flex items-center gap-2 px-3 py-1.5">
                    {i.estado === "ok" ? <Check size={14} className="shrink-0 text-emerald-600" />
                      : i.estado === "erro" ? <AlertTriangle size={14} className="shrink-0 text-red-600" />
                      : i.estado === "enviando" ? <Loader2 size={14} className="shrink-0 animate-spin text-[#2E7DD1]" />
                      : <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-gray-300" />}
                    <span className="min-w-0 flex-1 truncate text-[#0D2B4E]">{i.file.name}</span>
                    {i.erro && <span className="max-w-[45%] truncate text-xs text-red-600" title={i.erro}>{i.erro}</span>}
                    {i.estado === "enviando" && <span className="text-xs text-gray-500">{Math.round((i.enviado / i.file.size) * 100)}%</span>}
                    <span className="w-16 shrink-0 text-right text-xs text-gray-400">{mb(i.file.size)}</span>
                    {!enviando && i.estado !== "ok" && (
                      <button aria-label="Tirar da lista" onClick={() => setItens((l) => l.filter((x) => x.key !== i.key))} className="text-gray-300 hover:text-red-600"><X size={14} /></button>
                    )}
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button onClick={enviar} disabled={!podeEnviar}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D2B4E] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
                  {enviando ? <Loader2 size={15} className="animate-spin" /> : fim?.falhas ? <RotateCcw size={15} /> : <Upload size={15} />}
                  {enviando ? "Enviando…" : fim?.falhas ? `Tentar de novo (${pendentes.length})` : `Enviar ${pendentes.length} foto${pendentes.length === 1 ? "" : "s"}`}
                </button>
              </div>
            </div>
          )}

          {aviso && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {aviso}</p>}
          {fim && (
            <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <p className="flex items-center gap-2 font-semibold"><Check size={16} /> {fim.ok} foto{fim.ok === 1 ? "" : "s"} enviada{fim.ok === 1 ? "" : "s"}{fim.falhas ? ` · ${fim.falhas} com erro` : ""}</p>
              {fim.rostos && <p className="flex items-start gap-2"><ScanFace size={15} className="mt-0.5 shrink-0" /> {fim.rostos}</p>}
              {evento && <Link href={`/eventos/${evento.id}`} target="_blank" className="inline-flex items-center gap-1 font-semibold underline">Ver o evento <ExternalLink size={13} /></Link>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
