// Keys for matching and deduplicating tags (people and topics). Pure: shared by
// the db write and read paths and by the notes-list filter (lib/noteTags.ts,
// lib/tagMatch.ts), so stored data and on-screen matching follow one rule.
import { stemGreekTerm } from "./greekStem";
import { normalizePersonName, type NormalizedName } from "./normalizeName";
import { toKey } from "./textNormalize";

// Normalizes each raw name via normalizePersonName, deduping by key (first occurrence wins).
//
// Field order matters here: this object is JSON.stringify'd into people_normalized_json,
// and getNotesByTag's person-tag lookup (db/notesRead.js) does a LIKE '%"key":"..."%'
// match against that string — it depends on "key" serializing as the first field. Do not
// reorder these two fields without checking that read site.
export function normalizeAndDedupeNames(rawNames: unknown[]): NormalizedName[] {
  const seen = new Map<string, NormalizedName>();
  for (const name of rawNames) {
    if (typeof name !== "string" || !name.trim()) continue;
    const { key, display } = normalizePersonName(name);
    if (!seen.has(key)) seen.set(key, { key, display });
  }
  return [...seen.values()];
}

// Word-wise Greek-inflection-tolerant key for a tag/phrase: each whitespace-
// separated word is reduced independently to (stemGreekTerm ?? its own
// toKey()'d form), returned as an ordered array of per-word keys.
//
// Operating word-wise (not on the whole string) matters for multi-word
// tags/phrases: stemming a whole phrase as a single unit only ever strips
// from its LAST word, mangling every earlier word and making head-word
// lookups impossible (e.g. a naive whole-string stem of "φόρος εισοδήματος"
// could never be reached by searching "φόρος" alone). See getNotesByTag's
// topic branch (db/notesRead.js) for the word-boundary subset match this
// enables, and canonicalizeTopics below for how it's joined into one
// grouping key.
export function stemKey(text: string): string[] {
  return toKey(text)
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .map((w) => stemGreekTerm(w) ?? w);
}

// Groups a note's raw topic tags by stemKey (joined into a single string —
// order-preserving, so "φόρος εισοδήματος" and "εισοδήματος φόρος" are
// treated as different tags, which is correct: word order carries meaning in
// a compound noun phrase), merging near-duplicate spelling/inflection
// variants (e.g. "κλίβανος" + "κλιβάνους" said in the same note) into one
// canonical entry. Display-form choice is a cheap deterministic heuristic,
// not an LLM call: the shortest raw variant wins (a reasonable proxy for the
// nominative/base form), ties broken by first-seen order for determinism
// (mirrors normalizeAndDedupeNames' first-occurrence-wins rule).
//
// This only merges duplicates WITHIN one note's own topic list — it does not
// touch cross-note matching, which getNotesByTag's stemKey-based comparison
// already handles at read time without needing the stored data rewritten.
export function canonicalizeTopics(rawTopics: unknown[]): string[] {
  const canonicalByKey = new Map<string, string>();
  const order: string[] = [];
  for (const raw of rawTopics) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const trimmed = raw.trim().replace(/\s+/g, " ");
    const key = stemKey(trimmed).join(" ");
    const existing = canonicalByKey.get(key);
    if (existing === undefined) {
      canonicalByKey.set(key, trimmed);
      order.push(key);
    } else if (trimmed.length < existing.length) {
      canonicalByKey.set(key, trimmed);
    }
  }
  return order.map((key) => canonicalByKey.get(key) as string);
}
