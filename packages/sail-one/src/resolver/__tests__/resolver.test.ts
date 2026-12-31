import { describe, expect, it } from "vite-plus/test"
import type { AugmentedAppIntent } from "../types"
import {
  generateStartState,
  isSameAppTarget,
  selectResolverChannel,
  selectResolverIntent,
  selectResolverMode,
} from "../resolver-state"

describe("generateStartState", () => {
  it("never leaves chosenIntent as undefined when both the existing-app and new-app intent lists are empty", () => {
    const appIntents: AugmentedAppIntent[] = [
      {
        intent: { name: "ViewChart" },
        apps: [
          {
            appId: "app1",
            instanceId: "instance-1",
            channelData: { id: "OtherChannel", icon: "", background: "" },
          },
        ],
      },
    ]

    const state = generateStartState(appIntents, "CurrentChannel")
    expect(state.chosenIntent).toBeNull()
  })
})

describe("resolver state transitions", () => {
  const mixedIntents: AugmentedAppIntent[] = [
    {
      intent: { name: "ViewChart" },
      apps: [
        {
          appId: "chartApp",
          instanceId: "inst-one",
          channelData: { id: "One", icon: "", background: "" },
        },
      ],
    },
    {
      intent: { name: "TradeOrder" },
      apps: [
        {
          appId: "orderApp",
          channelData: null,
        },
        {
          appId: "orderApp2",
          instanceId: "inst-two",
          channelData: { id: "Two", icon: "", background: "" },
        },
      ],
    },
  ]

  it("resets chosenIntent and chosenApp when switching to a mode where the previous intent is unavailable", () => {
    const initial = generateStartState(mixedIntents, "One")
    expect(initial.newApps).toBe(false)
    expect(initial.chosenIntent).toBe("ViewChart")

    const switched = selectResolverMode(mixedIntents, initial, true)
    expect(switched.newApps).toBe(true)
    expect(switched.chosenIntent).toBe("TradeOrder")
    expect(switched.chosenApp).toEqual({ appId: "orderApp", channelData: null })
  })

  it("ignores switching to Existing App mode when no existing apps exist on the selected channel", () => {
    const initial = generateStartState(mixedIntents, "Three")
    expect(initial.newApps).toBe(true)

    const unchanged = selectResolverMode(mixedIntents, initial, false)
    expect(unchanged).toBe(initial)
  })

  it("updates chosenIntent and chosenApp when changing channels so stale selections from the old channel are not kept", () => {
    const initial = generateStartState(mixedIntents, "One")
    expect(initial.chosenIntent).toBe("ViewChart")
    expect(initial.chosenApp?.instanceId).toBe("inst-one")

    const onTwo = selectResolverChannel(mixedIntents, initial, "Two")
    expect(onTwo.channelId).toBe("Two")
    expect(onTwo.chosenIntent).toBe("TradeOrder")
    expect(onTwo.chosenApp?.instanceId).toBe("inst-two")

    const onEmpty = selectResolverChannel(mixedIntents, initial, "Three")
    expect(onEmpty.chosenIntent).toBeNull()
    expect(onEmpty.chosenApp).toBeNull()
  })

  it("selects the first matching app when changing intent and preserves chosenApp when valid across channel switch in new-app mode", () => {
    const start = selectResolverMode(mixedIntents, generateStartState(mixedIntents, "One"), true)
    const afterTwo = selectResolverChannel(mixedIntents, start, "Two")
    expect(afterTwo.chosenIntent).toBe("TradeOrder")
    expect(afterTwo.chosenApp).toEqual({ appId: "orderApp", channelData: null })

    const picked = selectResolverIntent(mixedIntents, afterTwo, "TradeOrder")
    expect(picked).toBe(afterTwo)
  })

  it("isSameAppTarget compares by appId and instanceId regardless of object identity", () => {
    expect(isSameAppTarget({ appId: "a" }, { appId: "a" })).toBe(true)
    expect(isSameAppTarget({ appId: "a", instanceId: "1" }, { appId: "a", instanceId: "1" })).toBe(
      true,
    )
    expect(isSameAppTarget({ appId: "a", instanceId: "1" }, { appId: "a", instanceId: "2" })).toBe(
      false,
    )
    expect(isSameAppTarget(null, { appId: "a" })).toBe(false)
    expect(isSameAppTarget(null, null)).toBe(true)
  })
})
