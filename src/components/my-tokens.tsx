import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, usePublicClient, useSignMessage } from "wagmi";
import { fuse } from "wagmi/chains";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { erc20Abi, formatUnits, type Address } from "viem";
import { ArrowUpRight, Coins, Copy, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FuseWallet } from "./fuse-wallet";
import { listCreatedTokens, listReceivedTokens } from "@/lib/wallet-tokens.functions";
import { walletCredential, walletMessage } from "@/lib/wallet-proof";

type Token = { address: string; name: string; symbol: string; campaignId: string | null; transaction: string | null; createdAt: string | null };
const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
const explorer = "https://explorer.fuse.io";

function TokenPocket() {
  const { address, isConnected, chainId } = useAccount();
  const [tab, setTab] = useState("created");
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const { signMessageAsync } = useSignMessage();
  const client = usePublicClient({ chainId: fuse.id });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const loadCreated = useServerFn(listCreatedTokens);
  const loadReceived = useServerFn(listReceivedTokens);
  const created = useQuery({ queryKey: ["created-tokens", address], queryFn: () => { if (!address) throw new Error("Connect wallet"); return loadCreated({ data: { wallet: address } }); }, enabled: !!address, staleTime: 15000 });
  const received = useQuery({ queryKey: ["received-tokens", address], queryFn: () => { if (!address) throw new Error("Connect wallet"); return loadReceived({ data: { wallet: address } }); }, enabled: !!address, staleTime: 15000 });
  const tokens: Token[] = tab === "created"
    ? (created.data ?? []).map((t) => ({ address: t.contract_address, name: t.name, symbol: t.symbol, campaignId: t.campaign_id, transaction: t.transaction_hash, createdAt: t.created_at }))
    : (received.data?.tokens ?? []).map((t) => ({ address: t.address, name: t.name, symbol: t.symbol, campaignId: null, transaction: null, createdAt: null }));
  const selected = tokens.find((t) => t.address === selectedAddress) ?? tokens[0];
  const details = useQuery({
    queryKey: ["wallet-token-details", address, selected?.address], enabled: !!address && !!selected && !!client,
    queryFn: async () => {
      if (!client || !address || !selected) throw new Error("Select a token");
      const contract = { address: selected.address as Address, abi: erc20Abi };
      const [balance, supply, decimals, name, symbol] = await Promise.all([
        client.readContract({ ...contract, functionName: "balanceOf", args: [address] }),
        client.readContract({ ...contract, functionName: "totalSupply" }),
        client.readContract({ ...contract, functionName: "decimals" }),
        client.readContract({ ...contract, functionName: "name" }),
        client.readContract({ ...contract, functionName: "symbol" }),
      ]);
      return { balance: formatUnits(balance, decimals), supply: formatUnits(supply, decimals), decimals, name, symbol };
    }, staleTime: 15000, retry: 1,
  });
  const busy = tab === "created" ? created.isLoading : received.isLoading;
  const error = tab === "created" ? (created.isError ? "Could not load created tokens. Try again." : null) : (received.isError ? "Could not load received tokens. Try again." : received.data?.error);
  async function openManagement(token: Token) {
    if (!address || !token.campaignId) return;
    setOpening(true);
    try {
      const issuedAt = Date.now();
      const signature = await signMessageAsync({ message: walletMessage(address, issuedAt) });
      sessionStorage.setItem(`kuibii-wallet-access-${token.campaignId}`, walletCredential(address, issuedAt, signature));
      await navigate({ to: "/c/$id/manage", params: { id: token.campaignId }, search: {} });
    } catch { toast.error("Creator access was not approved. No funds were moved."); }
    finally { setOpening(false); }
  }
  const copy = async (value: string) => { try { await navigator.clipboard.writeText(value); toast.success("Copied"); } catch { toast.error("Could not copy address."); } };

  return <div className="mx-auto max-w-6xl px-6 pb-24">
    <div className="flex flex-wrap items-end justify-between gap-6 border-b border-border py-8">
      <div><p className="mb-3 font-mono text-xs text-success">FUSE · CHAIN 122</p><h1 className="text-4xl font-bold">My Tokens</h1></div>
      <ConnectButton chainStatus="icon" showBalance={false} />
    </div>
    {!isConnected || !address ? <div className="flex flex-col items-center gap-5 py-20 text-center">
      <Wallet className="h-12 w-12 text-primary" aria-hidden="true" /><h2 className="text-2xl font-bold">Your tokens, your wallet</h2>
      <p className="max-w-md text-muted-foreground">Connect your wallet to see tokens you created and ERC-20 tokens you hold on Fuse.</p>
      <ConnectButton chainStatus="icon" showBalance={false} />
    </div> : <>
      {chainId !== fuse.id && <p className="mt-4 text-sm text-muted-foreground">Balances are read from Fuse. Switch to Fuse before managing your token.</p>}
      <div className="flex items-center justify-between gap-3 py-6">
        <Tabs value={tab} onValueChange={(value) => { setTab(value); setSelectedAddress(null); }}>
          <TabsList><TabsTrigger value="created">Created ({created.data?.length ?? "—"})</TabsTrigger><TabsTrigger value="received">Received ({received.data?.tokens.length ?? "—"})</TabsTrigger></TabsList>
        </Tabs>
        <Button variant="ghost" size="icon" aria-label="Refresh tokens" title="Refresh tokens" disabled={created.isFetching || received.isFetching || details.isFetching} onClick={() => { qc.invalidateQueries({ queryKey: ["created-tokens", address] }); qc.invalidateQueries({ queryKey: ["received-tokens", address] }); qc.invalidateQueries({ queryKey: ["wallet-token-details", address] }); }}><RefreshCw className="h-4 w-4" /></Button>
      </div>
      {busy ? <p className="py-12 font-mono text-sm text-muted-foreground" role="status">Loading Fuse tokens…</p> : error ? <p className="py-12 text-destructive" role="alert">{error}</p> : !tokens.length ? <div className="space-y-4 py-16 text-center">
        <Coins className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" /><h2 className="text-xl font-bold">{tab === "created" ? "No linked Kuibii deployments yet" : "No ERC-20 balances found on Fuse"}</h2>
        {tab === "created" && <Button asChild><Link to="/">Create Value</Link></Button>}
      </div> : <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1 lg:max-h-[600px]" aria-label="Token list">
          {tokens.map((token) => <Button key={token.address} variant="outline" aria-pressed={selected?.address === token.address} onClick={() => setSelectedAddress(token.address)} className={`h-auto min-h-20 w-full justify-start gap-4 whitespace-normal px-4 py-4 text-left ${selected?.address === token.address ? "border-primary bg-accent" : "border-border"}`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-border font-mono text-primary" aria-hidden="true">{token.symbol.slice(0, 2)}</span>
            <span className="min-w-0 flex-1"><span className="block break-words font-bold">{token.name}</span><span className="mt-1 block font-mono text-xs text-muted-foreground">{token.symbol} · {short(token.address)}</span></span><ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>)}
        </div>
        {selected && <section className="min-w-0 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0" aria-label="Selected token">
          <p className="font-mono text-xs text-success">ERC-20 · Fuse</p>
          <h2 className="mt-3 break-words text-3xl font-bold">{details.data?.name ?? selected.name}</h2><p className="mt-1 font-mono text-muted-foreground">{details.data?.symbol ?? selected.symbol}</p>
          {details.isLoading && <p className="mt-6 text-sm text-muted-foreground" role="status">Reading live balances…</p>}
          {details.isError && <p className="mt-6 text-sm text-destructive" role="alert">Live balances are unavailable. Refresh to retry.</p>}
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-7">
            <div><dt className="text-xs text-muted-foreground">Your balance</dt><dd className="mt-2 break-all font-mono text-2xl text-primary">{details.data?.balance ?? "—"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Total supply</dt><dd className="mt-2 break-all font-mono text-2xl">{details.data?.supply ?? "—"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Decimals</dt><dd className="mt-2 font-mono">{details.data?.decimals ?? "—"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Network</dt><dd className="mt-2 text-success">Fuse</dd></div>
          </dl>
          <div className="mt-8 border-t border-border pt-5"><p className="text-xs text-muted-foreground">Contract address</p><div className="mt-2 flex items-start gap-2"><code className="min-w-0 flex-1 break-all text-xs">{selected.address}</code><Button variant="ghost" size="icon" aria-label="Copy contract address" title="Copy contract address" onClick={() => copy(selected.address)}><Copy className="h-4 w-4" /></Button></div></div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="outline" asChild><a href={`${explorer}/token/${selected.address}`} target="_blank" rel="noreferrer">Fuse Explorer<ArrowUpRight className="h-4 w-4" /></a></Button>
            {selected.campaignId && <Button disabled={opening || chainId !== fuse.id} onClick={() => openManagement(selected)}><ShieldCheck className="h-4 w-4" />{opening ? "Confirm in your wallet…" : "Manage token"}</Button>}
          </div>
          {selected.transaction && <a className="mt-5 inline-flex items-center gap-1 text-xs text-muted-foreground underline" href={`${explorer}/tx/${selected.transaction}`} target="_blank" rel="noreferrer">Deployment transaction<ArrowUpRight className="h-3 w-3" /></a>}
        </section>}
      </div>}
      {tab === "received" && <p className="mt-8 text-xs text-muted-foreground">Positive Fuse ERC-20 balances, including tokens you minted yourself. Discovery may lag recent transfers.</p>}
    </>}
  </div>;
}

export default function MyTokens() { return <FuseWallet><TokenPocket /></FuseWallet>; }