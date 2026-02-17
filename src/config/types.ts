export interface CopyTraderConfig {
  leaderAddress: string;
  /** Which Data API endpoint to poll for leader trades: "trades" or "activity" (default: "trades") */
  dataSource?: "trades" | "activity";
  pollingIntervalMs: number;
  maxMarketsToTrack: number;
  blocklist: {
    conditionIds: string[];
    tokenIds: string[];
  };
  pricing: {
    maxBuyPrice: number;
    minSellPrice: number;
  };
  sizing: {
    multiplier: number;
    minSize: number;
    maxSize: number;
    maxTotalPrice?: number;
  };
}

export interface StrategyConfig {
  type: "copyTrader";
  copyTrader: CopyTraderConfig;
}

export interface LoggingConfig {
  level: "debug" | "info" | "warn" | "error";
  journalPath: string;
}

export interface BotConfig {
  paper: boolean;
  debug: boolean;
  strategy: StrategyConfig;
  logging: LoggingConfig;
}

export interface EnvConfig {
  privateKey: string;
  funderAddress: string;
  signatureType: number;
  clobHost: string;
  dataApiHost: string;
  configPath: string;
}
