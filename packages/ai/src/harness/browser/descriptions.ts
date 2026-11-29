import type { Available } from "@atrix/host/p2p/protocol.ts"
import { m } from "@atrix/i18n/messages.js"

const EXTRA_DESCRIPTIONS: Record<string, () => string> = {
  "deepseek-acp": m.harness_desc_deepseek,
  "hermes-agent": m.harness_desc_hermes,
  "oh-my-pi": m.harness_desc_omp,
}

export const describeHarness = (harness: Available) =>
  harness.description || (EXTRA_DESCRIPTIONS[harness.id]?.() ?? "")
