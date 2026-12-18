/**
 * Headings use Title Case (Chicago style) — docs/blueprint/02-design-system.md §2.2.
 * Short connecting words stay lowercase unless first, last, or after a full stop/colon.
 * Hyphenated words capitalise each part. Acronyms, codes and words with numbers are untouched.
 */
const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "nor", "of", "on", "or", "per", "the", "to", "via", "vs"]);
const STRIP = /^[“”"'‘’(.,:;!?—–-]+|[“”"'‘’).,:;!?—–-]+$/g;

export function titleCase(text: string): string {
  const words = text.split(" ");
  return words
    .map((word, i) => {
      if (!word || /\d/.test(word) || /[A-Z]/.test(word.slice(1))) return word;
      const edge = i === 0 || i === words.length - 1 || /[.:?!—]$/.test(words[i - 1] ?? "");
      const core = word.replace(STRIP, "").toLowerCase();
      if (SMALL.has(core) && !edge) return word.toLowerCase();
      return word
        .split("-")
        .map((part) => part.replace(/^([^\p{L}]*)(\p{L})/u, (_, pre: string, ch: string) => pre + ch.toUpperCase()))
        .join("-");
    })
    .join(" ");
}
