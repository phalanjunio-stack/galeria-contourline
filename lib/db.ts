/**
 * Conexão com o PostgreSQL (DATABASE_URL). Sem a variável, o site continua
 * funcionando com os arquivos JSON (data/ + Drive), como antes.
 *
 * As tabelas são criadas sozinhas na primeira conexão (ver garantirTabelas).
 */
import { Pool, type PoolClient } from "pg";

const globalDb = globalThis as typeof globalThis & { galeriaPool?: Pool; galeriaSchema?: Promise<void> };

export function dbAtivo(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function pool(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurada");
  if (!globalDb.galeriaPool) {
    const url = process.env.DATABASE_URL;
    globalDb.galeriaPool = new Pool({
      connectionString: url,
      max: 5,
      // Bancos gerenciados exigem SSL; o Postgres interno do Easypanel não.
      ssl: /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined,
    });
  }
  return globalDb.galeriaPool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS usuarios (
  email           text PRIMARY KEY,
  nome            text NOT NULL DEFAULT '',
  foto            text NOT NULL DEFAULT '',          -- foto da conta Google (URL)
  foto_perfil     text,                              -- foto de perfil escolhida (base64)
  foto_rastreio   text,                              -- última selfie (miniatura base64)
  origem          text NOT NULL DEFAULT 'simples',   -- 'google' ou 'simples' (e-mail/celular)
  dono_aparelho   boolean NOT NULL DEFAULT false,
  notificar_site  boolean NOT NULL DEFAULT true,
  favoritos       text[] NOT NULL DEFAULT '{}',
  extra           jsonb NOT NULL DEFAULT '{}',       -- outros campos do perfil
  ultimo_login    timestamptz,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  atualizado_em   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS usuario_rostos (
  id             bigserial PRIMARY KEY,
  email          text NOT NULL REFERENCES usuarios(email) ON DELETE CASCADE ON UPDATE CASCADE,
  ordem          integer NOT NULL,
  descriptor     real[] NOT NULL,                    -- vetor facial de 128 números
  foto_rastreio  text,                               -- miniatura da selfie que gerou o vetor
  criado_em      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email, ordem)
);

CREATE INDEX IF NOT EXISTS usuario_rostos_email_idx ON usuario_rostos (email);
`;

export async function garantirTabelas(): Promise<void> {
  if (!globalDb.galeriaSchema) {
    globalDb.galeriaSchema = pool().query(SCHEMA).then(() => undefined).catch((e) => {
      globalDb.galeriaSchema = undefined;
      throw e;
    });
  }
  return globalDb.galeriaSchema;
}

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await garantirTabelas();
  const r = await pool().query(sql, params);
  return r.rows as T[];
}

export async function transacao<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await garantirTabelas();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
