// Lê no navegador a data em que a foto foi tirada (EXIF DateTimeOriginal do JPEG).
// Sem EXIF (PNG, HEIC, foto editada…), usa a data de modificação do arquivo.

function dataLocal(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function lerExif(buf: ArrayBuffer): string | null {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null; // não é JPEG
  let o = 2;
  while (o + 4 < v.byteLength) {
    const marcador = v.getUint16(o);
    const tam = v.getUint16(o + 2);
    if (marcador === 0xffe1 && v.getUint32(o + 4) === 0x45786966) { // "Exif"
      const tiff = o + 10;
      const le = v.getUint16(tiff) === 0x4949;
      const u16 = (p: number) => v.getUint16(p, le);
      const u32 = (p: number) => v.getUint32(p, le);
      const texto = (p: number, n: number) => {
        let s = "";
        for (let i = 0; i < n && p + i < v.byteLength; i++) {
          const c = v.getUint8(p + i);
          if (!c) break;
          s += String.fromCharCode(c);
        }
        return s;
      };
      const lerIfd = (ifd: number, alvo: number[]) => {
        const achados: Record<number, number> = {};
        if (ifd + 2 > v.byteLength) return achados;
        const n = u16(ifd);
        for (let i = 0; i < n; i++) {
          const e = ifd + 2 + i * 12;
          if (e + 12 > v.byteLength) break;
          const tag = u16(e);
          if (alvo.includes(tag)) achados[tag] = u32(e + 8);
        }
        return achados;
      };
      const ifd0 = lerIfd(tiff + u32(tiff + 4), [0x8769, 0x0132]);
      let bruto: string | null = null;
      if (ifd0[0x8769]) {
        const exif = lerIfd(tiff + ifd0[0x8769], [0x9003, 0x9004]);
        const p = exif[0x9003] ?? exif[0x9004];
        if (p) bruto = texto(tiff + p, 19);
      }
      if (!bruto && ifd0[0x0132]) bruto = texto(tiff + ifd0[0x0132], 19);
      const m = bruto?.match(/^(\d{4}):(\d{2}):(\d{2})/);
      if (m && m[1] !== "0000") return `${m[1]}-${m[2]}-${m[3]}`;
      return null;
    }
    if ((marcador & 0xff00) !== 0xff00) break;
    o += 2 + tam;
  }
  return null;
}

export async function dataDaFoto(arquivo: File): Promise<{ data: string; daCamera: boolean }> {
  try {
    const exif = lerExif(await arquivo.slice(0, 256 * 1024).arrayBuffer());
    if (exif) return { data: exif, daCamera: true };
  } catch { /* cai na data do arquivo */ }
  return { data: dataLocal(arquivo.lastModified || Date.now()), daCamera: false };
}
