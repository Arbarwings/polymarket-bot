/**
 * Polymarket CLOB API hard minimums.
 * These are enforced server-side and cannot be overridden by config.
 */

/** Minimum number of shares per order (the API rejects orders below this) */
export const POLYMARKET_MIN_ORDER_SIZE = 5;

/** Minimum dollar amount for marketable orders (price × size must be >= this) */
export const POLYMARKET_MIN_ORDER_AMOUNT = 1;
