import { describe, expect, it } from "bun:test";
import { privateKeyToAccount } from "viem/accounts";
import { verifyWalletCredential, walletCredential, walletMessage, WALLET_PROOF_TTL } from "../src/lib/wallet-proof";

// Public, disposable test keys; never used for real wallets or funds.
const alice = privateKeyToAccount(`0x${"11".repeat(32)}`);
const bob = privateKeyToAccount(`0x${"22".repeat(32)}`);
const now = 1806537600000;
async function proof() {
  return walletCredential(alice.address, now, await alice.signMessage({ message: walletMessage(alice.address, now) }));
}
describe("creator wallet authorization", () => {
  it("accepts the registered creator's signature", async () => { expect(await verifyWalletCredential(await proof(), alice.address, now + 1)).toBe(true); });
  it("rejects another connected wallet", async () => { expect(await verifyWalletCredential(await proof(), bob.address, now + 1)).toBe(false); });
  it("rejects a forged creator address", async () => { const signature = await bob.signMessage({ message: walletMessage(alice.address, now) }); expect(await verifyWalletCredential(walletCredential(alice.address, now, signature), alice.address, now)).toBe(false); });
  it("expires access after exactly ten minutes", async () => { expect(WALLET_PROOF_TTL).toBe(600000); expect(await verifyWalletCredential(await proof(), alice.address, now + 600000)).toBe(false); });
  it("rejects future timestamps", async () => { expect(await verifyWalletCredential(await proof(), alice.address, now - 1)).toBe(false); });
  it("rejects malformed credentials", async () => { expect(await verifyWalletCredential("wallet:invalid", alice.address, now)).toBe(false); });
});