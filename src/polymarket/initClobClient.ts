import { ClobClient } from "@polymarket/clob-client";
import { Wallet } from "@ethersproject/wallet";
import type { BotConfig, EnvConfig } from "../config/types.ts";

const POLYGON_CHAIN_ID = 137;

export interface PolymarketClients {
  clobClient: ClobClient;
  wallet: Wallet;
}

export async function initClobClient(
  envConfig: EnvConfig,
  botConfig: BotConfig,
): Promise<PolymarketClients> {
  const wallet = new Wallet(envConfig.privateKey);
  const walletAddress = await wallet.getAddress();

  if (botConfig.debug) {
    console.log("[ClobClient] Host:", envConfig.clobHost);
    console.log("[ClobClient] Wallet:", walletAddress);
    console.log("[ClobClient] Funder:", envConfig.funderAddress);
  }

  // First create unauthenticated client to derive API key
  const unauthClient = new ClobClient(
    envConfig.clobHost,
    POLYGON_CHAIN_ID,
    wallet,
  );

  // Try to derive existing API key first, then create if needed
  let creds;
  try {
    if (botConfig.debug) {
      console.log("[ClobClient] Deriving API key...");
    }
    creds = await unauthClient.deriveApiKey();
    if (botConfig.debug) {
      console.log("[ClobClient] API key derived successfully");
    }
  } catch (deriveErr) {
    if (botConfig.debug) {
      console.log(
        "[ClobClient] Derive failed, attempting to create API key...",
      );
    }
    try {
      creds = await unauthClient.createApiKey();
      if (botConfig.debug) {
        console.log("[ClobClient] API key created successfully");
      }
    } catch (createErr) {
      console.error("[ClobClient] Failed to create/derive API key");
      console.error(
        "[ClobClient] Make sure your wallet has an active Polymarket account",
      );
      console.error(
        "[ClobClient] Visit https://polymarket.com and connect your wallet first",
      );
      throw createErr;
    }
  }

  // Create authenticated client with full credentials
  const clobClient = new ClobClient(
    envConfig.clobHost,
    POLYGON_CHAIN_ID,
    wallet,
    creds,
    envConfig.signatureType,
    envConfig.funderAddress,
  );

  return { clobClient, wallet };
}
