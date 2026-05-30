import { describe, it, expect, vi } from "vitest"
import { ABClient } from "./ABClient"
import { ABClientError } from "./ABClientError"
import type { StorageAdapter } from "../storage/StorageAdapter"
import type { RealtimeProvider } from "../realtime/RealtimeProvider"
import type { ConfigItem, Logger } from "./types"
import { USER_STORAGE_KEY, VARIANTS_STORAGE_KEY } from "../constants"

// Хелперы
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
    }) as unknown as StorageAdapter["set"],
    remove: vi.fn((key: string) => {
      _store.delete(key)
    }),
  }
}

function createMockRealtime(): RealtimeProvider & {
  _triggerConfigUpdate: (config: ConfigItem[]) => void
} {
  let callback: ((config: ConfigItem[]) => void) | null = null
  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
    onConfigUpdate: vi.fn((cb: (config: ConfigItem[]) => void) => {
      callback = cb
      return () => {
        callback = null
      }
    }),
    _triggerConfigUpdate: (config: ConfigItem[]) => {
      callback?.(config)
    },
  }
}

function createClient(
  overrides: {
    storage?: ReturnType<typeof createMockStorage>
    realtime?: ReturnType<typeof createMockRealtime>
    crossTabSync?: boolean
    logger?: Logger
    override?: { getOverride: (key: string) => string | boolean | null }
  } = {},
) {
  const storage = overrides.storage ?? createMockStorage()
  const realtime = overrides.realtime ?? createMockRealtime()
  const client = new ABClient({
    storage,
    realtime,
    crossTabSync: overrides.crossTabSync ?? false,
    logger: overrides.logger,
    override: overrides.override,
  })
  return { client, storage, realtime }
}

