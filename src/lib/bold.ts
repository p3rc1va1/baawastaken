export interface Piece {
  text: string;
  bold: boolean;
}

/**
 * Splits text on `**bold**` markers. Nothing else is interpreted, so the pieces are meant to be
 * printed as text (the template escapes them) with only the bold ones wrapped in <strong>.
 */
export function boldPieces(source: string): Piece[] {
  const out: Piece[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  for (const m of source.matchAll(re)) {
    if (m.index > last) out.push({ text: source.slice(last, m.index), bold: false });
    out.push({ text: m[1]!, bold: true });
    last = m.index + m[0].length;
  }
  if (last < source.length) out.push({ text: source.slice(last), bold: false });
  return out;
}
