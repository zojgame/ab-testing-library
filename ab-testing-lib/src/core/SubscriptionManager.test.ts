import { describe, it, expect, vi, beforeEach } from "vitest"
import { SubscriptionManager } from "./SubscriptionManager"

describe("SubscriptionManager", () => {
  let manager: SubscriptionManager

  beforeEach(() => {
    manager = new SubscriptionManager()
  })

  // ---------------------------------------------------------------------------
  // subscribe
  // ---------------------------------------------------------------------------

  describe("subscribe", () => {
    it("should register a callback and call it on notify", () => {
      const cb = vi.fn()
      manager.subscribe("exp-1", cb)

      manager.notify("exp-1", "variant-a")
      expect(cb).toHaveBeenCalledWith("variant-a")
    })

    it("should support multiple subscribers for the same key", () => {
      const cb1 = vi.fn()
      const cb2 = vi.fn()

      manager.subscribe("exp-1", cb1)
      manager.subscribe("exp-1", cb2)

      manager.notify("exp-1", "variant-b")

      expect(cb1).toHaveBeenCalledWith("variant-b")
      expect(cb2).toHaveBeenCalledWith("variant-b")
    })

    it("should support subscribers for different keys", () => {
      const cb1 = vi.fn()
      const cb2 = vi.fn()

      manager.subscribe("exp-1", cb1)
      manager.subscribe("exp-2", cb2)

      manager.notify("exp-1", "A")
      manager.notify("exp-2", "B")

      expect(cb1).toHaveBeenCalledWith("A")
      expect(cb2).toHaveBeenCalledWith("B")
    })

    it("should return an unsubscribe function", () => {
      const cb = vi.fn()
      const unsub = manager.subscribe("exp-1", cb)

      unsub()
      manager.notify("exp-1", "variant-a")

      expect(cb).not.toHaveBeenCalled()
    })

    it("should only unsubscribe the specific callback", () => {
      const cb1 = vi.fn()
      const cb2 = vi.fn()

      const unsub1 = manager.subscribe("exp-1", cb1)
      manager.subscribe("exp-1", cb2)

      unsub1()
      manager.notify("exp-1", "variant-a")

      expect(cb1).not.toHaveBeenCalled()
      expect(cb2).toHaveBeenCalledWith("variant-a")
    })
  })

  // ---------------------------------------------------------------------------
  // notify
  // ---------------------------------------------------------------------------

  describe("notify", () => {
    it("should do nothing if there are no subscribers for the key", () => {
      // Should not throw
      expect(() => manager.notify("nonexistent", "value")).not.toThrow()
    })

    it("should pass null variant to callbacks", () => {
      const cb = vi.fn()
      manager.subscribe("exp-1", cb)

      manager.notify("exp-1", null)
      expect(cb).toHaveBeenCalledWith(null)
    })

    it("should isolate errors — one failing callback does not break others", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const cb1 = vi.fn(() => {
        throw new Error("boom")
      })
      const cb2 = vi.fn()

      manager.subscribe("exp-1", cb1)
      manager.subscribe("exp-1", cb2)

      manager.notify("exp-1", "variant-a")

      expect(cb1).toHaveBeenCalled()
      expect(cb2).toHaveBeenCalledWith("variant-a")
      expect(errorSpy).toHaveBeenCalled()

      errorSpy.mockRestore()
    })
  })

  // ---------------------------------------------------------------------------
  // notifyAll
  // ---------------------------------------------------------------------------

  describe("notifyAll", () => {
    it("should notify all subscribers across all keys", () => {
      const cb1 = vi.fn()
      const cb2 = vi.fn()
      const cb3 = vi.fn()

      manager.subscribe("exp-1", cb1)
      manager.subscribe("exp-2", cb2)
      manager.subscribe("exp-3", cb3)

      manager.notifyAll(null)

      expect(cb1).toHaveBeenCalledWith(null)
      expect(cb2).toHaveBeenCalledWith(null)
      expect(cb3).toHaveBeenCalledWith(null)
    })

    it("should pass the given variant to all subscribers", () => {
      const cb1 = vi.fn()
      const cb2 = vi.fn()

      manager.subscribe("exp-1", cb1)
      manager.subscribe("exp-2", cb2)

      manager.notifyAll("reset-value")

      expect(cb1).toHaveBeenCalledWith("reset-value")
      expect(cb2).toHaveBeenCalledWith("reset-value")
    })

    it("should isolate errors in notifyAll", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const cb1 = vi.fn(() => {
        throw new Error("fail")
      })
      const cb2 = vi.fn()

      manager.subscribe("exp-1", cb1)
      manager.subscribe("exp-2", cb2)

      manager.notifyAll(null)

      expect(cb2).toHaveBeenCalledWith(null)
      expect(errorSpy).toHaveBeenCalled()

      errorSpy.mockRestore()
    })
  })

  // ---------------------------------------------------------------------------
  // getSubscribedKeys
  // ---------------------------------------------------------------------------

  describe("getSubscribedKeys", () => {
    it("should return empty array when no subscriptions", () => {
      expect(manager.getSubscribedKeys()).toEqual([])
    })

    it("should return keys with active subscriptions", () => {
      manager.subscribe("exp-1", vi.fn())
      manager.subscribe("exp-2", vi.fn())

      const keys = manager.getSubscribedKeys()
      expect(keys).toContain("exp-1")
      expect(keys).toContain("exp-2")
      expect(keys).toHaveLength(2)
    })

    it("should still include key after all callbacks unsubscribed", () => {
      // Map entry is not removed, just the Set becomes empty
      const unsub = manager.subscribe("exp-1", vi.fn())
      unsub()

      // Key is still in the Map (implementation detail, but getSubscribedKeys returns it)
      expect(manager.getSubscribedKeys()).toContain("exp-1")
    })
  })
})
