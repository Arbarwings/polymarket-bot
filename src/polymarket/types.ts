// WebSocket message types from Polymarket market channel

export interface OrderSummary {
  price: string;
  size: string;
}

export interface BookMessage {
  event_type: "book";
  asset_id: string;
  market: string;
  timestamp: string;
  hash: string;
  bids: OrderSummary[];
  asks: OrderSummary[];
}

export interface PriceChange {
  asset_id: string;
  price: string;
  size: string;
  side: "BUY" | "SELL";
  hash: string;
  best_bid: string;
  best_ask: string;
}

export interface PriceChangeMessage {
  event_type: "price_change";
  market: string;
  asset_id: string;
  price_changes: PriceChange[];
  timestamp: string;
}

export interface LastTradePriceMessage {
  event_type: "last_trade_price";
  asset_id: string;
  market: string;
  price: string;
  side: "BUY" | "SELL";
  size: string;
  fee_rate_bps: string;
  timestamp: string;
}

export type MarketChannelMessage =
  | BookMessage
  | PriceChangeMessage
  | LastTradePriceMessage;

// Market metadata from CLOB API
export interface MarketToken {
  outcome: string;
  price: number;
  token_id: string;
  winner: boolean;
}

export interface MarketDetails {
  condition_id: string;
  question: string;
  minimum_tick_size: number;
  neg_risk: boolean;
  tokens: MarketToken[];
  accepting_orders: boolean;
  active: boolean;
  closed: boolean;
}

// Best bid/ask cache entry
export interface BestPrices {
  tokenId: string;
  bestBid: number | null;
  bestAsk: number | null;
  lastUpdate: number;
}

// Leader trade from Data API
export interface LeaderTrade {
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
}