// Тесты
describe("ABClient", () => {
  describe("constructor", () => {
    it("should throw INVALID_CONFIG when realtime is missing", () => {
      expect(() => new ABClient({} as any)).toThrow(ABClientError)
      expect(() => new ABClient({} as any)).toThrow(/realtime/)
    })

    it("should throw INVALID_CONFIG when config is null", () => {
      expect(() => new ABClient(null as any)).toThrow(ABClientError)
    })

    it("should call realtime.connect() on creation", () => {
      const { realtime } = createClient()
      expect(realtime.connect).toHaveBeenCalled()
    })

    it("should subscribe to realtime config updates before connect", () => {
      const realtime = createMockRealtime()
      new ABClient({ realtime })

      expect(realtime.onConfigUpdate).toHaveBeenCalledBefore(
        realtime.connect as ReturnType<typeof vi.fn>,
      )
    })

    it("should survive realtime.connect() throwing", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const realtime = createMockRealtime()
      ;(realtime.connect as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error("connection failed")
      })

      expect(() => new ABClient({ realtime })).not.toThrow()

      errorSpy.mockRestore()
    })
  })

  describe("initializeUser", () => {
    it("should initialize user with given id", () => {
      const { client } = createClient()
      client.initializeUser({ id: "user-42" })

      expect(client.isUserInitialized()).toBe(true)
    })

    it("should generate id when not provided", () => {
      const { client, storage } = createClient()
      client.initializeUser({})

      const saved = storage._store.get(USER_STORAGE_KEY) as { id: string }
      expect(saved.id).toBeDefined()
      expect(saved.id.length).toBeGreaterThan(0)
    })

    it("should save user to storage", () => {
      const { client, storage } = createClient()
      client.initializeUser({ id: "u1", email: "a@b.com" })

      expect(storage.set).toHaveBeenCalledWith(
        USER_STORAGE_KEY,
        expect.objectContaining({ id: "u1", email: "a@b.com" }),
      )
    })

    it("should restore user from storage if same id", () => {
      const storage = createMockStorage()
      storage._store.set(USER_STORAGE_KEY, {
        id: "u1",
        email: "saved@test.com",
        attributes: { saved: true },
      })

      const { client } = createClient({ storage })
      client.initializeUser({ id: "u1" })

      const saved = storage._store.get(USER_STORAGE_KEY) as any
      expect(saved.email).toBe("saved@test.com")
      expect(saved.attributes.saved).toBe(true)
    })

    it("should use new data when id differs from storage", () => {
      const storage = createMockStorage()
      storage._store.set(USER_STORAGE_KEY, {
        id: "old-user",
        email: "old@test.com",
      })

      const { client } = createClient({ storage })
      client.initializeUser({ id: "new-user", email: "new@test.com" })

      const saved = storage._store.get(USER_STORAGE_KEY) as any
      expect(saved.id).toBe("new-user")
      expect(saved.email).toBe("new@test.com")
    })

    it("should restore id from storage when no id provided", () => {
      const storage = createMockStorage()
      storage._store.set(USER_STORAGE_KEY, { id: "stored-id" })

      const { client } = createClient({ storage })
      client.initializeUser({ email: "test@test.com" })

      const saved = storage._store.get(USER_STORAGE_KEY) as any
      expect(saved.id).toBe("stored-id")
    })

    it("should throw CLIENT_DESTROYED when called after destroy", () => {
      const { client } = createClient()
      client.destroy()

      expect(() => client.initializeUser({ id: "u1" })).toThrow(ABClientError)
      expect(() => client.initializeUser({ id: "u1" })).toThrow(/destroyed/i)
    })
  })

  describe("isUserInitialized", () => {
    it("should return false before initialization", () => {
      const { client } = createClient()
      expect(client.isUserInitialized()).toBe(false)
    })

    it("should return true after initialization", () => {
      const { client } = createClient()
      client.initializeUser({ id: "u1" })
      expect(client.isUserInitialized()).toBe(true)
    })
  })

  describe("getVariant", () => {
    it("should return a variant after experiments are loaded", () => {
      const { client, realtime } = createClient()
      client.initializeUser({ id: "user-1" })

      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A", "B"] }])

      const result = client.getVariant("exp-1")
      expect(["A", "B"]).toContain(result)
    })

    it("should throw USER_NOT_INITIALIZED before initializeUser", () => {
      const { client } = createClient()

      expect(() => client.getVariant("exp-1")).toThrow(ABClientError)
      expect(() => client.getVariant("exp-1")).toThrow(/initializeUser/)
    })

    it("should throw INVALID_EXPERIMENT_KEY for empty key", () => {
      const { client } = createClient()
      client.initializeUser({ id: "u1" })

      expect(() => client.getVariant("")).toThrow(ABClientError)
      expect(() => client.getVariant("  ")).toThrow(ABClientError)
    })

    it("should throw CLIENT_DESTROYED after destroy", () => {
      const { client } = createClient()
      client.initializeUser({ id: "u1" })
      client.destroy()

      expect(() => client.getVariant("exp-1")).toThrow(ABClientError)
    })

    it("should return null and warn for unknown experiment key", () => {
      const logger: Logger = { warn: vi.fn(), error: vi.fn() }
      const { client, realtime } = createClient({ logger })
      client.initializeUser({ id: "u1" })

      realtime._triggerConfigUpdate([{ key: "existing", variants: ["A"] }])

      const result = client.getVariant("nonexistent")
      expect(result).toBeNull()
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("nonexistent"),
        expect.any(Object),
      )
    })

    it("should return null without warn when config not yet loaded", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const { client } = createClient()
      client.initializeUser({ id: "u1" })

      // No config update yet
      const result = client.getVariant("exp-1")
      expect(result).toBeNull()
      expect(warnSpy).not.toHaveBeenCalled()

      warnSpy.mockRestore()
    })

    it("should return deterministic results", () => {
      const { client, realtime } = createClient()
      client.initializeUser({ id: "deterministic-user" })

      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A", "B", "C"] }])

      const v1 = client.getVariant("exp-1")
      const v2 = client.getVariant("exp-1")
      expect(v1).toBe(v2)
    })
  })

  describe("isFeatureEnabled", () => {
    it("should return true when feature flag has rollout 100", () => {
      const { client, realtime } = createClient()
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([
        { type: "feature_flag", key: "new_dashboard", rolloutPercentage: 100 },
      ])
      expect(client.isFeatureEnabled("new_dashboard")).toBe(true)
    })

    it("should return false when feature flag has rollout 0", () => {
      const { client, realtime } = createClient()
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ type: "feature_flag", key: "beta", rolloutPercentage: 0 }])
      expect(client.isFeatureEnabled("beta")).toBe(false)
    })

    it("should throw USER_NOT_INITIALIZED before initializeUser", () => {
      const { client } = createClient()
      expect(() => client.isFeatureEnabled("any")).toThrow(ABClientError)
      expect(() => client.isFeatureEnabled("any")).toThrow(/initializeUser/)
    })
  })

  describe("override", () => {
    it("should return override value for getVariant when override returns string", () => {
      const override = { getOverride: (k: string) => (k === "exp1" ? "forced-B" : null) }
      const { client, realtime } = createClient({ override })
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ key: "exp1", variants: ["A", "B"] }])
      expect(client.getVariant("exp1")).toBe("forced-B")
    })

    it("should return override value for isFeatureEnabled when override returns boolean", () => {
      const override = { getOverride: (k: string) => (k === "ff1" ? true : null) }
      const { client, realtime } = createClient({ override })
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ type: "feature_flag", key: "ff1", rolloutPercentage: 0 }])
      expect(client.isFeatureEnabled("ff1")).toBe(true)
    })
  })

  describe("subscribe", () => {
    it("should call callback when config update arrives", () => {
      const { client, realtime } = createClient()
      const cb = vi.fn()

      client.subscribe("exp-1", cb)
      client.initializeUser({ id: "u1" })

      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A", "B"] }])

      expect(cb).toHaveBeenCalled()
      expect(["A", "B", null]).toContain(cb.mock.calls[cb.mock.calls.length - 1][0])
    })

    it("should work before initializeUser (lazy subscription)", () => {
      const { client, realtime } = createClient()
      const cb = vi.fn()

      // Subscribe first
      client.subscribe("exp-1", cb)

      // Then initialize user + config
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A", "B"] }])

      expect(cb).toHaveBeenCalled()
    })

    it("should return unsubscribe function", () => {
      const { client, realtime } = createClient()
      const cb = vi.fn()
      const unsub = client.subscribe("exp-1", cb)

      unsub()
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A"] }])

      expect(cb).not.toHaveBeenCalled()
    })

    it("should throw INVALID_EXPERIMENT_KEY for empty key", () => {
      const { client } = createClient()
      expect(() => client.subscribe("", vi.fn())).toThrow(ABClientError)
    })

    it("should throw INVALID_CONFIG for non-function callback", () => {
      const { client } = createClient()
      expect(() => client.subscribe("exp-1", "not-a-fn" as any)).toThrow(ABClientError)
      expect(() => client.subscribe("exp-1", "not-a-fn" as any)).toThrow(/function/)
    })

    it("should throw CLIENT_DESTROYED after destroy", () => {
      const { client } = createClient()
      client.destroy()

      expect(() => client.subscribe("exp-1", vi.fn())).toThrow(ABClientError)
    })
  })

  describe("updateUser", () => {
    it("should update user data in storage", () => {
      const { client, storage } = createClient()
      client.initializeUser({ id: "u1", email: "old@test.com" })
      client.updateUser({ email: "new@test.com" })

      const saved = storage._store.get(USER_STORAGE_KEY) as any
      expect(saved.email).toBe("new@test.com")
    })

    it("should not recalc variants by default", () => {
      const { client, storage, realtime } = createClient()
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ key: "e1", variants: ["A", "B"] }])

      const setCallCount = (storage.set as ReturnType<typeof vi.fn>).mock.calls.length
      client.updateUser({ email: "new@test.com" })

      // set is called for USER_STORAGE_KEY but NOT for VARIANTS_STORAGE_KEY again
      const newCalls = (storage.set as ReturnType<typeof vi.fn>).mock.calls.slice(setCallCount)
      const variantCalls = newCalls.filter(([k]) => k === VARIANTS_STORAGE_KEY)
      expect(variantCalls).toHaveLength(0)
    })

    it("should recalc variants when reassignVariant is true", () => {
      const { client, storage, realtime } = createClient()
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ key: "e1", variants: ["A", "B"] }])

      const setCallCount = (storage.set as ReturnType<typeof vi.fn>).mock.calls.length
      client.updateUser({ email: "new@test.com" }, { reassignVariant: true })

      const newCalls = (storage.set as ReturnType<typeof vi.fn>).mock.calls.slice(setCallCount)
      const variantCalls = newCalls.filter(([k]) => k === VARIANTS_STORAGE_KEY)
      expect(variantCalls.length).toBeGreaterThan(0)
    })

    it("should throw USER_NOT_INITIALIZED before initializeUser", () => {
      const { client } = createClient()
      expect(() => client.updateUser({ email: "a@b.com" })).toThrow(ABClientError)
    })

    it("should throw CLIENT_DESTROYED after destroy", () => {
      const { client } = createClient()
      client.initializeUser({ id: "u1" })
      client.destroy()

      expect(() => client.updateUser({ email: "x" })).toThrow(ABClientError)
    })
  })

  describe("resetUser", () => {
    it("should clear user and variants from storage", () => {
      const { client, storage } = createClient()
      client.initializeUser({ id: "u1" })

      client.resetUser()

      expect(storage.remove).toHaveBeenCalledWith(USER_STORAGE_KEY)
      expect(storage.remove).toHaveBeenCalledWith(VARIANTS_STORAGE_KEY)
    })

    it("should notify all subscribers with null", () => {
      const { client, realtime } = createClient()
      const cb = vi.fn()

      client.subscribe("exp-1", cb)
      client.initializeUser({ id: "u1" })
      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A"] }])

      cb.mockClear()
      client.resetUser()

      expect(cb).toHaveBeenCalledWith(null)
    })

    it("should require re-initialization after reset", () => {
      const { client } = createClient()
      client.initializeUser({ id: "u1" })
      client.resetUser()

      expect(client.isUserInitialized()).toBe(false)
      expect(() => client.getVariant("exp-1")).toThrow(ABClientError)
    })

    it("should throw CLIENT_DESTROYED after destroy", () => {
      const { client } = createClient()
      client.destroy()
      expect(() => client.resetUser()).toThrow(ABClientError)
    })
  })

  describe("destroy", () => {
    it("should call realtime.disconnect()", () => {
      const { client, realtime } = createClient()
      client.destroy()
      expect(realtime.disconnect).toHaveBeenCalled()
    })

    it("should be idempotent (safe to call twice)", () => {
      const { client, realtime } = createClient()
      client.destroy()
      client.destroy()

      expect(realtime.disconnect).toHaveBeenCalledTimes(1)
    })

    it("should survive realtime.disconnect() throwing", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const { client, realtime } = createClient()

      ;(realtime.disconnect as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error("disconnect failed")
      })

      expect(() => client.destroy()).not.toThrow()
      errorSpy.mockRestore()
    })

    it("should ignore realtime config updates after destroy", () => {
      const { client, realtime } = createClient()
      const cb = vi.fn()

      client.subscribe("exp-1", cb)
      client.initializeUser({ id: "u1" })

      cb.mockClear()
      client.destroy()

      // Config update arrives after destroy
      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A"] }])

      expect(cb).not.toHaveBeenCalled()
    })
  })

  describe("real-time config updates", () => {
    it("should recalc variants when config update arrives and user is initialized", () => {
      const { client, realtime } = createClient()
      const cb = vi.fn()

      client.initializeUser({ id: "u1" })
      client.subscribe("exp-1", cb)

      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A", "B"] }])

      expect(cb).toHaveBeenCalled()
      const lastVariant = cb.mock.calls[cb.mock.calls.length - 1][0]
      expect(["A", "B"]).toContain(lastVariant)
    })

    it("should not recalc variants if user is not initialized yet", () => {
      const { realtime, storage } = createClient()

      const setCallsBefore = (storage.set as ReturnType<typeof vi.fn>).mock.calls.length

      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A", "B"] }])

      // No VARIANTS_STORAGE_KEY writes because user isn't initialized
      const setCalls = (storage.set as ReturnType<typeof vi.fn>).mock.calls.slice(setCallsBefore)
      const variantWrites = setCalls.filter(([k]) => k === VARIANTS_STORAGE_KEY)
      expect(variantWrites).toHaveLength(0)
    })

    it("should notify subscriber with null when experiment is removed from config", () => {
      const { client, realtime } = createClient()
      const cb = vi.fn()

      client.subscribe("exp-1", cb)
      client.initializeUser({ id: "u1" })

      // First: exp-1 exists
      realtime._triggerConfigUpdate([{ key: "exp-1", variants: ["A"] }])
      expect(cb).toHaveBeenLastCalledWith("A")

      // Then: exp-1 removed from config
      cb.mockClear()
      realtime._triggerConfigUpdate([{ key: "exp-2", variants: ["X"] }])
      expect(cb).toHaveBeenCalledWith(null)
    })
  })

  // Тестируем handleStorageEvent через вызов приватного метода с фейковым event,
  // чтобы не зависеть от jsdom (window)
  describe("cross-tab sync", () => {
    function dispatchStorageEvent(
      client: ABClient,
      event: { key: string; newValue: string | null },
    ): void {
      ;(client as unknown as { handleStorageEvent(e: StorageEvent): void }).handleStorageEvent(
        event as StorageEvent,
      )
    }

    it("should apply user from storage event and notify subscribers", () => {
      const { client, storage } = createClient({ crossTabSync: true })
      const cb = vi.fn()
      client.subscribe("exp-1", cb)

      storage._store.set(VARIANTS_STORAGE_KEY, { "exp-1": "B" })
      dispatchStorageEvent(client, {
        key: USER_STORAGE_KEY,
        newValue: JSON.stringify({ id: "u-sync" }),
      })

      expect(client.isUserInitialized()).toBe(true)
      expect(client.getVariant("exp-1")).toBe("B")
      expect(cb).toHaveBeenCalledWith("B")
    })

    it("should apply variants from storage event and notify subscribers", () => {
      const { client, storage } = createClient({ crossTabSync: true })
      const cb = vi.fn()
      client.subscribe("exp-1", cb)
      client.initializeUser({ id: "u1" })

      storage._store.set(VARIANTS_STORAGE_KEY, { "exp-1": "treatment" })
      dispatchStorageEvent(client, {
        key: VARIANTS_STORAGE_KEY,
        newValue: JSON.stringify({ "exp-1": "treatment" }),
      })

      expect(cb).toHaveBeenCalledWith("treatment")
    })

    it("should reset user and notify null when USER_STORAGE_KEY is removed in other tab", () => {
      const { client } = createClient({ crossTabSync: true })
      client.initializeUser({ id: "u1" })
      const cb = vi.fn()
      client.subscribe("exp-1", cb)

      dispatchStorageEvent(client, { key: USER_STORAGE_KEY, newValue: null })

      expect(client.isUserInitialized()).toBe(false)
      expect(cb).toHaveBeenCalledWith(null)
    })

    it("should ignore storage event for unknown keys", () => {
      const { client } = createClient({ crossTabSync: true })
      client.initializeUser({ id: "u1" })
      const cb = vi.fn()
      client.subscribe("exp-1", cb)
      cb.mockClear()

      dispatchStorageEvent(client, {
        key: "other-key",
        newValue: JSON.stringify({ x: 1 }),
      })

      expect(cb).not.toHaveBeenCalled()
    })

    it("should not attach storage listener when crossTabSync is false", () => {
      const { client } = createClient({ crossTabSync: false })
      expect((client as unknown as { storageListener: unknown }).storageListener).toBeNull()
    })
  })
})
