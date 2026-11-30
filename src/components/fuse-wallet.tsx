import "@rainbow-me/rainbowkit/styles.css";
import { getDefaultConfig, RainbowKitProvider, darkTheme } from "@rainbow-me/rainbowkit";
import { WagmiProvider } from "wagmi";
import { fuse } from "wagmi/chains";
import { useState, type ReactNode } from "react";

export function FuseWallet({ children }: { children: ReactNode }) {
  const [config] = useState(() => getDefaultConfig({
    appName: "Kuibii", projectId: "2acf1c5786097ba19d8f61c8f74619c7", chains: [fuse], ssr: false,
  }));
  return <WagmiProvider config={config}><RainbowKitProvider theme={darkTheme()} initialChain={fuse}>{children}</RainbowKitProvider></WagmiProvider>;
}