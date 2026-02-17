import type { ClobClient } from "@polymarket/clob-client";
import { Side, OrderType } from "@polymarket/clob-client";
import type { Broker, OrderRequest, OrderResult } from "./broker.ts";

export class RealBroker implements Broker {
  readonly name = "real";
  readonly isPaper = false;

  private clobClient: ClobClient;
  private debug: boolean;

  constructor(clobClient: ClobClient, debug = false) {
    this.clobClient = clobClient;
    this.debug = debug;
  }

  async placeOrder(request: OrderRequest): Promise<OrderResult> {
    try {
      const side = request.side === "BUY" ? Side.BUY : Side.SELL;

      const total = (request.size * request.price).toFixed(2);

      if (this.debug) {
        console.log(
          `[RealBroker] Placing order: ${request.side} ${request.size} @ ${request.price} | total: $${total}`
        );
      }

      const response = await this.clobClient.createAndPostOrder(
        {
          tokenID: request.tokenId,
          price: request.price,
          size: request.size,
          side,
        },
        {
          tickSize: request.tickSize,
          negRisk: request.negRisk,
        },
        OrderType.GTC
      );

      console.log(
        `[RealBroker] Order placed: ${request.side} ${request.size} @ ${request.price} | total: $${total} (orderId: ${response.orderID})`
      );

      return {
        success: true,
        orderId: response.orderID,
        paper: false,
      };
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : String(err);
      console.error(`[RealBroker] Order failed: ${errorMessage}`);

      return {
        success: false,
        errorMessage,
        paper: false,
      };
    }
  }
}
