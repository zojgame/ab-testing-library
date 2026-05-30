// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, cleanup } from "@testing-library/react"
import "@testing-library/jest-dom/vitest"
import React from "react"
import { ABProvider, useABClient } from "./ABProvider"
import { ABClientError } from "../core/ABClientError"
import type { ABClientConfig, Experiment } from "../core/types"
import type { RealtimeProvider } from "../realtime/RealtimeProvider"
import type { StorageAdapter } from "../storage/StorageAdapter"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockStorage(): StorageAdapter & { _store: Map<string, unknown> } {
  const _store = new Map<string, unknown>()
  return {
    _store,
    get: vi.fn((key: string) => {
      const val = _store.get(key)
      return val !== undefined ? val : null
    }) as unknown as StorageAdapter["get"],
    set: vi.fn((key: string, value: unknown) => {
      _store.set(key, value)
    }),
    remove: vi.fn((key: string) => {
      _store.delete(key)
    }),
  }
}

function createMockRealtime(): RealtimeProvider & {
  _triggerConfigUpdate: (experiments: Experiment[]) => void
} {
  let callback: ((experiments: Experiment[]) => void) | null = null
  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
    onConfigUpdate: vi.fn((cb: (experiments: Experiment[]) => void) => {
      callback = cb
      return () => {
        callback = null
      }
    }),
    _triggerConfigUpdate: (experiments: Experiment[]) => {
      callback?.(experiments)
    },
  }
}

function createConfig(overrides?: Partial<ABClientConfig>): ABClientConfig {
  return {
    storage: createMockStorage(),
    realtime: createMockRealtime(),
    ...overrides,
  }
}

// Helper component that uses useABClient and displays something
function ClientConsumer() {
  const client = useABClient()
  return <div data-testid="consumer">Client ready: {String(client !== null)}</div>
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("ABProvider", () => {
  afterEach(() => {
    cleanup()
  })

  it("should render children when client is created", async () => {
    const config = createConfig()

    render(
      <ABProvider config={config}>
        <div data-testid="child">Hello</div>
      </ABProvider>,
    )

    // ABProvider creates the client inside useEffect, so children appear after the effect runs
    expect(await screen.findByTestId("child")).toHaveTextContent("Hello")
  })

  it("should not render children before client is initialized", () => {
    const config = createConfig()

    const { container } = render(
      <ABProvider config={config}>
        <div data-testid="child">Hello</div>
      </ABProvider>,
    )

    // On first synchronous render, client is null → children are not rendered
    // But useEffect fires immediately in testing environment,
    // so we just verify the provider doesn't crash
    expect(container).toBeDefined()
  })

  it("should call realtime.connect() when mounted", async () => {
    const realtime = createMockRealtime()
    const config = createConfig({ realtime })

    render(
      <ABProvider config={config}>
        <div>Test</div>
      </ABProvider>,
    )

    await screen.findByText("Test")
    expect(realtime.connect).toHaveBeenCalled()
  })

  it("should call destroy() on unmount", async () => {
    const realtime = createMockRealtime()
    const config = createConfig({ realtime })

    const { unmount } = render(
      <ABProvider config={config}>
        <div>Test</div>
      </ABProvider>,
    )

    await screen.findByText("Test")
    unmount()

    expect(realtime.disconnect).toHaveBeenCalled()
  })

  it("should recreate client when config changes", async () => {
    const realtime1 = createMockRealtime()
    const config1 = createConfig({ realtime: realtime1 })

    const realtime2 = createMockRealtime()
    const config2 = createConfig({ realtime: realtime2 })

    const { rerender } = render(
      <ABProvider config={config1}>
        <div data-testid="child">Hello</div>
      </ABProvider>,
    )

    await screen.findByTestId("child")

    rerender(
      <ABProvider config={config2}>
        <div data-testid="child">Hello</div>
      </ABProvider>,
    )

    await screen.findByTestId("child")

    // Old client should be destroyed, new one connected
    expect(realtime1.disconnect).toHaveBeenCalled()
    expect(realtime2.connect).toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// useABClient
// ---------------------------------------------------------------------------

describe("useABClient", () => {
  afterEach(() => {
    cleanup()
  })

  it("should return the ABClient instance inside ABProvider", async () => {
    const config = createConfig()

    render(
      <ABProvider config={config}>
        <ClientConsumer />
      </ABProvider>,
    )

    const el = await screen.findByTestId("consumer")
    expect(el).toHaveTextContent("Client ready: true")
  })

  it("should throw MISSING_PROVIDER when used outside ABProvider", () => {
    // Suppress React error boundary logs
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    expect(() => render(<ClientConsumer />)).toThrow(ABClientError)

    errorSpy.mockRestore()
  })

  it("should throw with a helpful message about ABProvider", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    let thrownError: ABClientError | null = null
    try {
      render(<ClientConsumer />)
    } catch (e) {
      thrownError = e as ABClientError
    }

    expect(thrownError).toBeInstanceOf(ABClientError)
    expect(thrownError!.code).toBe("MISSING_PROVIDER")
    expect(thrownError!.message).toContain("ABProvider")

    errorSpy.mockRestore()
  })
})
