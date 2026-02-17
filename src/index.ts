import { loadEnvConfig, loadBotConfig } from "./config/index.ts";
import { initClobClient } from "./polymarket/initClobClient.ts";
import { MarketWsClient } from "./polymarket/marketWs.ts";
import { MarketMetadataCache } from "./polymarket/marketMetadata.ts";
import { RealBroker } from "./broker/realBroker.ts";
import { PaperBroker } from "./broker/paperBroker.ts";
import { createCopyTraderStrategy } from "./strategies/copyTrader.ts";
import type { Strategy, StrategyContext } from "./strategies/strategy.ts";
import type { Broker } from "./broker/broker.ts";

async function main(): Promise<void> {
  console.log("=".repeat(50));
  console.log("Polymarket Trading Bot");
  console.log("=".repeat(50));

  // Load configuration
  console.log("[Boot] Loading configuration...");
  const envConfig = loadEnvConfig();
  const botConfig = await loadBotConfig(envConfig.configPath);

  console.log(`[Boot] Config loaded from: ${envConfig.configPath}`);
  console.log(`[Boot] Paper mode: ${botConfig.paper}`);
  console.log(`[Boot] Strategy: ${botConfig.strategy.type}`);
  console.log(`[Boot] Debug: ${botConfig.debug}`);

  // Initialize Polymarket clients
  console.log("[Boot] Initializing Polymarket clients...");
  const clients = await initClobClient(envConfig, botConfig);
  console.log(`[Boot] Wallet address: ${await clients.wallet.getAddress()}`);

  // Create market WebSocket client
  const marketWs = new MarketWsClient(
    {
      onConnect: () => {
        if (botConfig.debug) {
          console.log("[MarketWs] Connected");
        }
      },
      onDisconnect: (code, reason) => {
        console.log(`[MarketWs] Disconnected: ${code} ${reason}`);
      },
      onError: (err) => {
        console.error("[MarketWs] Error:", err);
      },
    },
    botConfig.debug,
  );

  // Create market metadata cache
  const metadataCache = new MarketMetadataCache(
    envConfig.clobHost,
    botConfig.debug,
  );

  // Create broker (paper or real)
  let broker: Broker;
  if (botConfig.paper) {
    broker = new PaperBroker(botConfig.logging.journalPath, botConfig.debug);
  } else {
    broker = new RealBroker(clients.clobClient, botConfig.debug);
  }

  console.log(`[Boot] Broker: ${broker.name}`);

  // Create strategy context
  const context: StrategyContext = {
    config: botConfig,
    envConfig,
    clients,
    marketWs,
    metadataCache,
    broker,
  };

  // Create strategy based on config
  let strategy: Strategy;
  switch (botConfig.strategy.type) {
    case "copyTrader":
      strategy = createCopyTraderStrategy(context);
      break;
    default:
      throw new Error(`Unknown strategy type: ${botConfig.strategy.type}`);
  }

  // Handle graceful shutdown
  let isShuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    console.log(`\n[Bot] Received ${signal}, shutting down...`);

    try {
      await strategy.stop();
      console.log("[Bot] Strategy stopped");
    } catch (err) {
      console.error("[Bot] Error during shutdown:", err);
    }

    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  // Start the strategy
  console.log("[Boot] Starting strategy...");
  await strategy.start();

  console.log("=".repeat(50));
  console.log("Bot is running. Press Ctrl+C to stop.");
  console.log("=".repeat(50));

  // Keep the process alive
  await new Promise(() => {});
}

main().catch((err) => {
  console.error("[Fatal] Bot crashed:", err);
  process.exit(1);
});
