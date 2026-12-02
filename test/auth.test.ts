import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Credential } from "@opencode/plugin"
import { Schema } from "effect"
import { authenticateWithDeviceAuth, initiateDeviceAuth, pollDeviceAuth } from "../src/auth.js"
import { KILO_DEVICE_AUTH_METHOD_ID } from "../src/constants.js"

const decodeOAuthCredential = Schema.decodeUnknownSync(Credential.OAuth)

describe("device auth", () => {
  it("initiates device auth and handles rate limit and malformed responses", async () => {
    const initiated = await initiateDeviceAuth({
      apiBase: "https://api.kilo.example",
      fetch: async (url, init) => {
        assert.equal(String(url), "https://api.kilo.example/api/device-auth/codes")
        assert.equal(init?.method, "POST")
        return new Response(
          JSON.stringify({
            code: "ABCD-1234",
            verificationUrl: "https://app.kilo.ai/device",
            expiresIn: 600,
          }),
          { status: 200 },
        )
      },
    })

    assert.deepEqual(initiated, {
      code: "ABCD-1234",
      verificationUrl: "https://app.kilo.ai/device",
      expiresIn: 600,
    })

    await assert.rejects(
      () =>
        initiateDeviceAuth({
          apiBase: "https://api.kilo.example",
          fetch: async () => new Response("rate limited", { status: 429 }),
        }),
      /Too many pending authorization requests/,
    )

    await assert.rejects(
      () =>
        initiateDeviceAuth({
          apiBase: "https://api.kilo.example",
          fetch: async () => new Response(JSON.stringify({ code: "" }), { status: 200 }),
        }),
      /Invalid device authorization response/,
    )
  })

  it("maps device poll HTTP status codes accurately", async () => {
    const pending = await pollDeviceAuth("CODE1", {
      fetch: async () => new Response(null, { status: 202 }),
    })
    assert.deepEqual(pending, { status: "pending" })

    const denied = await pollDeviceAuth("CODE1", {
      fetch: async () => new Response(null, { status: 403 }),
    })
    assert.deepEqual(denied, { status: "denied" })

    const expired = await pollDeviceAuth("CODE1", {
      fetch: async () => new Response(null, { status: 410 }),
    })
    assert.deepEqual(expired, { status: "expired" })
  })

  it("completes OpenCode v2 OAuth authorization after polling pending -> approved", async () => {
    let pollCount = 0
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith("/api/device-auth/codes")) {
        return new Response(
          JSON.stringify({
            code: "KILO-9999",
            verificationUrl: "https://app.kilo.ai/device?code=KILO-9999",
            expiresIn: 60,
          }),
          { status: 200 },
        )
      }
      pollCount++
      if (pollCount === 1) {
        return new Response(null, { status: 202 })
      }
      return new Response(
        JSON.stringify({
          status: "approved",
          token: "kilo-oauth-secret-token",
          userEmail: "dev@example.com",
        }),
        { status: 200 },
      )
    }

    const authorization = await authenticateWithDeviceAuth({
      apiBase: "https://api.kilo.example",
      pollIntervalMs: 5,
      fetch: mockFetch,
    })

    assert.equal(authorization.mode, "auto")
    assert.equal(authorization.url, "https://app.kilo.ai/device?code=KILO-9999")
    assert.match(authorization.instructions, /KILO-9999/)
    assert.ok(typeof authorization.expiresAt === "number" && authorization.expiresAt > Date.now())

    const credential = await authorization.callback
    const validated = decodeOAuthCredential(credential)
    assert.equal(validated.type, "oauth")
    assert.equal(validated.methodID, KILO_DEVICE_AUTH_METHOD_ID)
    assert.equal(validated.access, "kilo-oauth-secret-token")
    assert.equal(validated.refresh, "kilo-oauth-secret-token")
    assert.equal(validated.metadata?.email, "dev@example.com")
    assert.equal(pollCount, 2)
  })

  it("rejects authorization callback when denied or expired", async () => {
    for (const [status, pattern] of [
      [403, /Authorization denied/],
      [410, /Authorization code expired/],
    ] as const) {
      const authorization = await authenticateWithDeviceAuth({
        apiBase: "https://api.kilo.example",
        pollIntervalMs: 5,
        fetch: async (input) => {
          if (String(input).endsWith("/api/device-auth/codes")) {
            return new Response(
              JSON.stringify({
                code: "FAIL-0001",
                verificationUrl: "https://app.kilo.ai/device",
                expiresIn: 10,
              }),
              { status: 200 },
            )
          }
          return new Response(null, { status })
        },
      })

      assert.equal(authorization.mode, "auto")
      await assert.rejects(() => authorization.callback, pattern)
    }
  })
})
