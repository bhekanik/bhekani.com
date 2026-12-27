import { describe, expect, it, vi } from "vitest"
import { initializeSentry } from "../../src/utils/sentryClientConfig"

const init = vi.fn()
const browserTracingIntegration = vi.fn(() => ({ name: "BrowserTracing" }))

describe("Sentry browser initialization", () => {
  it("keeps basic tracing while disabling every replay start path", async () => {
    initializeSentry({ init, browserTracingIntegration }, { dsn: undefined, environment: "production" })

    expect(init).toHaveBeenCalledOnce()
    expect(init).toHaveBeenCalledWith(expect.objectContaining({
      integrations: [{ name: "BrowserTracing" }],
      tracesSampleRate: 0.1,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
    }))
  })
})

it("keeps private request and query data out of browser and server telemetry", async () => {
  vi.resetModules()
  const serverInit = vi.fn()
  vi.doMock("@sentry/astro", () => ({ init: serverInit }))
  try {
    await import("../../sentry.server.config")
    const browserInit = vi.fn()
    initializeSentry({ init: browserInit, browserTracingIntegration }, { dsn: undefined, environment: "production" })
    for (const initialize of [browserInit, serverInit]) {
      expect(initialize).toHaveBeenCalledWith(expect.objectContaining({
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
          databaseQueryData: false,
          stackFrameVariables: false,
          frameContextLines: 5,
          queues: false,
          graphQL: { document: false, variables: false },
          genAI: { inputs: false, outputs: false },
          mcp: { inputs: false, outputs: false },
        }),
      }))
    }
  } finally {
    vi.doUnmock("@sentry/astro")
    vi.resetModules()
  }
})
