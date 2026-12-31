/** Strip trailing zeros so `10000.00` → `10000` and `125.500` → `125.5`. */
export function formatCompactDecimal(
  value: number,
  maxDecimals: number,
): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return Number(n.toFixed(maxDecimals)).toString();
}

export function formatCompactMoney(value: number): string {
  return formatCompactDecimal(value, 2);
}

export function formatCompactQty(value: number): string {
  return formatCompactDecimal(value, 3);
}

const TRIP_CODE_RE = /\b(TR[A-Z]?-\d+)\b/i;

export function extractTripCode(description?: string | null): string | null {
  const match = TRIP_CODE_RE.exec(description || '');
  return match?.[1] ? match[1].toUpperCase() : null;
}

/**
 * Vendor-invoice line text: drop kind `Pump` and `FUEL Rate …`,
 * and show decimals only when the fractional part is non-zero.
 */
export function formatVendorInvoiceLineDescription(
  description?: string | null,
): string | null {
  const raw = description?.trim();
  if (!raw) return null;

  const parts = raw
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => !/^pump$/i.test(part))
    .filter((part) => !/^fuel\s+rate\s+/i.test(part))
    .map((part) =>
      part.replace(/\d+\.\d+/g, (num) => {
        const parsed = Number(num);
        if (!Number.isFinite(parsed)) return num;
        const decimals = (num.split('.')[1] || '').length;
        return formatCompactDecimal(parsed, Math.min(Math.max(decimals, 1), 6));
      }),
    );

  return parts.join(' | ') || raw;
}
