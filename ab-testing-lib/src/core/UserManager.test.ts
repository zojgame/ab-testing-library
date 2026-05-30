import { describe, it, expect, vi, beforeEach } from "vitest"
import { UserManager } from "./UserManager"

describe("UserManager", () => {
  let manager: UserManager

  beforeEach(() => {
    manager = new UserManager()
  })

  // ---------------------------------------------------------------------------
  // getUser
  // ---------------------------------------------------------------------------

  describe("getUser", () => {
    it("should return null before initialization", () => {
      expect(manager.getUser()).toBeNull()
    })

    it("should return a copy of user data (no mutation of internal state)", () => {
      manager.initializeUser({ id: "user-1", email: "a@b.com", attributes: { plan: "free" } })

      const user1 = manager.getUser()!
      user1.id = "hacked"
      user1.attributes!.plan = "premium"

      const user2 = manager.getUser()!
      expect(user2.id).toBe("user-1")
      expect(user2.attributes!.plan).toBe("free")
    })
  })

  // ---------------------------------------------------------------------------
  // initializeUser
  // ---------------------------------------------------------------------------

  describe("initializeUser", () => {
    it("should initialize user with provided id", () => {
      manager.initializeUser({ id: "user-42" })

      const user = manager.getUser()
      expect(user).not.toBeNull()
      expect(user!.id).toBe("user-42")
    })

    it("should generate an id when not provided", () => {
      manager.initializeUser({})

      const user = manager.getUser()
      expect(user).not.toBeNull()
      expect(user!.id).toBeDefined()
      expect(typeof user!.id).toBe("string")
      expect(user!.id!.length).toBeGreaterThan(0)
    })

    it("should generate unique ids for different instances", () => {
      const manager2 = new UserManager()

      manager.initializeUser({})
      manager2.initializeUser({})

      expect(manager.getUser()!.id).not.toBe(manager2.getUser()!.id)
    })

    it("should store email", () => {
      manager.initializeUser({ id: "u1", email: "test@example.com" })
      expect(manager.getUser()!.email).toBe("test@example.com")
    })

    it("should store attributes as a copy", () => {
      const attrs = { role: "admin", tier: 2 }
      manager.initializeUser({ id: "u1", attributes: attrs })

      attrs.role = "mutated"
      expect(manager.getUser()!.attributes!.role).toBe("admin")
    })

    it("should set empty attributes when none provided", () => {
      manager.initializeUser({ id: "u1" })
      expect(manager.getUser()!.attributes).toEqual({})
    })

    it("should overwrite previous user on re-initialization", () => {
      manager.initializeUser({ id: "first" })
      manager.initializeUser({ id: "second" })

      expect(manager.getUser()!.id).toBe("second")
    })

    it("should use crypto.randomUUID when available", () => {
      const mockUUID = "11111111-2222-3333-4444-555555555555"
      vi.stubGlobal("crypto", { randomUUID: () => mockUUID })

      manager.initializeUser({})
      expect(manager.getUser()!.id).toBe(mockUUID)

      vi.unstubAllGlobals()
    })

    it("should fall back to pattern-based UUID when crypto.randomUUID is unavailable", () => {
      vi.stubGlobal("crypto", {})

      manager.initializeUser({})
      const id = manager.getUser()!.id!

      // Should match UUID v4 pattern: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)

      vi.unstubAllGlobals()
    })
  })

  // ---------------------------------------------------------------------------
  // updateUser
  // ---------------------------------------------------------------------------

  describe("updateUser", () => {
    it("should do nothing if user is not initialized", () => {
      manager.updateUser({ email: "new@test.com" })
      expect(manager.getUser()).toBeNull()
    })

    it("should update email", () => {
      manager.initializeUser({ id: "u1", email: "old@test.com" })
      manager.updateUser({ email: "new@test.com" })

      expect(manager.getUser()!.email).toBe("new@test.com")
    })

    it("should update id", () => {
      manager.initializeUser({ id: "old-id" })
      manager.updateUser({ id: "new-id" })

      expect(manager.getUser()!.id).toBe("new-id")
    })

    it("should merge attributes (not replace)", () => {
      manager.initializeUser({ id: "u1", attributes: { a: 1, b: 2 } })
      manager.updateUser({ attributes: { b: 99, c: 3 } })

      const attrs = manager.getUser()!.attributes!
      expect(attrs).toEqual({ a: 1, b: 99, c: 3 })
    })

    it("should preserve fields that are not updated", () => {
      manager.initializeUser({ id: "u1", email: "keep@test.com", attributes: { x: 1 } })
      manager.updateUser({ attributes: { y: 2 } })

      const user = manager.getUser()!
      expect(user.id).toBe("u1")
      expect(user.email).toBe("keep@test.com")
      expect(user.attributes).toEqual({ x: 1, y: 2 })
    })
  })

  // ---------------------------------------------------------------------------
  // reset
  // ---------------------------------------------------------------------------

  describe("reset", () => {
    it("should clear user data", () => {
      manager.initializeUser({ id: "u1" })
      manager.reset()

      expect(manager.getUser()).toBeNull()
    })

    it("should allow re-initialization after reset", () => {
      manager.initializeUser({ id: "first" })
      manager.reset()
      manager.initializeUser({ id: "second" })

      expect(manager.getUser()!.id).toBe("second")
    })
  })

  // ---------------------------------------------------------------------------
  // setUserFromSync (cross-tab sync)
  // ---------------------------------------------------------------------------

  describe("setUserFromSync", () => {
    it("should set user from sync data without generating id", () => {
      manager.setUserFromSync({ id: "synced-id", email: "sync@test.com" })

      const user = manager.getUser()
      expect(user).not.toBeNull()
      expect(user!.id).toBe("synced-id")
      expect(user!.email).toBe("sync@test.com")
    })

    it("should use anonymous when id is missing", () => {
      manager.setUserFromSync({ email: "noid@test.com" })

      expect(manager.getUser()!.id).toBe("anonymous")
    })

    it("should reset when null is passed", () => {
      manager.initializeUser({ id: "u1" })
      manager.setUserFromSync(null)

      expect(manager.getUser()).toBeNull()
    })

    it("should store attributes as copy", () => {
      const attrs = { region: "eu" }
      manager.setUserFromSync({ id: "u1", attributes: attrs })

      attrs.region = "us"
      expect(manager.getUser()!.attributes).toEqual({ region: "eu" })
    })
  })
})
