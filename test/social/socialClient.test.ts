import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanupSocialInteractions, initializeSocialInteractions } from "../../src/utils/socialClient"

const timestamp = "2026-10-26T12:00:00.000Z"
const receipt = "a9d735b0-2b3d-4307-9b6c-bcc2b9aafb9e"

function root(contentId = "back-to-vscode") {
  document.body.innerHTML = `<section data-social-interactions data-content-type="micro" data-content-id="${contentId}">
    <button data-social-heart disabled><span data-social-like-count>0</span><span data-social-heart-label></span></button>
    <div data-social-comment-list></div><span data-social-comment-count>0</span>
    <form data-social-comment-form action="/api/social" method="post"><fieldset data-social-inputs disabled><input name="displayName"><textarea name="body"></textarea><button type="submit">Submit</button></fieldset></form>
    <p data-social-form-status></p><p data-social-status></p><button data-social-retry hidden>Retry</button>
  </section>`
  return document.querySelector<HTMLElement>("[data-social-interactions]")!
}

type TestResponse = {
  comment?: { id: string; displayName: string; body: string; createdAt: string; status: "pending" | "approved" | "rejected" }
  comments?: []
  likeCount?: number | string
  liked?: boolean
}

function response(body: TestResponse) {
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }))
}

afterEach(() => {
  cleanupSocialInteractions()
  vi.unstubAllGlobals()
  document.body.innerHTML = ""
})

