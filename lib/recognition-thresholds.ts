export interface RecognitionThresholds {
  admin: number;
  usuario: number;
  resultado: number;
}

export type RecognitionThresholdKey = keyof RecognitionThresholds;

// Calibrados em produção (distância L2 do face-api — quanto MENOR, mais parecido):
//   < 0.40 = mesma pessoa com alta confiança
//   0.40–0.50 = provável a mesma
//   0.50–0.60 = incerto (pega lookalikes → muito falso positivo)
//   > 0.60 = provável pessoa diferente
// Mantemos abaixo de 0.50 pra priorizar PRECISÃO (menos foto errada).
export const DEFAULT_RECOGNITION_THRESHOLDS: RecognitionThresholds = {
  admin: 0.45,
  usuario: 0.48,
  resultado: 0.48,
};

/** Teto da zona de dúvida: acima disso não é nem sugestão.
 *  Medido nos eventos reais — entre o limiar de entrega e 0.58 estão as
 *  pessoas que aparecem nas fotos mas o corte direto barra (ex: LUANA a 0.477,
 *  Paulo a 0.520). Acima de 0.58 vira lookalike. */
export const ZONA_DUVIDA_MAX = 0.58;

/** Classifica uma distância: entrega direta, sugestão pra confirmar, ou descarte. */
export type GrauMatch = "certo" | "duvida" | "nao";

export function classificarDistancia(dist: number, limiarCerto: number): GrauMatch {
  if (dist < limiarCerto) return "certo";
  if (dist < ZONA_DUVIDA_MAX) return "duvida";
  return "nao";
}

export const RECOGNITION_THRESHOLDS_KEY = "config_thresholds";

function sanitizeThreshold(value: unknown, fallback: number) {
  const threshold = Number(value);
  if (!Number.isFinite(threshold)) return fallback;
  return Math.min(0.8, Math.max(0.3, threshold));
}

export function normalizeRecognitionThresholds(value: unknown): RecognitionThresholds {
  const raw = value && typeof value === "object"
    ? value as Partial<Record<RecognitionThresholdKey, unknown>>
    : {};

  return {
    admin: sanitizeThreshold(raw.admin, DEFAULT_RECOGNITION_THRESHOLDS.admin),
    usuario: sanitizeThreshold(raw.usuario, DEFAULT_RECOGNITION_THRESHOLDS.usuario),
    resultado: sanitizeThreshold(raw.resultado, DEFAULT_RECOGNITION_THRESHOLDS.resultado),
  };
}

export function lerRecognitionThresholdsLocal(): RecognitionThresholds {
  if (typeof localStorage === "undefined") return DEFAULT_RECOGNITION_THRESHOLDS;

  try {
    const raw = localStorage.getItem(RECOGNITION_THRESHOLDS_KEY);
    return raw ? normalizeRecognitionThresholds(JSON.parse(raw)) : DEFAULT_RECOGNITION_THRESHOLDS;
  } catch {
    return DEFAULT_RECOGNITION_THRESHOLDS;
  }
}

export function lerRecognitionThresholdLocal(key: RecognitionThresholdKey) {
  return lerRecognitionThresholdsLocal()[key];
}

export function salvarRecognitionThresholdsLocal(thresholds: RecognitionThresholds) {
  if (typeof localStorage === "undefined") return;

  try {
    localStorage.setItem(
      RECOGNITION_THRESHOLDS_KEY,
      JSON.stringify(normalizeRecognitionThresholds(thresholds))
    );
  } catch {
    // Local storage is only a browser preference; ignore quota/privacy failures.
  }
}
