import { cn } from "@/shared/lib/utils";

function EthereumMark() {
  return (
    <svg
      viewBox="0 0 24 36"
      className="h-8 w-5"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 0 0 20l12 7 12-7L12 0Z" opacity=".55" />
      <path d="M12 0v27l12-7L12 0Z" />
      <path d="m0 22 12 14 12-14-12 7-12-7Z" opacity=".55" />
      <path d="M12 29v7l12-14-12 7Z" />
    </svg>
  );
}

export function AssetIcon({
  symbol,
  chainId,
}: {
  symbol: string;
  chainId: number;
}) {
  return (
    <span
      className="relative inline-flex size-10 shrink-0 min-[375px]:size-12 sm:size-14"
      aria-hidden="true"
    >
      <span
        className={cn(
          "flex size-full items-center justify-center rounded-full",
          symbol === "ETH"
            ? "bg-token-eth text-token-eth-foreground"
            : "bg-token-usdc text-token-usdc-foreground",
        )}
      >
        {symbol === "ETH" ? (
          <EthereumMark />
        ) : (
          <svg
            viewBox="0 0 40 40"
            className="size-10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M11 7a16 16 0 0 0 0 26M29 7a16 16 0 0 1 0 26M25 14c-1-2-3-3-5-3-3 0-5 2-5 4 0 7 11 3 11 10 0 3-3 5-6 5-3 0-5-1-6-4M20 7v26" />
          </svg>
        )}
      </span>
      <span
        className={cn(
          "absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full border-2 border-wallet-surface text-token-usdc-foreground",
          chainId === 1 ? "bg-network-ethereum" : "bg-network-arbitrum",
        )}
      >
        {chainId === 1 ? (
          <span className="flex scale-[0.35] items-center justify-center">
            <EthereumMark />
          </span>
        ) : (
          <svg
            viewBox="0 0 20 20"
            className="size-3"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 3h4l6 13h-4L10 7l-4 9H2L8 3Z" />
            <path d="m9 12 2 4H8l1-4Z" opacity=".55" />
          </svg>
        )}
      </span>
    </span>
  );
}
