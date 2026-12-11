import type { Metadata } from "next";

import { UniswapPositions } from "@/features/uniswap-positions/uniswap-positions";

export const metadata: Metadata = { title: "Liquidity Pools" };

export default function PositionsPage() {
  return <UniswapPositions />;
}
