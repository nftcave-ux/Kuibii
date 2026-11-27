import "@rainbow-me/rainbowkit/styles.css";
import { ConnectButton, getDefaultConfig, RainbowKitProvider, darkTheme } from "@rainbow-me/rainbowkit";
import { WagmiProvider, useAccount, useDeployContract, useWaitForTransactionReceipt } from "wagmi";
import { fuse } from "wagmi/chains";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FUSE_TOKEN_ABI, FUSE_TOKEN_BYTECODE } from "@/lib/fuse-token";

const EXPLORER = "https://explorer.fuse.io";

function Deployer({ campaignId, name, symbol }: { campaignId: string; name: string; symbol: string }) {
  const storeKey = `kuibii-deployed-${campaignId}`;
  const { isConnected, chainId } = useAccount();
  const { deployContract, data: hash, isPending, error, reset } = useDeployContract();
  const receipt = useWaitForTransactionReceipt({ hash, chainId: fuse.id });
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => { setSaved(localStorage.getItem(storeKey)); }, [storeKey]);
  const address = receipt.data?.contractAddress ?? saved;
  useEffect(() => { if (receipt.data?.contractAddress) localStorage.setItem(storeKey, receipt.data.contractAddress); }, [receipt.data, storeKey]);

  return (
    <div className="space-y-3">
      <ConnectButton chainStatus="icon" showBalance={false} />
      {address ? (
        <p className="text-sm">✅ Token live on Fuse: <a className="font-mono text-primary underline break-all" href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer">{address}</a></p>
      ) : isConnected ? (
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
      <p className="text-xs text-muted-foreground">1,000,000 {symbol} with 18 decimals are minted to your wallet, and you own the contract. A small FUSE gas fee applies.</p>
    </div>
  );
}

export default function FuseDeploy(props: { campaignId: string; name: string; symbol: string }) {
  // Created only when this ClientOnly wallet view mounts. The app's root
  // QueryClientProvider supplies React Query to Wagmi and RainbowKit.
  const [config] = useState(() => getDefaultConfig({
    appName: "Kuibii",
    // WalletConnect / Reown project IDs are public identifiers.
    projectId: "2acf1c5786097ba19d8f61c8f74619c7",
    chains: [fuse],
    ssr: false,
  }));
  return (
    <WagmiProvider config={config}>
      <RainbowKitProvider theme={darkTheme()} initialChain={fuse}>
        <Deployer {...props} />
      </RainbowKitProvider>
    </WagmiProvider>
  );
}
