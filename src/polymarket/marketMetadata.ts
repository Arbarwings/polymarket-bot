import type { MarketDetails } from "./types.ts";
import type { TickSize } from "../util/price.ts";

export class MarketMetadataCache {
  private cache = new Map<string, MarketDetails>();
  private clobHost: string;
  private debug: boolean;

  constructor(clobHost: string, debug = false) {
    this.clobHost = clobHost;
    this.debug = debug;
  }

  async getMarket(conditionId: string): Promise<MarketDetails | null> {
    // Check cache first
    const cached = this.cache.get(conditionId);
    if (cached) {
      return cached;
    }

    // Fetch from CLOB API
    try {
      const url = `${this.clobHost}/markets/${conditionId}`;
      const response = await fetch(url);

      if (!response.ok) {
        if (this.debug) {
          console.error(
            `[MarketMetadata] Failed to fetch ${conditionId}: ${response.status}`
          );
        }
        return null;
      }

      const data = (await response.json()) as MarketDetails;
      this.cache.set(conditionId, data);

      if (this.debug) {
        console.log(
          `[MarketMetadata] Cached market ${conditionId}: ${data.question?.slice(
            0,
            50
          )}...`
        );
      }

      return data;
    } catch (err) {
      if (this.debug) {
        console.error(`[MarketMetadata] Error fetching ${conditionId}:`, err);
      }
      return null;
    }
  }

  getTokenIdForOutcome(
    conditionId: string,
    outcome: string
  ): string | undefined {
    const market = this.cache.get(conditionId);
    if (!market) {
      return undefined;
    }

    const token = market.tokens.find(
      (t) => t.outcome.toLowerCase() === outcome.toLowerCase()
    );
    return token?.token_id;
  }

  getTokenIdByIndex(
    conditionId: string,
    outcomeIndex: number
  ): string | undefined {
    const market = this.cache.get(conditionId);
    if (!market) {
      return undefined;
    }

    return market.tokens[outcomeIndex]?.token_id;
  }

  getMarketParams(
    conditionId: string
  ): { tickSize: TickSize; negRisk: boolean } | undefined {
    const market = this.cache.get(conditionId);
    if (!market) {
      return undefined;
    }

    // Convert tick size to the valid TickSize union type
    const tickSizeStr = market.minimum_tick_size.toString();
    const validTickSizes: TickSize[] = ["0.1", "0.01", "0.001", "0.0001"];
    const tickSize = validTickSizes.includes(tickSizeStr as TickSize)
      ? (tickSizeStr as TickSize)
      : "0.01"; // Default to 0.01 if unknown

    return {
      tickSize,
      negRisk: market.neg_risk,
    };
  }

  getAllTokenIds(conditionId: string): string[] {
    const market = this.cache.get(conditionId);
    if (!market) {
      return [];
    }
    return market.tokens.map((t) => t.token_id);
  }

  isCached(conditionId: string): boolean {
    return this.cache.has(conditionId);
  }

  clear(): void {
    this.cache.clear();
  }
}
