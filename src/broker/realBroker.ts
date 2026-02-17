import type { ClobClient } from "@polymarket/clob-client";
import { Side, OrderType } from "@polymarket/clob-client";
import type { Broker, OrderRequest, OrderResult } from "./broker.ts";

const BALANCE_COOLDOWN_MS = 30_000;
const BALANCE_ERROR_THRESHOLD = 3;

export class RealBroker implements Broker {
  readonly name = "real";
  readonly isPaper = false;

  private clobClient: ClobClient;
  private debug: boolean;
  private consecutiveBalanceErrors = 0;
  private balanceCooldownUntil = 0;

  constructor(clobClient: ClobClient, debug = false) {
    this.clobClient = clobClient;
    this.debug = debug;
  }

  async placeOrder(request: OrderRequest): Promise<OrderResult> {
    // Check if we're in a balance error cooldown period
    if (this.balanceCooldownUntil > Date.now()) {
      const remainingSec = Math.ceil(
        (this.balanceCooldownUntil - Date.now()) / 1000
      );
      if (this.debug) {
        console.log(
          `[RealBroker] Skipping order: balance cooldown active (${remainingSec}s remaining)`
        );
      }
      return {
        success: false,
        errorMessage: `Balance cooldown active (${remainingSec}s remaining)`,
        paper: false,
      };
    }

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

      // The CLOB client may return { orderID: undefined } on API errors
      // instead of throwing, so check for a valid order ID
      if (!response.orderID) {
        console.error(
          `[RealBroker] Order rejected: ${request.side} ${request.size} @ ${request.price} | total: $${total}`
        );
        return {
          success: false,
          errorMessage: "Order rejected by API (no order ID returned)",
          paper: false,
        };
      }

      // Successful order resets the balance error counter
      this.consecutiveBalanceErrors = 0;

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

      // Detect balance/allowance errors and apply cooldown
      if (this.isBalanceError(errorMessage)) {
        this.consecutiveBalanceErrors++;
        if (this.consecutiveBalanceErrors >= BALANCE_ERROR_THRESHOLD) {
          this.balanceCooldownUntil = Date.now() + BALANCE_COOLDOWN_MS;
          console.error(
            `[RealBroker] Balance error threshold reached (${this.consecutiveBalanceErrors}), ` +
              `pausing orders for ${BALANCE_COOLDOWN_MS / 1000}s`
          );
        } else {
          console.error(
            `[RealBroker] Balance error (${this.consecutiveBalanceErrors}/${BALANCE_ERROR_THRESHOLD}): ${errorMessage}`
          );
        }
      } else {
        console.error(`[RealBroker] Order failed: ${errorMessage}`);
      }

      return {
        success: false,
        errorMessage,
        paper: false,
      };
    }
  }

  async cancelAllOrders(): Promise<void> {
    console.log("[RealBroker] Cancelling all open orders...");
    try {
      const resp = await this.clobClient.cancelAll();
      console.log("[RealBroker] All open orders cancelled", resp);
    } catch (err) {
      console.error("[RealBroker] Failed to cancel all orders:", err);
    }
  }

  private isBalanceError(message: string): boolean {
    return message.toLowerCase().includes("not enough balance");
  }
}
