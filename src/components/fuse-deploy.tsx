import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useDeployContract, useWaitForTransactionReceipt, useSignMessage } from "wagmi";
import { fuse } from "wagmi/chains";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FUSE_TOKEN_ABI, FUSE_TOKEN_BYTECODE } from "@/lib/fuse-token";
import { FuseWallet } from "./fuse-wallet";
import { useServerFn } from "@tanstack/react-start";
import { registerTokenDeployment } from "@/lib/wallet-tokens.functions";
import { useQuery } from "@tanstack/react-query";
import { listCreatedTokens } from "@/lib/wallet-tokens.functions";
import { walletCredential, walletMessage } from "@/lib/wallet-proof";

const EXPLORER = "https://explorer.fuse.io";

function Deployer({ campaignId, name, symbol, manageKey }: { campaignId: string; name: string; symbol: string; manageKey: string }) {
  const storeKey = `kuibii-deployed-${campaignId}`;
  const { isConnected, chainId, address: wallet } = useAccount();
  const { deployContract, data: hash, isPending, error, reset } = useDeployContract();
  const receipt = useWaitForTransactionReceipt({ hash, chainId: fuse.id });
  const [saved, setSaved] = useState<string | null>(null);
  const [savedHash, setSavedHash] = useState("");
  const [syncError, setSyncError] = useState(false);
  const [synced, setSynced] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const register = useServerFn(registerTokenDeployment);
  const { signMessageAsync } = useSignMessage();
  const loadCreated = useServerFn(listCreatedTokens);
  const registry = useQuery({ queryKey: ["created-tokens", wallet], queryFn: () => { if (!wallet) throw new Error("Connect wallet"); return loadCreated({ data: { wallet } }); }, enabled: !!wallet });
  const registered = registry.data?.find((t) => t.campaign_id === campaignId);
  useEffect(() => { setSaved(localStorage.getItem(storeKey)); }, [storeKey]);
  useEffect(() => { setSavedHash(localStorage.getItem(`${storeKey}-tx`) ?? ""); }, [storeKey]);
  const address = registered?.contract_address ?? receipt.data?.contractAddress ?? saved;
  useEffect(() => { if (receipt.data?.contractAddress) localStorage.setItem(storeKey, receipt.data.contractAddress); }, [receipt.data, storeKey]);
  useEffect(() => { if (hash) { localStorage.setItem(`${storeKey}-tx`, hash); setSavedHash(hash); } }, [hash, storeKey]);
  async function linkDeployment() {
    if (!wallet) return;
    setSyncing(true); setSyncError(false);
    try {
      const issuedAt = Date.now();
      const signature = await signMessageAsync({ message: walletMessage(wallet, issuedAt) });
      await register({ data: { id: campaignId, key: manageKey, hash: savedHash, proof: walletCredential(wallet, issuedAt, signature) } });
      setSynced(true); await registry.refetch();
    } catch { setSyncError(true); }
    finally { setSyncing(false); }
  }

  return (
    <div className="space-y-3">
      <ConnectButton chainStatus="icon" showBalance={false} />
      {address ? (
        <p className="text-sm">✅ Token live on Fuse: <a className="font-mono text-primary underline break-all" href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer">{address}</a></p>
      ) : isConnected && !registry.isLoading ? (
        <>
          <Button disabled={isPending || receipt.isLoading || chainId !== fuse.id}
            onClick={() => { reset(); deployContract({ abi: FUSE_TOKEN_ABI, bytecode: FUSE_TOKEN_BYTECODE, args: [name, symbol], chainId: fuse.id }); }}>
            {isPending ? "Confirm in your wallet…" : receipt.isLoading ? "Deploying on Fuse…" : `Deploy ${symbol} on Fuse`}
          </Button>
          {chainId !== fuse.id && <p className="text-xs text-muted-foreground">Switch your wallet to the Fuse network.</p>}
          {hash && <p className="text-xs"><a className="text-primary underline" href={`${EXPLORER}/tx/${hash}`} target="_blank" rel="noreferrer">View transaction</a></p>}
          {error && <p className="text-xs text-destructive">{error.message.split("\n")[0]}</p>}
        </>
      ) : null}
      {(synced || registered) && <p className="text-xs text-success">Linked to My Tokens.</p>}
      {syncing && <p className="text-xs text-muted-foreground">Saving to My Tokens…</p>}
      {address && !synced && !registered && !syncing && <div className="space-y-2">
        <label className="block text-xs text-muted-foreground" htmlFor={`tx-${campaignId}`}>Deployment transaction hash</label>
        <input id={`tx-${campaignId}`} className="w-full rounded border border-input bg-background px-3 py-2 font-mono text-xs" value={savedHash} onChange={(e) => setSavedHash(e.target.value)} placeholder="0x…" />
        <Button variant="outline" size="sm" disabled={!wallet || chainId !== fuse.id || !/^0x[0-9a-fA-F]{64}$/.test(savedHash)} onClick={linkDeployment}>Link to My Tokens</Button>
        <p className="text-xs text-muted-foreground">Confirm with the creator wallet. Signing does not move funds.</p>
      </div>}
      {syncError && <p className="text-xs text-destructive">Could not link this deployment. Check the transaction hash and retry.</p>}
      <p className="text-xs text-muted-foreground">1,000,000 {symbol} with 18 decimals are minted to your wallet, and you own the contract. A small FUSE gas fee applies.</p>
    </div>
  );
}

export default function FuseDeploy(props: { campaignId: string; name: string; symbol: string; manageKey: string }) {
  return <FuseWallet><Deployer {...props} /></FuseWallet>;
}
