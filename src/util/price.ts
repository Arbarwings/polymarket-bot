export type TickSize = "0.1" | "0.01" | "0.001" | "0.0001";

/**
 * Round a price to the nearest tick size (always rounding down for buys, up for sells to be conservative)
 */
export function roundToTick(
  price: number,
  tickSize: TickSize | string,
  side: "BUY" | "SELL"
): number {
  const tick = parseFloat(tickSize);
  if (tick <= 0) {
    return price;
  }

  // For BUY: round down to not overpay
  // For SELL: round up to not undersell
  if (side === "BUY") {
    return Math.floor(price / tick) * tick;
  } else {
    return Math.ceil(price / tick) * tick;
  }
}

/**
 * Apply cap/floor pricing rule
 * BUY: min(leaderPrice, maxBuyPrice)
 * SELL: max(leaderPrice, minSellPrice)
 */
export function applyCapFloor(
  leaderPrice: number,
  side: "BUY" | "SELL",
  maxBuyPrice: number,
  minSellPrice: number
): number {
  if (side === "BUY") {
    return Math.min(leaderPrice, maxBuyPrice);
  } else {
    return Math.max(leaderPrice, minSellPrice);
  }
}

/**
 * Apply size multiplier with min/max limits
 */
export function applyMultiplier(
  leaderSize: number,
  multiplier: number,
  minSize: number,
  maxSize: number
): number {
  const computed = leaderSize * multiplier;
  return Math.max(minSize, Math.min(maxSize, computed));
}

/**
 * Cap order size so that total price (price × size) does not exceed maxTotalPrice.
 * Returns the original size if no cap is set or the total is already within limit.
 */
export function capSizeByTotalPrice(
  size: number,
  price: number,
  maxTotalPrice: number | undefined
): number {
  if (maxTotalPrice === undefined || maxTotalPrice <= 0) {
    return size;
  }
  const totalPrice = price * size;
  if (totalPrice <= maxTotalPrice) {
    return size;
  }
  return Math.floor(maxTotalPrice / price);
}

/**
 * Clamp a value between min and max
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Parse a price string safely, returning null if invalid
 */
export function parsePrice(value: string | number | undefined): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  const num = typeof value === "number" ? value : parseFloat(value);
  if (isNaN(num) || !isFinite(num)) {
    return null;
  }
  return num;
}

/**
 * Format price for display (4 decimal places)
 */
export function formatPrice(price: number): string {
  return price.toFixed(4);
}
