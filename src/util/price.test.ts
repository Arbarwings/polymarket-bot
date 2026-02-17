import { test, expect, describe } from "bun:test";
import {
  roundToTick,
  applyCapFloor,
  applyMultiplier,
  capSizeByTotalPrice,
  clamp,
  parsePrice,
} from "./price.ts";

describe("roundToTick", () => {
  test("rounds BUY down to nearest tick", () => {
    expect(roundToTick(0.657, "0.01", "BUY")).toBe(0.65);
    expect(roundToTick(0.659, "0.01", "BUY")).toBe(0.65);
    expect(roundToTick(0.65, "0.01", "BUY")).toBe(0.65);
  });

  test("rounds SELL up to nearest tick", () => {
    expect(roundToTick(0.651, "0.01", "SELL")).toBe(0.66);
    expect(roundToTick(0.659, "0.01", "SELL")).toBe(0.66);
    expect(roundToTick(0.65, "0.01", "SELL")).toBe(0.65);
  });

  test("handles smaller tick sizes", () => {
    expect(roundToTick(0.6543, "0.001", "BUY")).toBe(0.654);
    expect(roundToTick(0.6543, "0.001", "SELL")).toBe(0.655);
  });

  test("handles zero/invalid tick size gracefully", () => {
    expect(roundToTick(0.65, "0", "BUY")).toBe(0.65);
  });
});

describe("applyCapFloor", () => {
  test("caps BUY price at maxBuyPrice", () => {
    expect(applyCapFloor(0.9, "BUY", 0.85, 0.05)).toBe(0.85);
    expect(applyCapFloor(0.8, "BUY", 0.85, 0.05)).toBe(0.8);
  });

  test("floors SELL price at minSellPrice", () => {
    expect(applyCapFloor(0.03, "SELL", 0.95, 0.05)).toBe(0.05);
    expect(applyCapFloor(0.1, "SELL", 0.95, 0.05)).toBe(0.1);
  });

  test("handles edge cases at boundaries", () => {
    expect(applyCapFloor(0.85, "BUY", 0.85, 0.05)).toBe(0.85);
    expect(applyCapFloor(0.05, "SELL", 0.95, 0.05)).toBe(0.05);
  });
});

describe("applyMultiplier", () => {
  test("applies multiplier correctly", () => {
    expect(applyMultiplier(100, 0.5, 1, 1000)).toBe(50);
    expect(applyMultiplier(100, 2.0, 1, 1000)).toBe(200);
  });

  test("respects min size", () => {
    expect(applyMultiplier(10, 0.05, 1, 1000)).toBe(1);
    expect(applyMultiplier(5, 0.1, 5, 1000)).toBe(5);
  });

  test("respects max size", () => {
    expect(applyMultiplier(1000, 2.0, 1, 500)).toBe(500);
    expect(applyMultiplier(10000, 1.0, 1, 100)).toBe(100);
  });
});

describe("capSizeByTotalPrice", () => {
  test("returns original size when no cap is set", () => {
    expect(capSizeByTotalPrice(100, 0.5, undefined)).toBe(100);
  });

  test("returns original size when cap is zero", () => {
    expect(capSizeByTotalPrice(100, 0.5, 0)).toBe(100);
  });

  test("returns original size when total is within limit", () => {
    expect(capSizeByTotalPrice(100, 0.5, 100)).toBe(100);
  });

  test("reduces size when total exceeds limit", () => {
    // 200 * 0.5 = 100, but maxTotalPrice is 50 => 50 / 0.5 = 100, floor(100) = 100
    expect(capSizeByTotalPrice(200, 0.5, 50)).toBe(100);
    // 500 * 0.8 = 400, but maxTotalPrice is 100 => 100 / 0.8 = 125
    expect(capSizeByTotalPrice(500, 0.8, 100)).toBe(125);
  });

  test("floors the reduced size to whole number", () => {
    // 100 * 0.3 = 30, but maxTotalPrice is 10 => 10 / 0.3 = 33.333, floor = 33
    expect(capSizeByTotalPrice(100, 0.3, 10)).toBe(33);
  });

  test("handles exact boundary correctly", () => {
    // 100 * 0.5 = 50, maxTotalPrice is 50 => within limit
    expect(capSizeByTotalPrice(100, 0.5, 50)).toBe(100);
  });

  test("produces size below 5 at high prices with low maxTotalPrice", () => {
    // maxTotalPrice=4 at price 0.84 => floor(4/0.84) = 4, below Polymarket minimum of 5
    expect(capSizeByTotalPrice(20, 0.84, 4)).toBe(4);
    // maxTotalPrice=4 at price 0.92 => floor(4/0.92) = 4
    expect(capSizeByTotalPrice(20, 0.92, 4)).toBe(4);
    // maxTotalPrice=4 at price 0.90 => floor(4/0.90) = 4
    expect(capSizeByTotalPrice(20, 0.90, 4)).toBe(4);
  });

  test("produces valid size with maxTotalPrice=5 at high prices", () => {
    // maxTotalPrice=5 at price 0.84 => floor(5/0.84) = 5, meets minimum
    expect(capSizeByTotalPrice(20, 0.84, 5)).toBe(5);
    // maxTotalPrice=5 at price 0.92 => floor(5/0.92) = 5
    expect(capSizeByTotalPrice(20, 0.92, 5)).toBe(5);
    // maxTotalPrice=5 at price 0.99 => floor(5/0.99) = 5
    expect(capSizeByTotalPrice(20, 0.99, 5)).toBe(5);
  });
});

describe("clamp", () => {
  test("clamps values within range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });
});

describe("parsePrice", () => {
  test("parses valid numbers", () => {
    expect(parsePrice("0.65")).toBe(0.65);
    expect(parsePrice(0.65)).toBe(0.65);
    expect(parsePrice("100")).toBe(100);
  });

  test("returns null for invalid values", () => {
    expect(parsePrice(undefined)).toBeNull();
    expect(parsePrice("invalid")).toBeNull();
    expect(parsePrice("")).toBeNull();
  });
});
