import { verifyMessage, type Address, type Hex } from "viem";

export const WALLET_PROOF_TTL = 10 * 60 * 1000;
export function walletMessage(address: string, issuedAt: number) {
  return `Kuibii creator access on Fuse (chain 122)\nWallet: ${address.toLowerCase()}\nIssued at: ${issuedAt}\nValid for 10 minutes. This signature does not transfer funds.`;
}
export function walletCredential(address: string, issuedAt: number, signature: string) {
  return `wallet:${address.toLowerCase()}:${issuedAt}:${signature}`;
}
export async function verifyWalletCredential(credential: string, expected: string, now = Date.now()) {
  const [prefix, address, timestamp, signature, extra] = credential.split(":");
  const issuedAt = Number(timestamp);
  if (prefix !== "wallet" || extra !== undefined || !address || !signature || !/^0x[0-9a-fA-F]{40}$/.test(address) || !/^0x[0-9a-fA-F]{130}$/.test(signature) || address.toLowerCase() !== expected.toLowerCase() || !Number.isSafeInteger(issuedAt) || issuedAt > now || now - issuedAt >= WALLET_PROOF_TTL) return false;
  try {
    return await verifyMessage({ address: address as Address, message: walletMessage(address, issuedAt), signature: signature as Hex });
  } catch { return false; }
}