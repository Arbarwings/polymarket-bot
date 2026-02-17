import type { LeaderTrade } from "../polymarket/types.ts";
import type { TickSize } from "../util/price.ts";

export type { TickSize };

export interface OrderRequest {
  tokenId: string;
  conditionId: string;
  side: "BUY" | "SELL";
  price: number;
  size: number;
  tickSize: TickSize;
  negRisk: boolean;
  leaderTrade: LeaderTrade;
}

export interface OrderResult {
  success: boolean;
  orderId?: string;
  errorMessage?: string;
  paper: boolean;
}

export interface Broker {
  readonly name: string;
  readonly isPaper: boolean;
  placeOrder(request: OrderRequest): Promise<OrderResult>;
  cancelAllOrders(): Promise<void>;
}
