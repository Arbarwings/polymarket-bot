import type { LeaderTrade } from "./types.ts";

export type LeaderDataSource = "trades" | "activity";

export interface LeaderWatcherCallbacks {
  onNewTrade: (trade: LeaderTrade) => void;
  onError?: (error: Error) => void;
}

export class LeaderWatcher {
  private leaderAddress: string;
  private dataApiHost: string;
  private dataSource: LeaderDataSource;
  private pollingIntervalMs: number;
  private callbacks: LeaderWatcherCallbacks;
  private debug: boolean;

  private isRunning = false;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private seenTrades = new Set<string>();
  private lastPollTimestamp = 0;

  constructor(
    leaderAddress: string,
    dataApiHost: string,
    pollingIntervalMs: number,
    callbacks: LeaderWatcherCallbacks,
    debug = false,
    dataSource: LeaderDataSource = "trades",
  ) {
    this.leaderAddress = leaderAddress;
    this.dataApiHost = dataApiHost;
    this.dataSource = dataSource;
    this.pollingIntervalMs = pollingIntervalMs;
    this.callbacks = callbacks;
    this.debug = debug;
  }

  start(): void {
    if (this.isRunning) {
      return;
    }
    this.isRunning = true;
    this.lastPollTimestamp = Math.floor(Date.now() / 1000) - 60; // Start from 1 minute ago
    this.poll();
  }

  stop(): void {
    this.isRunning = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async poll(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      if (this.dataSource === "activity") {
        await this.fetchLeaderActivity();
      } else {
        await this.fetchLeaderTrades();
      }
    } catch (err) {
      if (this.debug) {
        console.error("[LeaderWatcher] Poll error:", err);
      }
      this.callbacks.onError?.(
        err instanceof Error ? err : new Error(String(err)),
      );
    }

    // Schedule next poll
    if (this.isRunning) {
      this.pollTimer = setTimeout(() => this.poll(), this.pollingIntervalMs);
    }
  }

  private async fetchLeaderTrades(): Promise<void> {
    const url = new URL(`${this.dataApiHost}/trades`);
    url.searchParams.set("user", this.leaderAddress);
    url.searchParams.set("limit", "30");
    url.searchParams.set("offset", "0");

    const response = await fetch(url.toString());

    if (!response.ok) {
      throw new Error(`Failed to fetch leader trades: ${response.status}`);
    }

    const trades = (await response.json()) as Array<{
      proxyWallet: string;
      side: "BUY" | "SELL";
      asset: string;
      conditionId: string;
      size: number;
      price: number;
      timestamp: number;
      transactionHash: string;
      outcome: string;
      outcomeIndex: number;
    }>;

    this.processRawTrades(trades);
  }

  private async fetchLeaderActivity(): Promise<void> {
    const url = new URL(`${this.dataApiHost}/activity`);
    url.searchParams.set("user", this.leaderAddress);
    url.searchParams.set("type", "TRADE");
    url.searchParams.set("limit", "30");
    url.searchParams.set("offset", "0");
    url.searchParams.set("sortBy", "TIMESTAMP");
    url.searchParams.set("sortDirection", "DESC");

    const response = await fetch(url.toString());

    if (!response.ok) {
      throw new Error(
        `Failed to fetch leader activity: ${response.status}`,
      );
    }

    const activities = (await response.json()) as Array<{
      proxyWallet: string;
      side: "BUY" | "SELL";
      asset: string;
      conditionId: string;
      size: number;
      usdcSize: number;
      price: number;
      timestamp: number;
      transactionHash: string;
      outcome: string;
      outcomeIndex: number;
      type: string;
    }>;

    // The type filter is set in the query, but double-check in case
    const trades = activities.filter((a) => a.type === "TRADE");

    this.processRawTrades(trades);
  }

  private processRawTrades(
    trades: Array<{
      proxyWallet: string;
      side: "BUY" | "SELL";
      asset: string;
      conditionId: string;
      size: number;
      price: number;
      timestamp: number;
      transactionHash: string;
      outcome: string;
      outcomeIndex: number;
    }>,
  ): void {
    // Process trades from oldest to newest
    const sortedTrades = trades
      .filter((t) => t.timestamp > this.lastPollTimestamp)
      .sort((a, b) => a.timestamp - b.timestamp);

    for (const trade of sortedTrades) {
      // Create unique key for deduplication
      const tradeKey = `${trade.transactionHash}-${trade.conditionId}-${trade.outcomeIndex}`;

      if (this.seenTrades.has(tradeKey)) {
        continue;
      }

      this.seenTrades.add(tradeKey);

      // Keep the set from growing indefinitely
      if (this.seenTrades.size > 10000) {
        const entries = [...this.seenTrades];
        this.seenTrades = new Set(entries.slice(-5000));
      }

      const leaderTrade: LeaderTrade = {
        proxyWallet: trade.proxyWallet,
        side: trade.side,
        asset: trade.asset,
        conditionId: trade.conditionId,
        size: trade.size,
        price: trade.price,
        timestamp: trade.timestamp,
        transactionHash: trade.transactionHash,
        outcome: trade.outcome,
        outcomeIndex: trade.outcomeIndex,
      };

      if (this.debug) {
        console.log(
          `[LeaderWatcher] New trade: ${trade.side} ${trade.size} @ ${trade.price} (${trade.outcome})`,
        );
      }

      this.callbacks.onNewTrade(leaderTrade);
    }

    // Update last poll timestamp
    if (sortedTrades.length > 0) {
      this.lastPollTimestamp = sortedTrades[sortedTrades.length - 1]!.timestamp;
    }
  }
}
