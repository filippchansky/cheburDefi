import { createPublicClient } from "viem";

import { createTransports, defaultChain } from "@/shared/config/chains";

// Construction is lazy with respect to the network: no RPC request is made here.
export const publicClient = createPublicClient({
  chain: defaultChain,
  transport: createTransports()[defaultChain.id],
});
