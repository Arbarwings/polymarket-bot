import type { Strategy, StrategyContext } from "./strategy.ts";
import type { LeaderTrade } from "../polymarket/types.ts";
import { LeaderWatcher } from "../polymarket/leaderWatcher.ts";
import { roundToTick, applyCapFloor, applyMultiplier, capSizeByTotalPrice } from "../util/price.ts";
import { POLYMARKET_MIN_ORDER_SIZE, POLYMARKET_MIN_ORDER_AMOUNT } from "../polymarket/constants.ts";

export class CopyTraderStrategy implements Strategy {
  readonly name = "copyTrader";

  private ctx: StrategyContext;
  private leaderWatcher: LeaderWatcher;
  private trackedConditionIds = new Set<string>();
  private blockedConditionIds: Set<string>;
  private blockedTokenIds: Set<string>;

  constructor(ctx: StrategyContext) {
    this.ctx = ctx;

    const copyConfig = ctx.config.strategy.copyTrader;

    this.blockedConditionIds = new Set(copyConfig.blocklist.conditionIds);
    this.blockedTokenIds = new Set(copyConfig.blocklist.tokenIds);

    this.leaderWatcher = new LeaderWatcher(
      copyConfig.leaderAddress,
      ctx.envConfig.dataApiHost,
      copyConfig.pollingIntervalMs,
      {
        onNewTrade: (trade) => this.handleLeaderTrade(trade),
        onError: (err) => {
          console.error("[CopyTrader] Leader watcher error:", err);
        },
      },
      ctx.config.debug,
      copyConfig.dataSource ?? "trades",
    );
  }

  async start(): Promise<void> {
    const copyConfig = this.ctx.config.strategy.copyTrader;
    console.log(
      `[CopyTrader] Starting - copying ${copyConfig.leaderAddress}`
    );
    console.log(
      `[CopyTrader] Mode: ${this.ctx.config.paper ? "PAPER" : "LIVE"}`
    );
    console.log(
      `[CopyTrader] Data source: ${copyConfig.dataSource ?? "trades"}`
    );

    // Connect to market WebSocket
    await this.ctx.marketWs.connect();

    // Start watching for leader trades
    this.leaderWatcher.start();
  }

  async stop(): Promise<void> {
    console.log("[CopyTrader] Stopping...");
    this.leaderWatcher.stop();
    await this.ctx.broker.cancelAllOrders();
    this.ctx.marketWs.disconnect();
  }