describe("social interaction client", () => {
  it("keeps one in-memory marker when storage getter, getItem, or setItem is denied", async () => {
    let calls: RequestInit[] = []
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo, init: RequestInit) => {
      calls.push(init)
      return String(input).startsWith("/api/social?")
        ? response({ likeCount: 0, comments: [] })
        : response({ liked: false })
    }))
    let denyGetter = true
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: () => {
        if (denyGetter) {
          denyGetter = false
          throw new Error("Storage denied")
        }
        return { getItem: () => { throw new Error("Storage denied") }, setItem: () => { throw new Error("Storage denied") } }
      },
    })

    expect(() => initializeSocialInteractions(root())).not.toThrow()
    await vi.waitFor(() => expect(calls).toHaveLength(2))
    initializeSocialInteractions(root("another-note"))
    await vi.waitFor(() => expect(calls).toHaveLength(4))

    const markers = calls
      .filter((call) => call.body)
      .map((call) => JSON.parse(String(call.body)).browserId)
    expect(markers).toHaveLength(2)
    expect(new Set(markers).size).toBe(1)
  })

  it("does not permit a heart mutation before delayed initial responses settle", async () => {
    let resolveFeed: (value: Response) => void = () => undefined
    let resolveStatus: (value: Response) => void = () => undefined
    const fetch = vi.fn((input: RequestInfo, init: RequestInit) => {
      if (String(input).startsWith("/api/social?")) return new Promise<Response>((resolve) => { resolveFeed = resolve })
      const action = JSON.parse(String(init.body)).action
      if (action === "likeStatus") return new Promise<Response>((resolve) => { resolveStatus = resolve })
      return response({ likeCount: 1, liked: true })
    })
    vi.stubGlobal("fetch", fetch)
    const element = root()
    initializeSocialInteractions(element)
    const heart = element.querySelector<HTMLButtonElement>("[data-social-heart]")!
    heart.removeAttribute("disabled")
    heart.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    expect(fetch).toHaveBeenCalledTimes(2)

    resolveFeed(new Response(JSON.stringify({ likeCount: 0, comments: [] })))
    resolveStatus(new Response(JSON.stringify({ liked: false })))
    await vi.waitFor(() => expect(heart.disabled).toBe(false))
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(heart.getAttribute("aria-pressed")).toBe("false")
    expect(element.querySelector("[data-social-like-count]")?.textContent).toBe("0")
  })

  it("does not start duplicate initial work when Astro mounts the same root twice", async () => {
    const fetch = vi.fn((input: RequestInfo) => String(input).startsWith("/api/social?")
      ? response({ likeCount: 0, comments: [] })
      : response({ liked: false }))
    vi.stubGlobal("fetch", fetch)
    const element = root()
    initializeSocialInteractions(element)
    initializeSocialInteractions(element)
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  })

  it("keeps the form disabled on malformed/unavailable responses and offers a visible retry", async () => {
    vi.stubGlobal("fetch", vi.fn(() => response({ likeCount: "bad", comments: [] })))
    const element = root()
    initializeSocialInteractions(element)
    await vi.waitFor(() => expect(element.querySelector<HTMLButtonElement>("[data-social-retry]")?.hidden).toBe(false))
    expect(element.querySelector<HTMLFieldSetElement>("[data-social-inputs]")?.disabled).toBe(true)
    expect(element.querySelector<HTMLButtonElement>("[data-social-retry]")?.hidden).toBe(false)
    expect(element.querySelector("[data-social-status]")?.textContent).toContain("unavailable")
  })

  it("counts Unicode code points and keeps edits made while the submitted comment saves", async () => {
    const name = "𐐀".repeat(60)
    const text = "𐐀".repeat(1000)
    const send = vi.fn(() => response({ comment: { id: receipt, displayName: name, body: text, createdAt: timestamp, status: "pending" } }))
    vi.stubGlobal("fetch", (input: RequestInfo, init: RequestInit) => {
      if (String(input).startsWith("/api/social?")) return response({ likeCount: 0, comments: [] })
      return JSON.parse(String(init.body)).action === "comment" ? send() : response({ liked: false })
    })
    const element = root("unicode")
    initializeSocialInteractions(element)
    await vi.waitFor(() => expect(element.querySelector("fieldset")?.disabled).toBe(false))
    const form = element.querySelector("form")!
    const author = form.querySelector("input")!
    const body = form.querySelector("textarea")!
    const submit = () => form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }))
    author.value = name + "a"
    body.value = text
    submit()
    expect(document.activeElement).toBe(author)
    author.value = name
    body.value += "a"
    submit()
    expect(document.activeElement).toBe(body)
    expect(send).not.toHaveBeenCalled()
    body.value = text
    submit()
    body.value = "A later edit"
    await vi.waitFor(() => expect(element.textContent).toContain("earlier comment"))
    expect(send).toHaveBeenCalledOnce()
    expect(body.value).toBe("A later edit")
    expect(form.dataset.receipt).toBeUndefined()
  })

  it("keeps edits usable when a retry returns an already approved comment", async () => {
    const feed = vi.fn().mockImplementationOnce(() => response({ likeCount: 0, comments: [] }))
      .mockRejectedValue(new Error("Feed offline"))
    const approved = { id: receipt, displayName: "Reader", body: "Original", createdAt: timestamp, status: "approved" as const }
    vi.stubGlobal("fetch", (input: RequestInfo, init: RequestInit) => {
      if (String(input).startsWith("/api/social?")) return feed()
      return JSON.parse(String(init.body)).action === "comment" ? response({ comment: approved }) : response({ liked: false })
    })
    const element = root("approved-retry")
    initializeSocialInteractions(element)
    const form = element.querySelector("form")!
    await vi.waitFor(() => expect(form.querySelector("fieldset")?.disabled).toBe(false))
    form.dataset.receipt = receipt
    form.querySelector("input")!.value = "Reader"
    form.querySelector("textarea")!.value = "Updated"
    form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(element.textContent).toContain("earlier comment"))
    expect(form.querySelector("fieldset")?.disabled).toBe(false)
    expect(form.querySelector("textarea")!.value).toBe("Updated")
    expect(element.querySelector("[data-social-comment-count]")?.textContent).toBe("1")
    expect(element.querySelector(".social-comment")?.textContent).toContain("Original")
    expect(feed).toHaveBeenCalledOnce()
  })

  it("restores a successful private receipt, then removes it after a rejected receipt check", async () => {
    let receiptCheck = false
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo, init: RequestInit) => {
      if (String(input).startsWith("/api/social?")) return response({ likeCount: 0, comments: [] })
      const action = JSON.parse(String(init.body)).action
      if (action === "likeStatus") return response({ liked: false })
      if (action === "comment") return response({ comment: { id: receipt, displayName: "Reader", body: "Private", createdAt: timestamp, status: "pending" } })
      return response({ comment: { id: receipt, displayName: "Reader", body: "Private", createdAt: timestamp, status: receiptCheck ? "rejected" : "pending" } })
    }))
    const element = root()
    initializeSocialInteractions(element)
    await vi.waitFor(() => expect(element.querySelector<HTMLFieldSetElement>("[data-social-inputs]")?.disabled).toBe(false))
    const form = element.querySelector<HTMLFormElement>("form")!
    form.querySelector<HTMLInputElement>("input")!.value = "Reader"
    form.querySelector<HTMLTextAreaElement>("textarea")!.value = "Private"
    form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }))
    await vi.waitFor(() => expect(element.textContent).toContain("private · pending review"))
    expect(element.textContent).toContain("private · pending review")

    const key = "bk:social:pending:micro:back-to-vscode"
    const existingStorage = window.localStorage
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: () => ({
        getItem: (storageKey: string) => storageKey === key ? "[]" : existingStorage.getItem(storageKey),
        setItem: () => { throw new Error("Storage denied") },
      }),
    })
    cleanupSocialInteractions()
    const restored = root()
    initializeSocialInteractions(restored)
    await vi.waitFor(() => expect(restored.textContent).toContain("private · pending review"))

    receiptCheck = true
    cleanupSocialInteractions()
    initializeSocialInteractions(restored)
    await vi.waitFor(() => expect(restored.textContent).toContain("not published"))
    expect(restored.textContent).toContain("not published")
    expect(restored.textContent).not.toContain("private · pending review")
  })
})
