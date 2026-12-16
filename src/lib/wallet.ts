// Browser wallets through the Stellar Wallets Kit, loaded only when someone asks to connect so the
// first screen stays light. Our own UI lists the wallets; the kit's built-in modal is not used.
import type { ISupportedWallet } from "@creit.tech/stellar-wallets-kit/types";
import { NETWORK } from "./network";

type Kit = typeof import("@creit.tech/stellar-wallets-kit/sdk").StellarWalletsKit;

let kit: Promise<Kit> | null = null;

/** Browser-wallet modules only: no WalletConnect, hardware or EVM bridges on testnet. */
function load(): Promise<Kit> {
  kit ??= (async () => {
    const [{ StellarWalletsKit }, types, varial, xbull, albedo, lobstr, hana, rabet] = await Promise.all([
      import("@creit.tech/stellar-wallets-kit/sdk"),
      import("@creit.tech/stellar-wallets-kit/types"),
      import("@creit.tech/stellar-wallets-kit/modules/varial"),
      import("@creit.tech/stellar-wallets-kit/modules/xbull"),
      import("@creit.tech/stellar-wallets-kit/modules/albedo"),
      import("@creit.tech/stellar-wallets-kit/modules/lobstr"),
      import("@creit.tech/stellar-wallets-kit/modules/hana"),
      import("@creit.tech/stellar-wallets-kit/modules/rabet"),
    ]);
    StellarWalletsKit.init({
      modules: [
        new varial.VarialModule(),
        new xbull.xBullModule(),
        new albedo.AlbedoModule(),
        new lobstr.LobstrModule(),
        new hana.HanaModule(),
        new rabet.RabetModule(),
      ],
      network: types.Networks.TESTNET,
    });
    return StellarWalletsKit;
  })();
  return kit;
}

export type Wallet = Pick<ISupportedWallet, "id" | "name" | "icon" | "isAvailable" | "url">;

/** The kit's icons live on its own host and arrive after the list; the six we offer ship with the app. */
const LOCAL_ICONS = new Set(["varial", "xbull", "albedo", "lobstr", "hana", "rabet"]);
function localIcon(icon: string): string {
  const name = icon.match(/wallet-icons\/([a-z]+)\.png$/)?.[1];
  return name && LOCAL_ICONS.has(name) ? `/wallets/${name}.png` : icon;
}

export async function listWallets(): Promise<Wallet[]> {
  const k = await load();
  const all = await k.refreshSupportedWallets();
  return all.map(({ id, name, icon, isAvailable, url }) => ({ id, name, icon: localIcon(icon), isAvailable, url }));
}

/** Selects a wallet and asks it for the account's address. */
export async function connect(id: string): Promise<string> {
  const k = await load();
  k.setWallet(id);
  const { address } = await k.fetchAddress();
  return address;
}

export async function disconnect(): Promise<void> {
  if (kit) await (await kit).disconnect();
}

/** Asks the connected wallet to sign a testnet transaction. */
export async function sign(xdr: string, address: string): Promise<string> {
  const k = await load();
  const { signedTxXdr } = await k.signTransaction(xdr, { networkPassphrase: NETWORK.passphrase, address });
  return signedTxXdr;
}
