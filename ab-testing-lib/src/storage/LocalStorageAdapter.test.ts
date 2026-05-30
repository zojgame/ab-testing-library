// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { LocalStorageAdapter } from "./LocalStorageAdapter"

describe("LocalStorageAdapter", () => {
  let adapter: LocalStorageAdapter

  beforeEach(() => {
    localStorage.clear()
    adapter = new LocalStorageAdapter()
  })

  // ---------------------------------------------------------------------------
  // set + get
  // ---------------------------------------------------------------------------

  describe("set / get", () => {
    it("should store and retrieve a string", () => {
      adapter.set("key", "hello")
      expect(adapter.get("key")).toBe("hello")
    })

    it("should store and retrieve a number", () => {
      adapter.set("num", 42)
      expect(adapter.get("num")).toBe(42)
    })

    it("should store and retrieve an object", () => {
      const data = { id: "user-1", email: "a@b.com" }
      adapter.set("user", data)
      expect(adapter.get("user")).toEqual(data)
    })

    it("should store and retrieve an array", () => {
      adapter.set("list", [1, 2, 3])
      expect(adapter.get("list")).toEqual([1, 2, 3])
    })

    it("should store and retrieve boolean", () => {
      adapter.set("flag", true)
      expect(adapter.get("flag")).toBe(true)
    })

    it("should store and retrieve null as a value", () => {
      adapter.set("empty", null)
      expect(adapter.get("empty")).toBeNull()
    })

    it("should overwrite existing value", () => {
      adapter.set("key", "first")
      adapter.set("key", "second")
      expect(adapter.get("key")).toBe("second")
    })
  })

  // ---------------------------------------------------------------------------
  // get — edge cases
  // ---------------------------------------------------------------------------

  describe("get — edge cases", () => {
    it("should return null for missing key", () => {
      expect(adapter.get("nonexistent")).toBeNull()
    })

    it("should return null when localStorage contains invalid JSON", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

      localStorage.setItem("bad-json", "{broken")
      expect(adapter.get("bad-json")).toBeNull()

      expect(errorSpy).toHaveBeenCalled()
      errorSpy.mockRestore()
    })
  })

  // ---------------------------------------------------------------------------
  // remove
  // ---------------------------------------------------------------------------

  describe("remove", () => {
    it("should remove an existing key", () => {
      adapter.set("key", "value")
      adapter.remove("key")
      expect(adapter.get("key")).toBeNull()
    })

    it("should do nothing when removing a non-existing key", () => {
      expect(() => adapter.remove("nonexistent")).not.toThrow()
    })
  })

  // ---------------------------------------------------------------------------
  // Graceful handling when localStorage is unavailable
  // ---------------------------------------------------------------------------

  describe("when localStorage is unavailable", () => {
    it("should return null from get when window is undefined", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

      const originalWindow = globalThis.window
      // @ts-expect-error — intentionally removing window
      delete globalThis.window

      const result = new LocalStorageAdapter().get("key")
      expect(result).toBeNull()

      globalThis.window = originalWindow
      errorSpy.mockRestore()
    })

    it("should not throw from set when window is undefined", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

      const originalWindow = globalThis.window
      // @ts-expect-error — intentionally removing window
      delete globalThis.window

      expect(() => new LocalStorageAdapter().set("key", "val")).not.toThrow()

      globalThis.window = originalWindow
      errorSpy.mockRestore()
    })

    it("should not throw from remove when window is undefined", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

      const originalWindow = globalThis.window
      // @ts-expect-error — intentionally removing window
      delete globalThis.window

      expect(() => new LocalStorageAdapter().remove("key")).not.toThrow()

      globalThis.window = originalWindow
      errorSpy.mockRestore()
    })
  })
})
