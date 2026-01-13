import type {
  MarketChannelMessage,
  BookMessage,
  PriceChangeMessage,
  LastTradePriceMessage,
  BestPrices,
} from "./types.ts";

const WS_URL = "wss://ws-subscriptions-clob.polymarket.com/ws/market";

export interface MarketWsCallbacks {
  onBook?: (msg: BookMessage) => void;
  onPriceChange?: (msg: PriceChangeMessage) => void;
  onLastTradePrice?: (msg: LastTradePriceMessage) => void;
  onConnect?: () => void;
  onDisconnect?: (code: number, reason: string) => void;
  onError?: (error: Error) => void;
}

export class MarketWsClient {
  private ws: WebSocket | null = null;
  private subscribedTokens = new Set<string>();
  private pendingSubscriptions = new Set<string>();
  private callbacks: MarketWsCallbacks;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelayMs = 1000;
  private isConnecting = false;
  private shouldReconnect = true;
  private debug: boolean;

  // In-memory best bid/ask cache for speed
  private bestPricesCache = new Map<string, BestPrices>();

  constructor(callbacks: MarketWsCallbacks, debug = false) {
    this.callbacks = callbacks;
    this.debug = debug;
  }

  async connect(): Promise<void> {
    if (this.isConnecting || this.ws?.readyState === WebSocket.OPEN) {
      return;
    }

    this.isConnecting = true;
    this.shouldReconnect = true;

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(WS_URL);

        this.ws.onopen = () => {
          this.isConnecting = false;
          this.reconnectAttempts = 0;

          if (this.debug) {
            console.log("[MarketWs] Connected");
          }

          // Re-subscribe to any tokens we were tracking
          if (this.subscribedTokens.size > 0) {
            this.sendSubscription([...this.subscribedTokens]);
          }

          // Subscribe to pending tokens
          if (this.pendingSubscriptions.size > 0) {
            this.sendSubscription([...this.pendingSubscriptions]);
            for (const token of this.pendingSubscriptions) {
              this.subscribedTokens.add(token);
            }
            this.pendingSubscriptions.clear();
          }

          this.callbacks.onConnect?.();
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };

        this.ws.onerror = (event) => {
          const error = new Error("WebSocket error");
          if (this.debug) {
            console.error("[MarketWs] Error:", event);
          }
          this.callbacks.onError?.(error);
          if (this.isConnecting) {
            reject(error);
          }
        };

        this.ws.onclose = (event) => {
          this.isConnecting = false;
          if (this.debug) {
            console.log(
              `[MarketWs] Disconnected: ${event.code} ${event.reason}`
            );
          }
          this.callbacks.onDisconnect?.(event.code, event.reason);

          if (this.shouldReconnect) {
            this.scheduleReconnect();
          }
        };
      } catch (err) {
        this.isConnecting = false;
        reject(err);
      }
    });
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.ws) {
      this.ws.close(1000, "Client disconnect");
      this.ws = null;
    }
  }

  subscribe(tokenIds: string[]): void {
    const newTokens = tokenIds.filter((id) => !this.subscribedTokens.has(id));

    if (newTokens.length === 0) {
      return;
    }

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendSubscription(newTokens);
      for (const token of newTokens) {
        this.subscribedTokens.add(token);
      }
    } else {
      // Queue for when we connect
      for (const token of newTokens) {
        this.pendingSubscriptions.add(token);
      }
    }
  }

  getBestPrices(tokenId: string): BestPrices | undefined {
    return this.bestPricesCache.get(tokenId);
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private sendSubscription(tokenIds: string[]): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    const payload = {
      type: "market",
      assets_ids: tokenIds,
    };

    this.ws.send(JSON.stringify(payload));

    if (this.debug) {
      console.log(`[MarketWs] Subscribed to ${tokenIds.length} token(s)`);
    }
  }

  private handleMessage(data: string | ArrayBuffer): void {
    const text =
      typeof data === "string" ? data : new TextDecoder().decode(data);

    // Skip non-JSON messages (e.g., "INVALID", heartbeats)
    if (!text.startsWith("[") && !text.startsWith("{")) {
      if (this.debug) {
        console.log("[MarketWs] Ignoring non-JSON message:", text);
      }
      return;
    }

    try {
      const parsed = JSON.parse(text) as
        | MarketChannelMessage
        | MarketChannelMessage[];

      // Handle both single messages and arrays of messages
      const messages = Array.isArray(parsed) ? parsed : [parsed];

      for (const msg of messages) {
        this.processMessage(msg);
      }
    } catch (err) {
      if (this.debug) {
        console.error("[MarketWs] Failed to parse message:", text);
      }
    }
  }

  private processMessage(msg: MarketChannelMessage): void {
    // Fast path: switch on event_type
    switch (msg.event_type) {
      case "book":
        this.updateBestPricesFromBook(msg);
        this.callbacks.onBook?.(msg);
        break;

      case "price_change":
        this.updateBestPricesFromPriceChange(msg);
        this.callbacks.onPriceChange?.(msg);
        break;

      case "last_trade_price":
        this.callbacks.onLastTradePrice?.(msg);
        break;

      default:
        // Unknown message type, skip
        if (this.debug) {
          console.log(
            "[MarketWs] Unknown event type:",
            (msg as Record<string, unknown>).event_type
          );
          console.log("[MarketWs] Message:", msg);
        }
    }
  }

  private updateBestPricesFromBook(msg: BookMessage): void {
    const bestBid =
      msg.bids.length > 0
        ? parseFloat(msg.bids[msg.bids.length - 1]!.price)
        : null;
    const bestAsk = msg.asks.length > 0 ? parseFloat(msg.asks[0]!.price) : null;

    this.bestPricesCache.set(msg.asset_id, {
      tokenId: msg.asset_id,
      bestBid,
      bestAsk,
      lastUpdate: Date.now(),
    });
  }

  private updateBestPricesFromPriceChange(msg: PriceChangeMessage): void {
    // Update from the first price change that has best_bid/best_ask
    for (const change of msg.price_changes) {
      if (change.best_bid || change.best_ask) {
        const existing = this.bestPricesCache.get(change.asset_id);
        this.bestPricesCache.set(change.asset_id, {
          tokenId: change.asset_id,
          bestBid: change.best_bid
            ? parseFloat(change.best_bid)
            : existing?.bestBid ?? null,
          bestAsk: change.best_ask
            ? parseFloat(change.best_ask)
            : existing?.bestAsk ?? null,
          lastUpdate: Date.now(),
        });
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error("[MarketWs] Max reconnect attempts reached");
      return;
    }

    const delay = Math.min(
      this.reconnectDelayMs * Math.pow(2, this.reconnectAttempts),
      30000
    );
    this.reconnectAttempts++;

    if (this.debug) {
      console.log(
        `[MarketWs] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`
      );
    }

    setTimeout(() => {
      if (this.shouldReconnect) {
        this.connect().catch((err) => {
          console.error("[MarketWs] Reconnect failed:", err);
        });
      }
    }, delay);
  }
}
