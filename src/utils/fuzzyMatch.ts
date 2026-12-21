import type {
  IndustrialNode,
  MatchDetail,
  MatchResult,
  SparePartListing,
} from '../types/spare';

/**
 * Normalize a SKU / part number by uppercasing, fixing common OCR confusions
 * in numeric-heavy codes, and stripping separators (-, _, /, spaces).
 */
export function normalizeSku(input: string): string {
  if (!input) return '';
  return input
    .toUpperCase()
    .replace(/[\s\-_/.,]+/g, '')
    .trim();
}

/**
 * Fix common OCR / handwriting mistakes inside alphanumeric SKUs
 * e.g. 62O5 -> 6205, l205 -> 1205
 */
export function normalizeOcrSku(input: string): string {
  const base = normalizeSku(input);
  // Replace letter O between digits with 0, and lowercase L/I between digits with 1
  return base
    .replace(/(?<=\d)O(?=\d)/g, '0')
    .replace(/(?<=\d)[IL](?=\d)/g, '1')
    .replace(/^O(?=\d)/g, '0');
}

const SYNONYM_MAP: Record<string, string[]> = {
  bearing: ['brg', 'bearings', 'ball bearing', 'roller bearing', 'skf', 'fag', 'nsk', 'nbc'],
  sensor: ['prox', 'proximity', 'inductive', 'photoelectric', 'switch', 'omron', 'sick', 'pnp', 'npn'],
  belt: ['vbelt', 'v-belt', 'v belt', 'timing belt', 'fenner', 'gates', 'pix'],
  valve: ['ball valve', 'solenoid', 'pneumatic', 'festo', 'smc', 'nrw', 'nrv', 'butterfly'],
  motor: ['induction motor', 'vfd', 'drive', 'abb', 'siemens', 'crompton', 'gearbox'],
  switchgear: ['mcb', 'contactor', 'relay', 'schneider', 'l&t', 'breaker', 'overload'],
  ss: ['stainless steel', 'ss304', 'ss316', 'stainless'],
};

interface UnitAliasGroup {
  key: string;
  label: string;
  regex: RegExp;
}

