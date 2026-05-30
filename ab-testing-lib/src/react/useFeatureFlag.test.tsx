// @vitest-environment jsdom
import React from "react"
import { describe, it, expect, afterEach } from "vitest"
import { render, screen, act, cleanup } from "@testing-library/react"
import "@testing-library/jest-dom/vitest"
import { ABProvider, useABClient } from "./ABProvider"
import { useFeatureFlag } from "./useFeatureFlag"
import type { ABClientConfig, ConfigItem } from "../core/types"
import type { RealtimeProvider } from "../realtime/RealtimeProvider"
import type { StorageAdapter } from "../storage/StorageAdapter"

function createMockStorage(): StorageAdapter & { _store: Map<string, unknown> } {
  const _store = new Map<string, unknown>()
  return {
    _store,
    get: <T,>(key: string): T | null => {
      const val = _store.get(key)
      return (val !== undefined ? val : null) as T | null
    },
    set: <T,>(key: string, value: T) => {
      _store.set(key, value)
    },
    remove: (key: string) => {
      _store.delete(key)
    },
  }
}

function createMockRealtime(): RealtimeProvider & {
  _triggerConfigUpdate: (config: ConfigItem[]) => void
} {
  let callback: ((config: ConfigItem[]) => void) | null = null
  return {
    connect: () => {},
    disconnect: () => {},
    onConfigUpdate: (cb: (config: ConfigItem[]) => void) => {
      callback = cb
      return () => {
        callback = null
      }
    },
    _triggerConfigUpdate: (config: ConfigItem[]) => {
      callback?.(config)
    },
  }
}

function FlagDisplay({ featureKey }: { featureKey: string }) {
  const enabled = useFeatureFlag(featureKey)
  return <div data-testid="flag">{enabled ? "on" : "off"}</div>
}

function renderWithFlag(opts: { featureKey: string; userId?: string }) {
  const storage = createMockStorage()
  const realtime = createMockRealtime()
  const config: ABClientConfig = { storage, realtime }

  function TestHarness() {
    const client = useABClient()
    if (!client.isUserInitialized()) {
      client.initializeUser({ id: opts.userId ?? "test-user" })
    }
    return <FlagDisplay featureKey={opts.featureKey} />
  }

  const result = render(
    <ABProvider config={config}>
      <TestHarness />
    </ABProvider>,
  )
  return { ...result, storage, realtime }
}

describe("useFeatureFlag", () => {
  afterEach(() => {
    cleanup()
  })

  it("should return false when user is not initialized", async () => {
    const storage = createMockStorage()
    const realtime = createMockRealtime()
    render(
      <ABProvider config={{ storage, realtime }}>
        <FlagDisplay featureKey="ff1" />
      </ABProvider>,
    )
    const el = await screen.findByTestId("flag")
    expect(el).toHaveTextContent("off")
  })

  it("should return false when no config loaded", async () => {
    renderWithFlag({ featureKey: "ff1" })
    const el = await screen.findByTestId("flag")
    expect(el).toHaveTextContent("off")
  })

  it("should return true when feature flag has rollout 100", async () => {
    const { realtime } = renderWithFlag({ featureKey: "new_ui" })
    await screen.findByTestId("flag")
    act(() => {
      realtime._triggerConfigUpdate([
        { type: "feature_flag", key: "new_ui", rolloutPercentage: 100 },
      ])
    })
    expect(screen.getByTestId("flag")).toHaveTextContent("on")
  })

  it("should return false when feature flag has rollout 0", async () => {
    const { realtime } = renderWithFlag({ featureKey: "beta" })
    await screen.findByTestId("flag")
    act(() => {
      realtime._triggerConfigUpdate([{ type: "feature_flag", key: "beta", rolloutPercentage: 0 }])
    })
    expect(screen.getByTestId("flag")).toHaveTextContent("off")
  })
})
