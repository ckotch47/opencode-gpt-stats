const assert = require("node:assert/strict")
const { backendRequest, normalizeUsage, normalizeResets, normalizeConsume, REQUEST_TIMEOUT_MS, MAX_RESPONSE_BYTES } = require("../src/entities/quota-service.cjs")

const good = { rate_limit: { primary_window: { used_percent: 25 } } }
const response = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => String(Buffer.byteLength(body)) },
  text: async () => body,
})
const validResets = {
  available_count: 1,
  total_earned_count: 3,
  credits: [{ id: "credit-1", status: "available", is_supported_by_plan: true }],
}

;(async () => {
  const originalFetch = global.fetch
  let init
  try {
    global.fetch = async (_url, request) => { init = request; return response(200, JSON.stringify(good)) }
    const result = await backendRequest("fake-token", undefined, "/usage")
    assert.equal(result.rate_limit.primary_window.used_percent, 25)
    assert.equal(init.signal.aborted, false)
    assert.equal(REQUEST_TIMEOUT_MS, 20_000)
    assert.equal(MAX_RESPONSE_BYTES, 1024 * 1024)
    assert.throws(() => normalizeUsage({}), { code: "schema" })
    assert.throws(() => normalizeUsage({ rate_limit: {} }), { code: "schema" })
    assert.deepEqual(normalizeResets(validResets), {
      availableCount: 1,
      totalEarnedCount: 3,
      credits: [{ id: "credit-1", title: undefined, description: undefined, status: "available", resetType: undefined, supportedByPlan: true, grantedAt: undefined, expiresAt: undefined }],
    })
    for (const malformed of [{}, { ...validResets, available_count: "1" }, { ...validResets, total_earned_count: undefined }, { ...validResets, credits: {} }, { ...validResets, credits: [{}] }]) {
      assert.throws(() => normalizeResets(malformed), { code: "schema" })
    }
    assert.deepEqual(normalizeConsume({ code: "reset", windows_reset: 2 }), { outcome: "reset", windowsReset: 2 })
    for (const malformed of [{}, { code: "reset" }, { code: 1, windows_reset: 2 }, { code: "reset", windows_reset: "2" }]) {
      assert.throws(() => normalizeConsume(malformed), { code: "schema" })
    }

    global.fetch = async () => response(200, "{bad json")
    await assert.rejects(backendRequest("fake-token", undefined, "/usage"), { code: "parse" })
    global.fetch = async () => response(200, "x".repeat(MAX_RESPONSE_BYTES + 1))
    await assert.rejects(backendRequest("fake-token", undefined, "/usage"), { code: "schema" })
    for (const status of [401, 429, 500, 503]) {
      global.fetch = async () => response(status, "private response body")
      await assert.rejects(backendRequest("fake-token", undefined, "/usage"), (error) => {
        assert.equal(error.status, status)
        assert.equal(error.code, status === 401 ? "unauthorized" : "http")
        assert.doesNotMatch(error.message, /private/)
        return true
      })
    }
    global.fetch = async () => { throw Object.assign(new Error("secret-bearing network detail"), { name: "TimeoutError" }) }
    await assert.rejects(backendRequest("fake-token", undefined, "/usage"), (error) => {
      assert.equal(error.code, "timeout")
      assert.equal(error.message, "request failed")
      return true
    })
    console.log("OK opencode-gpt-stats boundary")
  } finally {
    global.fetch = originalFetch
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
