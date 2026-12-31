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

function parseDescriptionNumber(raw: string): number | null {
  const n = Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Vendor-invoice line text: drop kind `Pump` and `FUEL Rate …`,
 * show fuel amount before fuel litres, and show decimals only when
 * the fractional part is non-zero.
 *
 * Fuel amount comes from an existing `FUEL AMOUNT` part, otherwise
 * `FUEL Rate × litres`, otherwise invoice credit minus pump cash.
 */
export function formatVendorInvoiceLineDescription(
  description?: string | null,
  creditAmount?: string | number | null,
): string | null {
  const raw = description?.trim();
  if (!raw) return null;

  const sourceParts = raw
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);

  let cash: number | null = null;
  let rate: number | null = null;
  let litres: number | null = null;
  let fuelAmount: number | null = null;

  for (const part of sourceParts) {
    const cashMatch = /^PUMP\s+CASH\s+([\d,.]+)$/i.exec(part);
    if (cashMatch) {
      cash = parseDescriptionNumber(cashMatch[1]);
      continue;
    }
    const rateMatch = /^FUEL\s+Rate\s+([\d,.]+)$/i.exec(part);
    if (rateMatch) {
      rate = parseDescriptionNumber(rateMatch[1]);
      continue;
    }
    const amountMatch = /^FUEL\s+AMOUNT\s+([\d,.]+)$/i.exec(part);
    if (amountMatch) {
      fuelAmount = parseDescriptionNumber(amountMatch[1]);
      continue;
    }
    const litreMatch = /^FUEL\s+([\d,.]+)\s*LTR$/i.exec(part);
    if (litreMatch) {
      litres = parseDescriptionNumber(litreMatch[1]);
    }
  }

  if (fuelAmount == null && rate != null && litres != null) {
    fuelAmount = roundMoney(rate * litres);
  }
  if (fuelAmount == null && creditAmount != null && creditAmount !== '') {
    const credit = Number(creditAmount);
    if (Number.isFinite(credit)) {
      fuelAmount = roundMoney(credit - (cash ?? 0));
    }
  }

  const parts = sourceParts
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

  const hasFuelAmount = parts.some((part) => /^fuel\s+amount\s+/i.test(part));
  const litreIndex = parts.findIndex((part) =>
    /^fuel\s+[\d,.]+\s*ltr$/i.test(part),
  );
  if (
    !hasFuelAmount &&
    litreIndex >= 0 &&
    fuelAmount != null &&
    fuelAmount > 0
  ) {
    parts.splice(
      litreIndex,
      0,
      `FUEL AMOUNT ${formatCompactMoney(fuelAmount)}`,
    );
  }

  return parts.join(' | ') || raw;
}
