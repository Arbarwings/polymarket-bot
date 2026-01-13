# Polymarket Trading Bot

A high-speed Polymarket trading bot built with Bun and TypeScript. Currently supports a **copy-trader** strategy that replicates trades from a specified wallet address.

## Features

- **Fast WebSocket integration** for real-time market data
- **Copy-trader strategy** with configurable price caps/floors and size multipliers
- **Auto-discovery** of markets from leader trades
- **Blocklist support** for markets and tokens
- **Paper trading mode** for testing without real trades
- **Journaling** of all simulated trades in paper mode

## Prerequisites

- [Bun](https://bun.sh) v1.0+
- A Polymarket account with:
  - Your private key (from MetaMask or exported from https://reveal.magic.link/polymarket for email login)
  - Your Polymarket profile/funder address

## Installation

```bash
bun install
```

## Configuration

1. Copy the environment example file:

```bash
cp .env.example .env
```

2. Edit `.env` with your credentials:

```env
BOT_CONFIG_PATH=./config.json
POLYMARKET_PRIVATE_KEY=0x_your_private_key_here
POLYMARKET_FUNDER_ADDRESS=0x_your_polymarket_profile_address
POLYMARKET_SIGNATURE_TYPE=1
```

3. Copy and customize the config file:

```bash
cp config.example.json config.json
```

4. Edit `config.json` with your settings:

```json
{
  "paper": true,
  "debug": false,
  "strategy": {
    "type": "copyTrader",
    "copyTrader": {
      "leaderAddress": "0x_leader_wallet_to_copy",
      "pollingIntervalMs": 1000,
      "maxMarketsToTrack": 50,
      "blocklist": {
        "conditionIds": [],
        "tokenIds": []
      },
      "pricing": {
        "maxBuyPrice": 0.95,
        "minSellPrice": 0.05
      },
      "sizing": {
        "multiplier": 1.0,
        "minSize": 1,
        "maxSize": 1000
      }
    }
  },
  "logging": {
    "level": "info",
    "journalPath": "./logs/journal.jsonl"
  }
}
```

## Usage

### Paper Trading (Recommended for Testing)

Set `"paper": true` in your config.json, then:

```bash
bun run start
```

Paper mode simulates trades and logs them to `./logs/journal.jsonl` without placing real orders.

### Live Trading

> **Warning**: Live trading uses real funds. Start with small amounts and monitor closely.

Set `"paper": false` in your config.json, then:

```bash
bun run start
```

### Development Mode

Watch for file changes and auto-restart:

```bash
bun run dev
```

### Run Tests

```bash
bun test
```

## Configuration Reference

### Copy-Trader Strategy

| Setting                  | Description                                              |
| ------------------------ | -------------------------------------------------------- |
| `leaderAddress`          | Wallet address of the trader to copy                     |
| `pollingIntervalMs`      | How often to check for new leader trades (ms), min: 50ms |
| `maxMarketsToTrack`      | Maximum number of markets to auto-discover               |
| `blocklist.conditionIds` | Markets to never trade (by condition ID)                 |
| `blocklist.tokenIds`     | Tokens to never trade (by token ID)                      |
| `pricing.maxBuyPrice`    | Maximum price for BUY orders (0.01-0.99)                 |
| `pricing.minSellPrice`   | Minimum price for SELL orders (0.01-0.99)                |
| `sizing.multiplier`      | Size multiplier (e.g., 0.5 = half size, 2.0 = double)    |
| `sizing.minSize`         | Minimum order size                                       |
| `sizing.maxSize`         | Maximum order size                                       |

### Price Rules

The bot uses a **cap/floor** pricing strategy:

- **BUY orders**: Uses `min(leaderPrice, maxBuyPrice)` - you never pay more than your cap
- **SELL orders**: Uses `max(leaderPrice, minSellPrice)` - you never sell for less than your floor

All prices are rounded to the market's tick size.

### Rate Limits

The bot polls the Polymarket Data API `/trades` endpoint which has a rate limit of **200 requests per 10 seconds** (20 req/s). This means the minimum safe `pollingIntervalMs` is **50ms**.

| Polling Interval | Requests/sec | Safety Margin |
| ---------------- | ------------ | ------------- |
| 50ms             | 20           | At limit      |
| 100ms            | 10           | 2x headroom   |
| 200ms            | 5            | 4x headroom   |
| 500ms            | 2            | 10x headroom  |
| 1000ms (default) | 1            | 20x headroom  |

> **Note**: Polymarket uses throttling rather than hard rejection, so exceeding the limit will delay requests rather than drop them.
>
> See the [Polymarket Rate Limits documentation](https://docs.polymarket.com/quickstart/introduction/rate-limits) for more details.

## Architecture

```
src/
├── index.ts           # Entrypoint
├── config/            # Configuration loading
├── polymarket/        # Polymarket API clients
│   ├── initClobClient.ts    # CLOB client initialization
│   ├── marketWs.ts          # WebSocket client for market data
│   ├── marketMetadata.ts    # Market metadata cache
│   └── leaderWatcher.ts     # Leader trade polling
├── strategies/        # Trading strategies
│   └── copyTrader.ts        # Copy-trader implementation
├── broker/            # Order execution
│   ├── realBroker.ts        # Real order placement
│   └── paperBroker.ts       # Simulated trading
└── util/              # Utilities
    └── price.ts             # Price calculations
```

## License

MIT
