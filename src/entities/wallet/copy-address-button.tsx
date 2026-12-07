"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import type { Address } from "viem";

import { Button } from "@/shared/ui/button";

export function CopyAddressButton({ address }: { address: Address }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        onClick={copyAddress}
        aria-label="Copy wallet address"
      >
        {status === "copied" ? (
          <Check aria-hidden="true" />
        ) : (
          <Copy aria-hidden="true" />
        )}
        {status === "copied" ? "Copied" : "Copy address"}
      </Button>
      <span
        role="status"
        className={status === "error" ? "text-xs text-destructive" : "sr-only"}
      >
        {status === "copied"
          ? "Wallet address copied."
          : status === "error"
            ? "Copy failed. You can select the address to copy it."
            : ""}
      </span>
    </div>
  );
}
