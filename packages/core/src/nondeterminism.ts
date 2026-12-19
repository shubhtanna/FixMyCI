import type { RepoView } from "./contract.js";

// Calls whose results change between runs. A match makes the record expire after 24 hours
// (A3). Over-matching (e.g. the word Date in a comment) only shortens reuse, never breaks it.
const NONDETERMINISTIC = /\bDate\b|Math\.random|randomUUID|performance\.now/;
const TEXT_SOURCE = /\.(?:[cm]?[jt]sx?)$/;

export function isNondeterministicSource(text: string): boolean {
  return NONDETERMINISTIC.test(text);
}

export function scanNondeterminism(repo: RepoView, files: string[]): boolean {
  for (const f of files) {
    if (!TEXT_SOURCE.test(f)) continue;
    const text = repo.readText(f);
    if (text !== null && isNondeterministicSource(text)) return true;
  }
  return false;
}