const UNIT_ALIAS_GROUPS: UnitAliasGroup[] = [
  {
    key: 'dn100',
    label: '4" = 100mm / DN100',
    regex: /(?<![.\d/])(?:4\s*(?:inch|in|"(?!\w))|100\s*mm\b|dn\s*100\b)/i,
  },
  {
    key: 'dn80',
    label: '3" = 80mm / DN80',
    regex: /(?<![.\d/])(?:3\s*(?:inch|in|"(?!\w))|80\s*mm\b|dn\s*80\b)/i,
  },
  {
    key: 'dn65',
    label: '2.5" = 65mm / DN65',
    regex: /(?<![.\d/])(?:2\.5\s*(?:inch|in|"(?!\w))|65\s*mm\b|dn\s*65\b)/i,
  },
  {
    key: 'dn50',
    label: '2" = 50mm / DN50',
    regex: /(?<![.\d/])(?:2\s*(?:inch|in|"(?!\w))|50\s*mm\b|dn\s*50\b)/i,
  },
  {
    key: 'dn40',
    label: '1.5" = 40mm / DN40',
    regex: /(?<![.\d/])(?:1\.5\s*(?:inch|in|"(?!\w))|40\s*mm\b|dn\s*40\b)/i,
  },
  {
    key: 'dn25',
    label: '1" = 25mm / DN25',
    regex: /(?<![.\d/])(?:1\s*(?:inch|in|"(?!\w))|25\s*mm\b|dn\s*25\b)/i,
  },
  {
    key: 'dn20',
    label: '3/4" = 20mm / DN20',
    regex: /(?<![.\d/])(?:(?:3\/4|0\.75)\s*(?:inch|in|"(?!\w))|20\s*mm\b|dn\s*20\b)/i,
  },
  {
    key: 'dn15',
    label: '1/2" = 15mm / DN15',
    regex: /(?<![.\d/])(?:(?:1\/2|0\.5)\s*(?:inch|in|"(?!\w))|15\s*mm\b|dn\s*15\b)/i,
  },
];

interface MatchedUnit {
  key: string;
  label: string;
  rawMatch: string;
}

function extractMatchedUnits(text: string): MatchedUnit[] {
  const found: MatchedUnit[] = [];
  for (const group of UNIT_ALIAS_GROUPS) {
    const m = group.regex.exec(text);
    if (m) {
      found.push({
        key: group.key,
        label: group.label,
        rawMatch: m[0].trim(),
      });
    }
  }
  return found;
}

function expandQueryTokens(text: string): { tokens: string[]; units: MatchedUnit[] } {
  const lower = text.toLowerCase();
  const units = extractMatchedUnits(text);

  const rawTokens = lower
    .replace(/[^a-z0-9.]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const expanded = new Set<string>(rawTokens);

  for (const token of rawTokens) {
    for (const [canonical, aliases] of Object.entries(SYNONYM_MAP)) {
      if (
        token === canonical ||
        aliases.some((a) => a === token || (a.includes(' ') && a.split(' ').includes(token) && token !== 'ball'))
      ) {
        expanded.add(canonical);
      }
    }
  }

  return { tokens: Array.from(expanded), units };
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array(b.length + 1).fill(0)
  );

  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

function computeTrustScore(listing: SparePartListing, node: IndustrialNode): number {
  let base = 60;
  if (listing.dataSource === 'live_verified') base = 95;
  else if (listing.dataSource === 'spreadsheet_import') base = 78;
  else if (listing.dataSource === 'whatsapp_note') base = 70;
  else if (listing.dataSource === 'paper_ocr') base = 58;

  if (listing.hoursSinceConfirmed <= 2) base += 5;
  else if (listing.hoursSinceConfirmed > 72) base -= 15;
  else if (listing.hoursSinceConfirmed > 24) base -= 7;

  if (listing.isQtyApproximate) base -= 8;
  if (listing.condition === 'Unverified') base -= 10;

  const nodeFactor = (node.responseRatePct - 80) * 0.2;
  return Math.max(25, Math.min(99, Math.round(base + nodeFactor)));
}

/**
 * Matches an imperfect user search query against imperfect inventory records.
 */
export function matchSpareParts(
  query: string,
  listings: SparePartListing[],
  nodesById: Record<string, IndustrialNode>
): MatchResult[] {
  const trimmed = query.trim();
  const normQuerySku = normalizeOcrSku(trimmed);
  const { tokens: qTokens, units: qUnits } = expandQueryTokens(trimmed);

  const results: MatchResult[] = [];

  for (const listing of listings) {
    const node = nodesById[listing.nodeId];
    if (!node) continue;

    const trustScore = computeTrustScore(listing, node);

    // Empty query returns all items sorted by ETA + trust
    if (!trimmed) {
      results.push({
        listing,
        node,
        confidence: 100,
        matchType: 'exact_sku',
        matchReasons: ['All local stock'],
        matchDetails: [{ kind: 'all_stock' }],
        trustScore,
        compositeScore: trustScore * 0.4 + Math.max(0, 100 - node.etaMinutes * 1.5) * 0.6,
      });
      continue;
    }

    const normListingSku = normalizeOcrSku(listing.normalizedSku || listing.rawSku || '');
    const reasons: string[] = [];
    const details: MatchDetail[] = [];
    let confidence = 0;
    let matchType: MatchResult['matchType'] = 'fuzzy_text';

    // 1. Exact or normalized SKU match
    if (normListingSku && normQuerySku.length >= 3) {
      if (normListingSku === normQuerySku) {
        confidence = 99;
        const isExact = Boolean(
          listing.rawSku && listing.rawSku.toUpperCase() === trimmed.toUpperCase()
        );
        matchType = isExact ? 'exact_sku' : 'normalized_sku';
        const ocrFixed =
          normalizeSku(trimmed) !== normQuerySku ||
          normalizeSku(listing.rawSku || '') !== normListingSku;
        if (isExact) {
          reasons.push(`Exact SKU (${listing.normalizedSku})`);
          details.push({ kind: 'exact_sku', sku: listing.rawSku || listing.normalizedSku });
        } else {
          reasons.push(`Normalized SKU (${listing.rawSku || listing.rawLabel} ≈ ${trimmed})`);
          details.push({
            kind: 'normalized_sku',
            query: trimmed,
            matchedSku: listing.rawSku || listing.normalizedSku,
            ocrFixed,
          });
        }
      } else if (
        normListingSku.includes(normQuerySku) ||
        normQuerySku.includes(normListingSku)
      ) {
        confidence = 91;
        matchType = 'normalized_sku';
        reasons.push(`SKU substring match (${listing.normalizedSku})`);
        details.push({
          kind: 'partial_sku',
          matchedSku: listing.rawSku || listing.normalizedSku,
        });
      } else {
        // Check individual query tokens against listing SKU for typo/OCR tolerance
        const rawSkuWords = trimmed.split(/\s+/).filter((w) => w.length >= 3);
        for (const rawWord of rawSkuWords) {
          const sw = normalizeOcrSku(rawWord);
          if (sw.length < 3) continue;
          if (sw === normListingSku) {
            confidence = Math.max(confidence, 96);
            matchType = 'normalized_sku';
            const ocrFixed = normalizeSku(rawWord) !== sw;
            reasons.push(`Extracted SKU match (${listing.normalizedSku})`);
            details.push({
              kind: 'normalized_sku',
              query: rawWord,
              matchedSku: listing.rawSku || listing.normalizedSku,
              ocrFixed,
            });
          } else if (normListingSku.includes(sw) || sw.includes(normListingSku)) {
            confidence = Math.max(confidence, 86);
            matchType = 'normalized_sku';
            reasons.push(`Partial SKU (${listing.normalizedSku})`);
            details.push({
              kind: 'partial_sku',
              matchedSku: listing.rawSku || listing.normalizedSku,
            });
          } else {
            const dist = levenshtein(sw, normListingSku);
            if (dist <= 2 && Math.min(sw.length, normListingSku.length) >= 4) {
              const sim = Math.round((1 - dist / Math.max(sw.length, normListingSku.length)) * 100);
              if (sim >= 70) {
                confidence = Math.max(confidence, Math.min(89, sim + 8));
                matchType = 'normalized_sku';
                reasons.push(`Typo/OCR SKU match (${sw} ≈ ${listing.normalizedSku})`);
                details.push({
                  kind: 'normalized_sku',
                  query: rawWord,
                  matchedSku: listing.rawSku || listing.normalizedSku,
                  ocrFixed: true,
                });
              }
            }
          }
        }
      }
    }

    // 2. Unit & dimension alias matching (e.g. 2" <-> 50mm, 1" <-> 25mm, 1.5" <-> 40mm)
    const combinedText = `${listing.partName} ${listing.rawLabel} ${listing.brand || ''} ${listing.category} ${listing.notes || ''}`;
    const { tokens: lTokens, units: lUnits } = expandQueryTokens(combinedText);

    const matchedUnitPair = qUnits
      .map((qu) => {
        const lu = lUnits.find((u) => u.key === qu.key);
        return lu ? { qu, lu } : null;
      })
      .find((pair): pair is { qu: MatchedUnit; lu: MatchedUnit } => pair !== null);

    if (matchedUnitPair) {
      confidence = Math.max(confidence, 82);
      if (matchType === 'fuzzy_text') matchType = 'alias_unit';
      const { qu, lu } = matchedUnitPair;
      reasons.push(`Dimension alias (${qu.label})`);
      details.push({
        kind: 'dimension_alias',
        queryUnit: qu.rawMatch,
        listingUnit: lu.rawMatch,
        groupLabel: qu.label,
      });
    }

    // 3. Token overlap + fuzzy word similarity
    if (qTokens.length > 0) {
      let matchedTokenWeight = 0;
      const matchedWords: string[] = [];

      for (const qt of qTokens) {
        if (lTokens.includes(qt)) {
          matchedTokenWeight += 1;
          matchedWords.push(qt);
        } else if (qt.length >= 4) {
          // Fuzzy match against listing tokens
          let bestWordSim = 0;
          for (const lt of lTokens) {
            if (lt.length < 3) continue;
            if (lt.includes(qt) || qt.includes(lt)) {
              bestWordSim = Math.max(bestWordSim, 0.85);
            } else {
              const d = levenshtein(qt, lt);
              const sim = 1 - d / Math.max(qt.length, lt.length);
              if (sim >= 0.72) bestWordSim = Math.max(bestWordSim, sim);
            }
          }
          if (bestWordSim > 0) {
            matchedTokenWeight += bestWordSim * 0.9;
            matchedWords.push(`~${qt}`);
          }
        }
      }

      const tokenScore = Math.round((matchedTokenWeight / qTokens.length) * 88);
      if (tokenScore >= 38) {
        if (tokenScore > confidence) {
          confidence = tokenScore;
        } else if (confidence > 0 && matchedWords.length > 0) {
          confidence = Math.min(99, confidence + 3);
        }
        if (matchedWords.length > 0 && reasons.length < 2) {
          reasons.push(`Matched: ${matchedWords.slice(0, 3).join(', ')}`);
          details.push({
            kind: 'synonym_or_text',
            matchedTerms: matchedWords.slice(0, 3),
          });
        }
      }
    }

    if (confidence >= 40) {
      const speedScore = Math.max(0, 100 - node.etaMinutes * 1.4);
      const compositeScore = confidence * 0.5 + speedScore * 0.32 + trustScore * 0.18;

      results.push({
        listing,
        node,
        confidence: Math.min(99, Math.round(confidence)),
        matchType,
        matchReasons: reasons.length ? reasons : ['Fuzzy description match'],
        matchDetails: details.length
          ? details
          : [{ kind: 'synonym_or_text', matchedTerms: [] }],
        trustScore,
        compositeScore,
      });
    }
  }

  return results.sort((a, b) => b.compositeScore - a.compositeScore);
}
