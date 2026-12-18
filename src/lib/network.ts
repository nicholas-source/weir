// Where Weir lives on Stellar testnet. Addresses come from deployments/testnet.json, which the
// round-trip script writes; the oracle and token addresses are verified in docs/CONTEXT.md.
import deployment from "../../deployments/testnet.json";

export const NETWORK = {
  name: "Stellar testnet",
  passphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  explorer: "https://stellar.expert/explorer/testnet",
} as const;

export const CONTRACTS = {
  vault: deployment.vault,
  usdc: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  fiatOracle: "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W",
  cexOracle: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
} as const;

/** The series offered to buyers, widest protection first: the first screen opens on the first. */
export const PUBLIC_SERIES = [deployment.public_series_wide.id, deployment.public_series.id] as const;

/** The series the first screen quotes from, and the cover its receipt shows. */
export const FEATURED = {
  series: PUBLIC_SERIES[0],
  notional: 50_000,
  receiptCover: deployment.round_trip.cover,
} as const;

/** Simulations need a source account; any existing testnet account works. Reads never sign. */
export const READER = deployment.admin;

export const ORACLE_DECIMALS = 14;
export const TOKEN_DECIMALS = 7;
export const SLOT_SECONDS = 300;

/** Testnet accounts this project controls (deployments/testnet.json): covers they own are labelled. */
const PROJECT_ACCOUNTS = new Set<string>(deployment.project_accounts.addresses);
export const isProjectAccount = (address: string) => PROJECT_ACCOUNTS.has(address);