  private async handleLeaderTrade(trade: LeaderTrade): Promise<void> {
    const copyConfig = this.ctx.config.strategy.copyTrader;

    // Check blocklists
    if (this.blockedConditionIds.has(trade.conditionId)) {
      if (this.ctx.config.debug) {
        console.log(
          `[CopyTrader] Skipping blocked conditionId: ${trade.conditionId}`
        );
      }
      return;
    }

    if (this.blockedTokenIds.has(trade.asset)) {
      if (this.ctx.config.debug) {
        console.log(`[CopyTrader] Skipping blocked tokenId: ${trade.asset}`);
      }
      return;
    }

    // Check if we've hit the max markets limit
    if (
      !this.trackedConditionIds.has(trade.conditionId) &&
      this.trackedConditionIds.size >= copyConfig.maxMarketsToTrack
    ) {
      if (this.ctx.config.debug) {
        console.log(
          `[CopyTrader] Max markets (${copyConfig.maxMarketsToTrack}) reached, skipping new market`
        );
      }
      return;
    }

    // Auto-discover: add new market and subscribe to its tokens
    if (!this.trackedConditionIds.has(trade.conditionId)) {
      await this.discoverMarket(trade.conditionId);
    }

    // Get market params for order
    const marketParams = this.ctx.metadataCache.getMarketParams(
      trade.conditionId
    );

    if (!marketParams) {
      console.error(
        `[CopyTrader] No market params for ${trade.conditionId}, skipping trade`
      );
      return;
    }

    // Calculate our order price using cap/floor rule
    const ourPrice = applyCapFloor(
      trade.price,
      trade.side,
      copyConfig.pricing.maxBuyPrice,
      copyConfig.pricing.minSellPrice
    );

    // Round to tick size
    const roundedPrice = roundToTick(
      ourPrice,
      marketParams.tickSize,
      trade.side
    );

    // Validate price is in valid range (0.01 to 0.99)
    if (roundedPrice < 0.01 || roundedPrice > 0.99) {
      if (this.ctx.config.debug) {
        console.log(
          `[CopyTrader] Price ${roundedPrice} out of range, skipping`
        );
      }
      return;
    }

    // Calculate our order size using multiplier
    let ourSize = applyMultiplier(
      trade.size,
      copyConfig.sizing.multiplier,
      copyConfig.sizing.minSize,
      copyConfig.sizing.maxSize
    );

    // Cap size so total price (price × size) stays within maxTotalPrice
    ourSize = capSizeByTotalPrice(
      ourSize,
      roundedPrice,
      copyConfig.sizing.maxTotalPrice
    );

    // Enforce Polymarket API minimum order size (hard limit, regardless of config)
    const effectiveMinSize = Math.max(copyConfig.sizing.minSize, POLYMARKET_MIN_ORDER_SIZE);

    // Skip if capped size falls below minimum
    if (ourSize < effectiveMinSize) {
      if (this.ctx.config.debug) {
        console.log(
          `[CopyTrader] Size ${ourSize} after maxTotalPrice cap is below minSize ${effectiveMinSize}, skipping`
        );
      }
      return;
    }

    // Skip if total dollar amount is below Polymarket minimum
    const totalAmount = roundedPrice * ourSize;
    if (totalAmount < POLYMARKET_MIN_ORDER_AMOUNT) {
      if (this.ctx.config.debug) {
        console.log(
          `[CopyTrader] Order amount $${totalAmount.toFixed(2)} is below minimum $${POLYMARKET_MIN_ORDER_AMOUNT}, skipping`
        );
      }
      return;
    }

    // Get the token ID (use the one from the trade directly since it's the asset)
    const tokenId = trade.asset;

    console.log(
      `[CopyTrader] Copying: ${trade.side} ${ourSize} @ ${roundedPrice} (leader: ${trade.size} @ ${trade.price})`
    );

    // Place the order via broker
    try {
      await this.ctx.broker.placeOrder({
        tokenId,
        conditionId: trade.conditionId,
        side: trade.side,
        price: roundedPrice,
        size: ourSize,
        tickSize: marketParams.tickSize,
        negRisk: marketParams.negRisk,
        leaderTrade: trade,
      });
    } catch (err) {
      console.error("[CopyTrader] Failed to place order:", err);
    }
  }

  private async discoverMarket(conditionId: string): Promise<void> {
    if (this.ctx.config.debug) {
      console.log(`[CopyTrader] Discovering market: ${conditionId}`);
    }

    // Fetch market metadata
    const market = await this.ctx.metadataCache.getMarket(conditionId);

    if (!market) {
      console.error(`[CopyTrader] Failed to fetch market: ${conditionId}`);
      return;
    }

    // Check if market is active
    if (!market.active || market.closed || !market.accepting_orders) {
      if (this.ctx.config.debug) {
        console.log(
          `[CopyTrader] Market ${conditionId} is not active, skipping`
        );
      }
      return;
    }

    // Track this market
    this.trackedConditionIds.add(conditionId);

    // Subscribe to all tokens in this market via WebSocket
    const tokenIds = this.ctx.metadataCache.getAllTokenIds(conditionId);
    if (tokenIds.length > 0) {
      this.ctx.marketWs.subscribe(tokenIds);
      if (this.ctx.config.debug) {
        console.log(
          `[CopyTrader] Subscribed to ${tokenIds.length} tokens for market ${conditionId}`
        );
      }
    }
  }
}

export function createCopyTraderStrategy(ctx: StrategyContext): Strategy {
  return new CopyTraderStrategy(ctx);
}
