import type { BotConfig, EnvConfig } from "../config/types.ts";
import type { PolymarketClients } from "../polymarket/initClobClient.ts";
import type { MarketWsClient } from "../polymarket/marketWs.ts";
import type { MarketMetadataCache } from "../polymarket/marketMetadata.ts";
import type { Broker } from "../broker/broker.ts";

export interface StrategyContext {
  config: BotConfig;
  envConfig: EnvConfig;
  clients: PolymarketClients;
  marketWs: MarketWsClient;
  metadataCache: MarketMetadataCache;
  broker: Broker;
}

export interface Strategy {
  name: string;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export type StrategyFactory = (context: StrategyContext) => Strategy;
