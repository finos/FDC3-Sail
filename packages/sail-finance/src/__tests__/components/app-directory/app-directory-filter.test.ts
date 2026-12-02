import { describe, it, expect } from "vite-plus/test"
import type { DirectoryApp } from "../../../types/common"
import {
  filterApps,
  getAppCategories,
} from "../../../components/app-directory/app-directory-filter"

function makeApp(overrides: Partial<DirectoryApp> & { appId: string }): DirectoryApp {
  return {
    title: overrides.appId,
    type: "web",
    details: { url: "https://example.com" },
    ...overrides,
  }
}

// Each searchable field is isolated in exactly one app so a match can only
// come from the field under test.
const alpha = makeApp({
  appId: "app-one",
  title: "Alpha Board",
  description: "Overview panel",
  categories: ["finance"],
})
const beta = makeApp({
  appId: "beta-widget",
  title: "Second App",
  name: "betaName",
  description: "Nothing here",
  categories: ["finance", "news"],
})
const gamma = makeApp({
  appId: "app-three",
  title: "Third App",
  description: "Gamma insights",
  categories: ["news"],
})
const delta = makeApp({ appId: "delta-tool", title: "Fourth App" })

const apps = [alpha, beta, gamma, delta]

describe("getAppCategories", () => {
  it("de-duplicates, sorts, and ignores apps without categories", () => {
    expect(getAppCategories(apps)).toEqual(["finance", "news"])
  })

  it("returns an empty list for an empty directory", () => {
    expect(getAppCategories([])).toEqual([])
  })

  it("sorts categories alphabetically", () => {
    const unsorted = [
      makeApp({ appId: "z", categories: ["zebra", "apple"] }),
      makeApp({ appId: "m", categories: ["mango", "apple"] }),
    ]
    expect(getAppCategories(unsorted)).toEqual(["apple", "mango", "zebra"])
  })

  it("ignores apps whose categories list is empty", () => {
    expect(getAppCategories([makeApp({ appId: "e", categories: [] })])).toEqual([])
  })
})

describe("filterApps", () => {
  it("returns all apps for an empty query and null category", () => {
    expect(filterApps(apps, "", null)).toEqual(apps)
  })

  it("returns all apps for a whitespace-only query", () => {
    expect(filterApps(apps, "   ", null)).toEqual(apps)
  })

  it("matches the title case-insensitively", () => {
    expect(filterApps(apps, "ALPHA", null)).toEqual([alpha])
  })

  it("matches the name case-insensitively", () => {
    expect(filterApps(apps, "BETANAME", null)).toEqual([beta])
  })

  it("matches the appId case-insensitively", () => {
    expect(filterApps(apps, "DELTA-TOOL", null)).toEqual([delta])
  })

  it("matches the description case-insensitively", () => {
    expect(filterApps(apps, "gamma", null)).toEqual([gamma])
  })

  it("requires every word of a multi-word query", () => {
    expect(filterApps(apps, "alpha board", null)).toEqual([alpha])
    expect(filterApps(apps, "alpha gamma", null)).toEqual([])
  })

  it("does not care about word order", () => {
    expect(filterApps(apps, "board alpha", null)).toEqual([alpha])
  })

  it("matches words across different fields", () => {
    expect(filterApps(apps, "alpha overview", null)).toEqual([alpha])
  })

  it("filters by category alone", () => {
    expect(filterApps(apps, "", "news")).toEqual([beta, gamma])
  })

  it("combines category and query with AND", () => {
    expect(filterApps(apps, "beta", "finance")).toEqual([beta])
    expect(filterApps(apps, "alpha", "news")).toEqual([])
  })

  it("returns nothing when no app matches the query", () => {
    expect(filterApps(apps, "zzz", null)).toEqual([])
  })

  it("returns nothing for a category no app has", () => {
    expect(filterApps(apps, "", "does-not-exist")).toEqual([])
  })
})
