import type { BotConfig, EnvConfig } from "./types.ts";

export function loadEnvConfig(): EnvConfig {
  const privateKey = process.env.POLYMARKET_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error("POLYMARKET_PRIVATE_KEY is required in environment");
  }

  const funderAddress = process.env.POLYMARKET_FUNDER_ADDRESS;
  if (!funderAddress) {
    throw new Error("POLYMARKET_FUNDER_ADDRESS is required in environment");
  }

  const signatureType = parseInt(
    process.env.POLYMARKET_SIGNATURE_TYPE ?? "1",
    10
  );

  const clobHost =
    process.env.POLYMARKET_CLOB_HOST ?? "https://clob.polymarket.com";
  const dataApiHost =
    process.env.POLYMARKET_DATA_API_HOST ?? "https://data-api.polymarket.com";

  const configPath = process.env.BOT_CONFIG_PATH ?? "./config.json";

  return {
    privateKey,
    funderAddress,
    signatureType,
    clobHost,
    dataApiHost,
    configPath,
  };
}

export async function loadBotConfig(configPath: string): Promise<BotConfig> {
  const file = Bun.file(configPath);
  const exists = await file.exists();

  if (!exists) {
    throw new Error(`Config file not found: ${configPath}`);
  }

  const text = await file.text();
  const config = JSON.parse(text) as BotConfig;

  // Basic validation
  if (typeof config.paper !== "boolean") {
    throw new Error("config.paper must be a boolean");
  }

  if (!config.strategy?.type) {
    throw new Error("config.strategy.type is required");
  }

  if (config.strategy.type === "copyTrader") {
    const ct = config.strategy.copyTrader;
    if (!ct?.leaderAddress) {
      throw new Error("config.strategy.copyTrader.leaderAddress is required");
    }
    if (typeof ct.pollingIntervalMs !== "number" || ct.pollingIntervalMs < 100) {
      throw new Error(
        "config.strategy.copyTrader.pollingIntervalMs must be >= 100"
      );
    }
  }

  return config;
}
