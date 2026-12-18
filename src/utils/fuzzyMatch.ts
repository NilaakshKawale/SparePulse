import type { IndustrialNode, MatchResult, SparePartListing } from '../types/spare';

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

const UNIT_EQUIVALENTS: Array<[RegExp, string[]]> = [
  [/\b(2\s*(?:inch|in|")|50\s*mm|dn\s*50)\b/gi, ['2inch', '50mm', 'dn50']],
  [/\b(1\.5\s*(?:inch|in|")|40\s*mm|dn\s*40)\b/gi, ['1.5inch', '40mm', 'dn40']],
  [/\b(1\s*(?:inch|in|")|25\s*mm|dn\s*25)\b/gi, ['1inch', '25mm', 'dn25']],
  [/\b(0\.5\s*(?:inch|in|")|1\/2\s*(?:inch|in|")|15\s*mm|dn\s*15)\b/gi, ['0.5inch', '15mm', 'dn15']],
  [/\b(3\/4\s*(?:inch|in|")|20\s*mm|dn\s*20)\b/gi, ['0.75inch', '20mm', 'dn20']],
];

function expandQueryTokens(text: string): { tokens: string[]; unitTokens: string[] } {
  const lower = text.toLowerCase();
  const unitTokens: string[] = [];

  for (const [regex, equivalents] of UNIT_EQUIVALENTS) {
    if (regex.test(lower)) {
      unitTokens.push(...equivalents);
    }
    regex.lastIndex = 0;
  }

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

  return { tokens: Array.from(expanded), unitTokens: Array.from(new Set(unitTokens)) };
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
  const { tokens: qTokens, unitTokens: qUnits } = expandQueryTokens(trimmed);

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
        trustScore,
        compositeScore: trustScore * 0.4 + Math.max(0, 100 - node.etaMinutes * 1.5) * 0.6,
      });
      continue;
    }

    const normListingSku = normalizeOcrSku(listing.normalizedSku || listing.rawSku || '');
    const reasons: string[] = [];
    let confidence = 0;
    let matchType: MatchResult['matchType'] = 'fuzzy_text';

    // 1. Exact or normalized SKU match
    if (normListingSku && normQuerySku.length >= 3) {
      if (normListingSku === normQuerySku) {
        confidence = 99;
        matchType =
          listing.rawSku && listing.rawSku.toUpperCase() === trimmed.toUpperCase()
            ? 'exact_sku'
            : 'normalized_sku';
        reasons.push(
          matchType === 'exact_sku'
            ? `Exact SKU (${listing.normalizedSku})`
            : `Normalized SKU (${listing.rawSku || listing.rawLabel} ≈ ${trimmed})`
        );
      } else if (
        normListingSku.includes(normQuerySku) ||
        normQuerySku.includes(normListingSku)
      ) {
        confidence = 91;
        matchType = 'normalized_sku';
        reasons.push(`SKU substring match (${listing.normalizedSku})`);
      } else {
        // Check individual query tokens against listing SKU for typo/OCR tolerance
        const skuWords = trimmed.split(/\s+/).map(normalizeOcrSku).filter((w) => w.length >= 3);
        for (const sw of skuWords) {
          if (sw === normListingSku) {
            confidence = Math.max(confidence, 96);
            matchType = 'normalized_sku';
            reasons.push(`Extracted SKU match (${listing.normalizedSku})`);
          } else if (normListingSku.includes(sw) || sw.includes(normListingSku)) {
            confidence = Math.max(confidence, 86);
            matchType = 'normalized_sku';
            reasons.push(`Partial SKU (${listing.normalizedSku})`);
          } else {
            const dist = levenshtein(sw, normListingSku);
            if (dist <= 2 && Math.min(sw.length, normListingSku.length) >= 4) {
              const sim = Math.round((1 - dist / Math.max(sw.length, normListingSku.length)) * 100);
              if (sim >= 70) {
                confidence = Math.max(confidence, Math.min(89, sim + 8));
                matchType = 'normalized_sku';
                reasons.push(`Typo/OCR SKU match (${sw} ≈ ${listing.normalizedSku})`);
              }
            }
          }
        }
      }
    }

    // 2. Unit & dimension alias matching (e.g. 2 inch <-> 50mm)
    const combinedText = `${listing.partName} ${listing.rawLabel} ${listing.brand || ''} ${listing.category} ${listing.notes || ''}`;
    const { tokens: lTokens, unitTokens: lUnits } = expandQueryTokens(combinedText);

    const sharedUnits = qUnits.filter((u) => lUnits.includes(u));
    if (sharedUnits.length > 0) {
      confidence = Math.max(confidence, 82);
      if (matchType === 'fuzzy_text') matchType = 'alias_unit';
      reasons.push(`Dimension alias (${sharedUnits[0]})`);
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
        trustScore,
        compositeScore,
      });
    }
  }

  return results.sort((a, b) => b.compositeScore - a.compositeScore);
}
