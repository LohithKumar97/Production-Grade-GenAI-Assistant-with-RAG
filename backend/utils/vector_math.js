import cosineSimilarity from "compute-cosine-similarity";

export function calculateCosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  if (a.length === 0 || b.length === 0) return 0;
  if (a.length !== b.length) {
    const len = Math.min(a.length, b.length);
    return cosineSimilarity(a.slice(0, len), b.slice(0, len));
  }
  return cosineSimilarity(a, b);
}
