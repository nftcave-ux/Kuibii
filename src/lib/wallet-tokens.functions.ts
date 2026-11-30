import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createPublicClient, encodeDeployData, http, type Hex } from "viem";
import { fuse } from "viem/chains";
import type { Database } from "@/integrations/supabase/types";
import { FUSE_TOKEN_ABI, FUSE_TOKEN_BYTECODE } from "./fuse-token";
import { verifyWalletCredential } from "./wallet-proof";

const walletSchema = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
const hashSchema = z.string().regex(/^0x[0-9a-fA-F]{64}$/);

export const listCreatedTokens = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ wallet: walletSchema }).parse(input))
  .handler(async ({ data }) => {
    const url = process.env['SUPABASE_URL'];
    const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (!url || !key) throw new Error("Token service unavailable");
    const db = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: rows, error } = await db.from("wallet_tokens").select("campaign_id, contract_address, creator_address, transaction_hash, name, symbol, created_at").eq("creator_address", data.wallet.toLowerCase()).order("created_at", { ascending: false });
    if (error) throw new Error("Could not load created tokens");
    return rows ?? [];
  });

export const registerTokenDeployment = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), key: z.string().min(20).max(400), hash: hashSchema, proof: z.string().min(20).max(400) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: campaign, error: campaignError } = await db.from("campaigns").select("name, symbol, chain, manage_key_hash").eq("id", data.id).maybeSingle();
    if (campaignError || !campaign || campaign.chain !== "fuse") throw new Error("Invalid Fuse campaign");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data.key));
    const hashed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    const { data: existing, error: registryError } = await db.from("wallet_tokens").select("creator_address, transaction_hash").eq("campaign_id", data.id).maybeSingle();
    if (registryError) throw new Error("Token registry unavailable");
    if (hashed !== campaign.manage_key_hash && !(existing && await verifyWalletCredential(data.key, existing.creator_address))) throw new Error("Invalid creator access");
    if (existing) {
      if (existing.transaction_hash !== data.hash.toLowerCase()) throw new Error("This campaign already has a registered deployment");
      if (!(await verifyWalletCredential(data.proof, existing.creator_address))) throw new Error("Confirm access with the creator wallet");
      return { ok: true };
    }
    const client = createPublicClient({ chain: fuse, transport: http("https://rpc.fuse.io", { timeout: 15000, retryCount: 1 }) });
    const [tx, receipt] = await Promise.all([client.getTransaction({ hash: data.hash as Hex }), client.getTransactionReceipt({ hash: data.hash as Hex })]);
    const expected = encodeDeployData({ abi: FUSE_TOKEN_ABI, bytecode: FUSE_TOKEN_BYTECODE, args: [campaign.name, campaign.symbol] });
    if (receipt.status !== "success" || !receipt.contractAddress || tx.to !== null || tx.input.toLowerCase() !== expected.toLowerCase() || tx.from.toLowerCase() !== receipt.from.toLowerCase()) throw new Error("That transaction is not this token's successful Fuse deployment");
    if (!(await verifyWalletCredential(data.proof, tx.from))) throw new Error("Only the wallet that deployed this token can link it");
    const { error } = await db.from("wallet_tokens").insert({ campaign_id: data.id, contract_address: receipt.contractAddress.toLowerCase(), creator_address: tx.from.toLowerCase(), transaction_hash: data.hash.toLowerCase(), name: campaign.name, symbol: campaign.symbol });
    if (error) throw new Error("Could not save deployment. Retry linking the transaction.");
    return { ok: true };
  });

const indexedBalanceSchema = z.object({
  value: z.string().regex(/^\d+$/),
  token: z.object({ address_hash: walletSchema, name: z.string().nullable(), symbol: z.string().nullable(), decimals: z.string().nullable(), type: z.string() }),
});
export const listReceivedTokens = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ wallet: walletSchema }).parse(input))
  .handler(async ({ data }) => {
    try {
      const response = await fetch(`https://explorer.fuse.io/api/v2/addresses/${data.wallet}/token-balances`, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error("Indexer unavailable");
      const rows = z.array(indexedBalanceSchema).parse(await response.json());
      return { tokens: rows.filter((r) => r.token.type === "ERC-20" && BigInt(r.value) > 0n).map((r) => ({ address: r.token.address_hash, name: r.token.name ?? "Unknown token", symbol: r.token.symbol ?? "TOKEN", decimals: Math.min(255, Math.max(0, Number(r.token.decimals ?? 18) || 0)), indexedBalance: r.value })), error: null };
    } catch {
      return { tokens: [], error: "Fuse token discovery is temporarily unavailable. Try again shortly." };
    }
  });