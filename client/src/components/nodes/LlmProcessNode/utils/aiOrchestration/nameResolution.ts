/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/** A name's letters and digits, of any alphabet, in lower case: what tier-3 fuzzy matching compares. */
export const normalizeName = (name: string): string => name.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/**
 * Resolves a planner-supplied name against the known ones.
 * Three tiers in order of confidence:
 *   1. Exact match
 *   2. Case-insensitive match
 *   3. Normalized match (normalizeName)
 * The last two only when a single known name has it, however often it's known.
 * Returns the known name and the tier label, or null if unresolvable.
 */
export function resolveName (name: string, known: string[]): {name: string; tier: string} | null {
    if (known.includes(name)) return {name, tier: "exact"};

    const lower = name.toLowerCase();
    const names = [...new Set(known)];
    const caseInsensitive = names.filter(candidate => candidate.toLowerCase() === lower);

    if (caseInsensitive.length === 1) return {name: caseInsensitive[0], tier: "case-insensitive"};

    const normalized = normalizeName(name);
    const matches = normalized === "" ? [] : names.filter(candidate => normalizeName(candidate) === normalized);

    return matches.length === 1 ? {name: matches[0], tier: "normalized"} : null;
}
