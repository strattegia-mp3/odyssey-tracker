/** Shared, deliberately conservative normalization for imported music text.
 * It is used for identity keys only; the original display text remains stored
 * so Odyssey never silently rewrites a user's listening history. */
export function normalizeMusicText(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeMusicText(value: string | null | undefined, maxLength = 500): string | null {
  const sanitized = (value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
  return sanitized || null;
}

export function normalizeMusicBrainzId(value: string | null | undefined): string | null {
  const normalized = value?.trim().toLowerCase() ?? "";
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(normalized)
    ? normalized
    : null;
}

export function createCanonicalMusicKey(input: {
  trackName: string;
  artistName: string;
  releaseName?: string | null;
}) {
  return `canonical:${JSON.stringify([
    normalizeMusicText(input.artistName),
    normalizeMusicText(input.trackName),
    normalizeMusicText(input.releaseName),
  ])}`;
}

export function normalizedSimilarity(left: string, right: string): number {
  const a = normalizeMusicText(left);
  const b = normalizeMusicText(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.88;
  const tokensA = new Set(a.split(" "));
  const tokensB = new Set(b.split(" "));
  const shared = [...tokensA].filter((token) => tokensB.has(token)).length;
  return shared / new Set([...tokensA, ...tokensB]).size;
}

export function normalizeTags(tags: Array<string | null | undefined>, limit = 8) {
  return [...new Set(tags.map((tag) => sanitizeMusicText(tag, 80)).filter((tag): tag is string => Boolean(tag)).map((tag) => tag.toLocaleLowerCase("pt-BR")))]
    .slice(0, limit);
}
