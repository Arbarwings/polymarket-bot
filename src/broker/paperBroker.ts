import type { Broker, OrderRequest, OrderResult } from "./broker.ts";

interface JournalEntry {
  timestamp: number;
  orderId: string;
  tokenId: string;
  conditionId: string;
  side: "BUY" | "SELL";
  price: number;
  size: number;
  leaderPrice: number;
  leaderSize: number;
  leaderTxHash: string;
}

interface Position {
  tokenId: string;
  conditionId: string;
  size: number;
  avgPrice: number;
}

export class PaperBroker implements Broker {
  readonly name = "paper";
  readonly isPaper = true;

  private journalPath: string;
  private debug: boolean;
  private orderCounter = 0;
  private positions = new Map<string, Position>();

  constructor(journalPath: string, debug = false) {
    this.journalPath = journalPath;
    this.debug = debug;
  }

  async placeOrder(request: OrderRequest): Promise<OrderResult> {
    const orderId = `paper-${Date.now()}-${++this.orderCounter}`;

    // Update simulated position
    this.updatePosition(request);

    const entry: JournalEntry = {
      timestamp: Date.now(),
      orderId,
      tokenId: request.tokenId,
      conditionId: request.conditionId,
      side: request.side,
      price: request.price,
      size: request.size,
      leaderPrice: request.leaderTrade.price,
      leaderSize: request.leaderTrade.size,
      leaderTxHash: request.leaderTrade.transactionHash,
    };

    // Append to journal file
    try {
      const line = JSON.stringify(entry) + "\n";
      const file = Bun.file(this.journalPath);
      const existing = (await file.exists()) ? await file.text() : "";
      await Bun.write(this.journalPath, existing + line);
    } catch (err) {
      if (this.debug) {
        console.error("[PaperBroker] Failed to write journal:", err);
      }
    }

    const total = (request.size * request.price).toFixed(2);
    console.log(
      `[PaperBroker] SIMULATED ${request.side} ${request.size} @ ${request.price} | total: $${total} (orderId: ${orderId})`,
    );

    if (this.debug) {
      const pos = this.positions.get(request.tokenId);
      if (pos) {
        console.log(
          `[PaperBroker] Position: ${pos.size} shares @ avg ${pos.avgPrice.toFixed(4)}`,
        );
      }
    }

    return {
      success: true,
      orderId,
      paper: true,
    };
  }

  private updatePosition(request: OrderRequest): void {
    const existing = this.positions.get(request.tokenId);

    if (request.side === "BUY") {
      if (existing) {
        // Add to position
        const totalCost =
          existing.size * existing.avgPrice + request.size * request.price;
        const totalSize = existing.size + request.size;
        existing.size = totalSize;
        existing.avgPrice = totalSize > 0 ? totalCost / totalSize : 0;
      } else {
        // New position
        this.positions.set(request.tokenId, {
          tokenId: request.tokenId,
          conditionId: request.conditionId,
          size: request.size,
          avgPrice: request.price,
        });
      }
    } else {
      // SELL
      if (existing) {
        existing.size -= request.size;
        if (existing.size <= 0) {
          this.positions.delete(request.tokenId);
        }
      } else {
        // Short position (negative size)
        this.positions.set(request.tokenId, {
          tokenId: request.tokenId,
          conditionId: request.conditionId,
          size: -request.size,
          avgPrice: request.price,
        });
      }
    }
  }

  async cancelAllOrders(): Promise<void> {
    console.log("[PaperBroker] Cancel all orders (no-op in paper mode)");
  }

  getPosition(tokenId: string): Position | undefined {
    return this.positions.get(tokenId);
  }

  getAllPositions(): Position[] {
    return [...this.positions.values()];
  }
}
