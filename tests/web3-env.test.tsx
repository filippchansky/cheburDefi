import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_ARBITRUM_RPC_URL", "");
  vi.stubEnv("NEXT_PUBLIC_ETHEREUM_RPC_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("public RPC configuration", () => {
  it("allows separate HTTP(S) endpoints and blank fallbacks for both networks", async () => {
    vi.stubEnv("NEXT_PUBLIC_ETHEREUM_RPC_URL", "https://ethereum.test");
    vi.stubEnv("NEXT_PUBLIC_ARBITRUM_RPC_URL", "   ");
    const { env } = await import("@/shared/config/env");
    expect(env.NEXT_PUBLIC_ETHEREUM_RPC_URL).toBe("https://ethereum.test");
    expect(env.NEXT_PUBLIC_ARBITRUM_RPC_URL).toBeUndefined();
  });

  it.each(["NEXT_PUBLIC_ETHEREUM_RPC_URL", "NEXT_PUBLIC_ARBITRUM_RPC_URL"])(
    "rejects invalid %s without exposing its contents",
    async (field) => {
      const invalid = "wss://private-value.test/credential";
      vi.stubEnv(field, invalid);
      let message = "";
      try {
        await import("@/shared/config/env");
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message).toContain(field);
      expect(message).toContain("HTTP(S)");
      expect(message).not.toContain(invalid);
      expect(message).not.toContain("credential");
    },
  );
});
