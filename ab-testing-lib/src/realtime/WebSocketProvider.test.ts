// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { WebSocketProvider } from "./WebSocketProvider"

// ---------------------------------------------------------------------------
// Mock WebSocket
// ---------------------------------------------------------------------------

type WSHandler = ((...args: any[]) => void) | null

class MockWebSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3

  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3

  readyState = MockWebSocket.CONNECTING
  url: string

  onopen: WSHandler = null
  onclose: WSHandler = null
  onmessage: WSHandler = null
  onerror: WSHandler = null

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
  }

  close() {
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.()
  }

  // --- Test helpers ---

  simulateOpen() {
    this.readyState = MockWebSocket.OPEN
    this.onopen?.()
  }

  simulateMessage(data: string) {
    this.onmessage?.({ data } as MessageEvent)
  }

  simulateClose() {
    this.readyState = MockWebSocket.CLOSED
    this.onclose?.()
  }

  simulateError() {
    this.onerror?.()
  }

  // Track all created instances
  static instances: MockWebSocket[] = []
  static reset() {
    MockWebSocket.instances = []
  }
  static get last(): MockWebSocket {
    return MockWebSocket.instances[MockWebSocket.instances.length - 1]
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("WebSocketProvider", () => {
  beforeEach(() => {
    MockWebSocket.reset()
    vi.stubGlobal("WebSocket", MockWebSocket)
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  // ---------------------------------------------------------------------------
  // connect / disconnect
  // ---------------------------------------------------------------------------

  describe("connect / disconnect", () => {
    it("should create a WebSocket connection on connect()", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      provider.connect()

      expect(MockWebSocket.instances).toHaveLength(1)
      expect(MockWebSocket.last.url).toBe("ws://localhost:8080")
    })

    it("should not create duplicate connections if already connected", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      provider.connect()

      MockWebSocket.last.simulateOpen()

      // Second connect should be a no-op
      provider.connect()
      expect(MockWebSocket.instances).toHaveLength(1)
    })

    it("should close WebSocket on disconnect()", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      provider.connect()
      MockWebSocket.last.simulateOpen()

      const ws = MockWebSocket.last
      const closeSpy = vi.spyOn(ws, "close")

      provider.disconnect()
      expect(closeSpy).toHaveBeenCalled()
    })

    it("should handle disconnect when not connected", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      expect(() => provider.disconnect()).not.toThrow()
    })
  })

  // ---------------------------------------------------------------------------
  // onConfigUpdate — message handling
  // ---------------------------------------------------------------------------

  describe("onConfigUpdate", () => {
    it("should call callback on config_update message", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb = vi.fn()
      provider.onConfigUpdate(cb)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      const experiments = [{ key: "exp-1", variants: ["A", "B"] }]
      MockWebSocket.last.simulateMessage(JSON.stringify({ type: "config_update", experiments }))

      expect(cb).toHaveBeenCalledWith(experiments)
    })

    it("should call callback when receiving raw experiments array", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb = vi.fn()
      provider.onConfigUpdate(cb)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      const experiments = [{ key: "exp-1", variants: ["A", "B"] }]
      MockWebSocket.last.simulateMessage(JSON.stringify(experiments))

      expect(cb).toHaveBeenCalledWith(experiments)
    })

    it("should filter out invalid experiments from the message", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb = vi.fn()
      provider.onConfigUpdate(cb)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      MockWebSocket.last.simulateMessage(
        JSON.stringify({
          type: "config_update",
          experiments: [{ key: "valid", variants: ["A"] }, { invalid: true }, null],
        }),
      )

      expect(cb).toHaveBeenCalledWith([{ key: "valid", variants: ["A"] }])
    })

    it("should not call callback when message has no experiments", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb = vi.fn()
      provider.onConfigUpdate(cb)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      MockWebSocket.last.simulateMessage(JSON.stringify({ type: "other" }))
      expect(cb).not.toHaveBeenCalled()
    })

    it("should not call callback for invalid JSON", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb = vi.fn()
      provider.onConfigUpdate(cb)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      MockWebSocket.last.simulateMessage("{broken json")
      expect(cb).not.toHaveBeenCalled()

      errorSpy.mockRestore()
    })

    it("should support multiple callbacks", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb1 = vi.fn()
      const cb2 = vi.fn()
      provider.onConfigUpdate(cb1)
      provider.onConfigUpdate(cb2)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      const experiments = [{ key: "e1", variants: ["A"] }]
      MockWebSocket.last.simulateMessage(JSON.stringify({ type: "config_update", experiments }))

      expect(cb1).toHaveBeenCalledWith(experiments)
      expect(cb2).toHaveBeenCalledWith(experiments)
    })

    it("should unsubscribe callback via returned function", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb = vi.fn()
      const unsub = provider.onConfigUpdate(cb)

      unsub()

      provider.connect()
      MockWebSocket.last.simulateOpen()
      MockWebSocket.last.simulateMessage(
        JSON.stringify({ type: "config_update", experiments: [{ key: "e1", variants: ["A"] }] }),
      )

      expect(cb).not.toHaveBeenCalled()
    })

    it("should isolate errors in callbacks", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb1 = vi.fn(() => {
        throw new Error("cb1 fail")
      })
      const cb2 = vi.fn()
      provider.onConfigUpdate(cb1)
      provider.onConfigUpdate(cb2)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      MockWebSocket.last.simulateMessage(
        JSON.stringify({ type: "config_update", experiments: [{ key: "e1", variants: ["A"] }] }),
      )

      expect(cb2).toHaveBeenCalled()
      expect(errorSpy).toHaveBeenCalled()

      errorSpy.mockRestore()
    })
  })

  // ---------------------------------------------------------------------------
  // Auto-reconnect
  // ---------------------------------------------------------------------------

  describe("auto-reconnect", () => {
    it("should reconnect after unexpected close", () => {
      const provider = new WebSocketProvider("ws://localhost:8080", {
        initialReconnectDelay: 1000,
      })
      provider.connect()
      MockWebSocket.last.simulateOpen()

      // Unexpected close
      MockWebSocket.last.simulateClose()
      expect(MockWebSocket.instances).toHaveLength(1)

      // Advance time past reconnect delay
      vi.advanceTimersByTime(1000)
      expect(MockWebSocket.instances).toHaveLength(2)
    })

    it("should use exponential backoff", () => {
      const provider = new WebSocketProvider("ws://localhost:8080", {
        initialReconnectDelay: 1000,
        maxReconnectDelay: 30000,
      })
      provider.connect()

      // 1st close
      MockWebSocket.last.simulateClose()
      vi.advanceTimersByTime(1000) // 1000 * 2^0
      expect(MockWebSocket.instances).toHaveLength(2)

      // 2nd close
      MockWebSocket.last.simulateClose()
      vi.advanceTimersByTime(2000) // 1000 * 2^1
      expect(MockWebSocket.instances).toHaveLength(3)

      // 3rd close
      MockWebSocket.last.simulateClose()
      vi.advanceTimersByTime(4000) // 1000 * 2^2
      expect(MockWebSocket.instances).toHaveLength(4)
    })

    it("should cap delay at maxReconnectDelay", () => {
      const provider = new WebSocketProvider("ws://localhost:8080", {
        initialReconnectDelay: 1000,
        maxReconnectDelay: 5000,
      })
      provider.connect()

      // Simulate many closes to exceed max delay
      for (let i = 0; i < 10; i++) {
        MockWebSocket.last.simulateClose()
        vi.advanceTimersByTime(5000) // max delay
      }

      // Should have reconnected each time
      expect(MockWebSocket.instances).toHaveLength(11) // initial + 10 reconnects
    })

    it("should reset reconnect attempts on successful open", () => {
      const provider = new WebSocketProvider("ws://localhost:8080", {
        initialReconnectDelay: 1000,
      })
      provider.connect()

      // Close → reconnect after 1s (2^0)
      MockWebSocket.last.simulateClose()
      vi.advanceTimersByTime(1000)
      expect(MockWebSocket.instances).toHaveLength(2)

      // Successfully open
      MockWebSocket.last.simulateOpen()

      // Close again → should start from 1s (2^0) again, not 2s (2^1)
      MockWebSocket.last.simulateClose()
      vi.advanceTimersByTime(1000)
      expect(MockWebSocket.instances).toHaveLength(3)
    })

    it("should NOT reconnect after intentional disconnect", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      provider.connect()
      MockWebSocket.last.simulateOpen()

      provider.disconnect()

      vi.advanceTimersByTime(60000) // Wait a long time
      // Only the initial connection should exist (disconnect calls close which creates no new ones)
      expect(MockWebSocket.instances).toHaveLength(1)
    })

    it("should NOT reconnect when autoReconnect is false", () => {
      const provider = new WebSocketProvider("ws://localhost:8080", {
        autoReconnect: false,
      })
      provider.connect()
      MockWebSocket.last.simulateOpen()

      MockWebSocket.last.simulateClose()

      vi.advanceTimersByTime(60000)
      expect(MockWebSocket.instances).toHaveLength(1)
    })

    it("should cancel pending reconnect on disconnect()", () => {
      const provider = new WebSocketProvider("ws://localhost:8080", {
        initialReconnectDelay: 5000,
      })
      provider.connect()
      MockWebSocket.last.simulateClose()

      // Reconnect is scheduled for 5s later
      provider.disconnect()

      vi.advanceTimersByTime(10000)
      // Should NOT have created a new connection
      expect(MockWebSocket.instances).toHaveLength(1)
    })
  })

  // ---------------------------------------------------------------------------
  // Edge cases
  // ---------------------------------------------------------------------------

  describe("edge cases", () => {
    it("should handle Blob data gracefully (ignored)", () => {
      const provider = new WebSocketProvider("ws://localhost:8080")
      const cb = vi.fn()
      provider.onConfigUpdate(cb)
      provider.connect()
      MockWebSocket.last.simulateOpen()

      // Blob messages are not supported — parseMessage returns null
      MockWebSocket.last.onmessage?.({ data: new Blob(["test"]) } as MessageEvent)

      expect(cb).not.toHaveBeenCalled()
    })

    it("should handle WebSocket constructor failure gracefully", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

      const FailingWS = class {
        static CONNECTING = 0
        static OPEN = 1
        static CLOSING = 2
        static CLOSED = 3
        constructor() {
          throw new Error("ws not available")
        }
      }
      vi.stubGlobal("WebSocket", FailingWS)

      const provider = new WebSocketProvider("ws://localhost:8080", {
        autoReconnect: false,
      })

      expect(() => provider.connect()).not.toThrow()
      expect(errorSpy).toHaveBeenCalled()

      errorSpy.mockRestore()
    })
  })
})
