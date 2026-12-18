import type { ParsedIngestionItem, PartCategory, SparePartListing } from '../types/spare';
import { normalizeOcrSku } from './fuzzyMatch';

function detectCategory(text: string): PartCategory {
  const lower = text.toLowerCase();
  if (/\b(bearing|bearings|brg|620\d|62o\d|630\d|ucp\d*|skf|fag|nsk|nbc)\b/i.test(lower)) return 'Bearing';
  if (/\b(valve|valves|solenoid|pneumatic|festo|smc|ball valve|butterfly|nrv)\b/i.test(lower)) return 'Valve & Pneumatic';
  if (/\b(sensor|sensors|prox|proximity|e2e|omron|sick|photoelectric|inductive|limit switch)\b/i.test(lower)) return 'Sensor';
  if (/\b(belt|belts|vbelt|v-belt|pulley|b\d{2}|a\d{2}|fenner|gates|pix)\b/i.test(lower)) return 'Belt & Pulley';
  if (/\b(motor|motors|vfd|drive|gearbox|abb|siemens|crompton|hp|kw)\b/i.test(lower)) return 'Motor & Drive';
  if (/\b(mcb|contactor|relay|schneider|breaker|switchgear|fuse|smps)\b/i.test(lower)) return 'Electrical & Switchgear';
  return 'Other';
}

function extractSku(text: string): string {
  // Look for typical industrial part numbers like 6205-2RS, 62O5 2rs (OCR), E2E-X5ME1, B52, 3RT2016
  const patterns = [
    /\b([A-Z]{1,4}\d{1,3}[A-Z0-9/-]{2,12})\b/i,
    /\b(\d{2}[0-9OIl]\d[\s-]?(?:2RS|ZZ|RS|Z|NR)?)\b/i,
    /\b(\d{4,5}[-\s]?(?:2RS|ZZ|RS|Z|NR)?)\b/i,
    /\b([AB][-\s]?\d{2,3})\b/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[1]) {
      return m[1].toUpperCase().trim();
    }
  }
  return '';
}

function extractQuantity(text: string): { qty: number; isApproximate: boolean } {
  const lower = text.toLowerCase();
  const isApprox = /(approx|~|about|maybe|around|\?)/i.test(lower);

  // Match patterns like "4x", "x3", "4 pcs", "qty: 2", "2 nos"
  const qtyPatterns = [
    /(?:qty|quantity)[:\s]*~?(\d+)/i,
    /~?(\d+)\s*(?:pcs|pc|nos|no|units|unit|x\b)/i,
    /\bx\s*(\d+)\b/i,
    /(?:^|\s)~(\d+)(?:\s|$)/i,
  ];

  for (const p of qtyPatterns) {
    const m = lower.match(p);
    if (m && m[1]) {
      return { qty: Math.max(1, parseInt(m[1], 10)), isApproximate: isApprox };
    }
  }

  if (/\bcouple\b/i.test(lower)) return { qty: 2, isApproximate: true };
  if (/\bfew\b/i.test(lower)) return { qty: 3, isApproximate: true };

  return { qty: 1, isApproximate: true };
}

function extractBin(text: string): string {
  const m = text.match(/\b(?:rack|bin|shelf|almirah|box)\s*[:#-]?\s*([A-Z0-9-]+)/i);
  if (m) return `${m[0].trim()}`;
  return 'General Store';
}

function detectCondition(text: string): SparePartListing['condition'] {
  const lower = text.toLowerCase();
  if (/(new|sealed|boxed)/i.test(lower)) return 'New Sealed';
  if (/(surplus|unused|extra)/i.test(lower)) return 'Surplus Unused';
  if (/(working|tested|ok|good)/i.test(lower)) return 'Tested Working';
  if (/(maybe|used|old|check|\?)/i.test(lower)) return 'Unverified';
  return 'Surplus Unused';
}

function cleanPartTitle(raw: string): string {
  return raw
    .replace(/(?:qty|quantity)[:\s]*~?\d+/gi, '')
    .replace(/~?\d+\s*(?:pcs|pc|nos|no|units|unit)/gi, '')
    .replace(/\b(?:rack|bin|shelf)\s*[:#-]?\s*[A-Z0-9-]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,\-|]+|[\s,\-|]+$/g, '')
    .trim();
}

/**
 * Parses messy CSV/TSV rows OR free-form WhatsApp/paper register lines
 * into structured, normalized spare part items with confidence & warnings.
 */
export function parseMessyInventory(rawInput: string): ParsedIngestionItem[] {
  const lines = rawInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  if (!lines.length) return [];

  // Detect if first line is a CSV/TSV header
  const firstLower = lines[0].toLowerCase();
  const isCsv = lines[0].includes(',') || lines[0].includes('\t');
  const hasHeader =
    isCsv &&
    /(item|part|desc|name|sku|qty|quantity|stock|rack|bin)/i.test(firstLower);

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const items: ParsedIngestionItem[] = [];

  dataLines.forEach((line, idx) => {
    const warnings: string[] = [];
    let rawSku = '';
    let qty = 1;
    let isApprox = false;
    let binLocation = 'General Store';
    let partDesc = line;

    if (isCsv) {
      const delimiter = line.includes('\t') ? '\t' : ',';
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));

      // Heuristic column extraction regardless of column order
      for (const col of cols) {
        if (!col) continue;
        if (/^~?\d+(\s*(pcs|nos|pc))?$/i.test(col) && col.length <= 8) {
          const parsedQty = parseInt(col.replace(/[^\d]/g, ''), 10);
          if (!isNaN(parsedQty)) {
            qty = parsedQty;
            isApprox = col.includes('~');
            continue;
          }
        }
        if (/^(rack|bin|shelf|r-|b-)/i.test(col)) {
          binLocation = col;
          continue;
        }
      }

      partDesc = cols.filter((c) => c.length > 2).join(' · ');
      rawSku = extractSku(partDesc);
      if (qty === 1) {
        const q = extractQuantity(line);
        qty = q.qty;
        isApprox = q.isApproximate;
      }
      if (binLocation === 'General Store') {
        binLocation = extractBin(line);
      }
    } else {
      rawSku = extractSku(line);
      const q = extractQuantity(line);
      qty = q.qty;
      isApprox = q.isApproximate;
      binLocation = extractBin(line);
      partDesc = cleanPartTitle(line);
    }

    const normalizedSku = normalizeOcrSku(rawSku);
    const category = detectCategory(line);
    const condition = detectCondition(line);

    if (!normalizedSku) {
      warnings.push('No clear SKU detected — will match via description & dimensions');
    }
    if (isApprox) {
      warnings.push('Approximate quantity — ping confirmation recommended');
    }
    if (condition === 'Unverified') {
      warnings.push('Condition marked unverified');
    }

    let parseConfidence = 92;
    if (!normalizedSku) parseConfidence -= 16;
    if (isApprox) parseConfidence -= 8;
    if (condition === 'Unverified') parseConfidence -= 10;
    if (category === 'Other') parseConfidence -= 6;

    items.push({
      id: `ing-${Date.now()}-${idx}`,
      rawLine: line,
      partName: partDesc || line,
      rawSku,
      normalizedSku,
      category,
      quantity: qty,
      isQtyApproximate: isApprox,
      binLocation,
      condition,
      parseConfidence: Math.max(42, parseConfidence),
      warnings,
      selected: true,
    });
  });

  return items;
}
