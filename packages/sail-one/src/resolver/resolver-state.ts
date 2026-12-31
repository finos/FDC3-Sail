import type { AppIdentifier, Intent } from "@finos/fdc3-standard-v3"
import type { AugmentedAppIntent } from "./types"

export type ResolverState = {
  newApps: boolean
  chosenIntent: string | null
  chosenApp: AppIdentifier | null
  channelId: string | null
}

export function relevantApps(
  a: AugmentedAppIntent,
  newApps: boolean,
  currentChannel: string | null,
): AugmentedAppIntent | null {
  const out: AugmentedAppIntent = {
    intent: a.intent,
    apps: a.apps
      .filter(x => (newApps ? !x.instanceId : x.instanceId))
      .filter(x => {
        if (!newApps) {
          // only show apps that are in the current channel
          return x.channelData?.id === currentChannel
        }
        return true
      }),
  }

  return out.apps.length === 0 ? null : out
}

function firstApp(
  appIntents: AugmentedAppIntent[],
  intent: string,
  newApps: boolean,
  currentChannel: string | null,
): AppIdentifier | null {
  const relevant = appIntents
    .filter(a => a.intent.name === intent)
    .map(a => relevantApps(a, newApps, currentChannel))
    .filter(a => a != null)
    .flatMap(a => a.apps)

  return relevant[0] ?? null
}

export function generateUniqueExistingAppIntents(
  appIntents: AugmentedAppIntent[],
  currentChannel: string | null,
): Intent[] {
  return appIntents
    .filter(a => relevantApps(a, false, currentChannel) != null)
    .map(a => a.intent.name)
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort()
}

export function generateUniqueNewAppIntents(
  appIntents: AugmentedAppIntent[],
  currentChannel: string | null,
): Intent[] {
  return appIntents
    .filter(a => relevantApps(a, true, currentChannel) != null)
    .map(a => a.intent.name)
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort()
}

export function isSameAppTarget(a: AppIdentifier | null, b: AppIdentifier | null): boolean {
  if (a === b) {
    return true
  }
  if (!a || !b) {
    return false
  }
  return a.appId === b.appId && (a.instanceId ?? undefined) === (b.instanceId ?? undefined)
}

export function selectResolverMode(
  appIntents: AugmentedAppIntent[],
  prev: ResolverState,
  newApps: boolean,
): ResolverState {
  if (prev.newApps === newApps) {
    return prev
  }
  const availableIntents = newApps
    ? generateUniqueNewAppIntents(appIntents, prev.channelId)
    : generateUniqueExistingAppIntents(appIntents, prev.channelId)
  if (!newApps && availableIntents.length === 0) {
    return prev
  }
  const nextIntent =
    prev.chosenIntent && availableIntents.includes(prev.chosenIntent)
      ? prev.chosenIntent
      : (availableIntents[0] ?? null)
  return {
    newApps,
    chosenIntent: nextIntent,
    chosenApp: nextIntent ? firstApp(appIntents, nextIntent, newApps, prev.channelId) : null,
    channelId: prev.channelId,
  }
}

export function selectResolverChannel(
  appIntents: AugmentedAppIntent[],
  prev: ResolverState,
  channelId: string | null,
): ResolverState {
  const availableIntents = prev.newApps
    ? generateUniqueNewAppIntents(appIntents, channelId)
    : generateUniqueExistingAppIntents(appIntents, channelId)
  const nextIntent =
    prev.chosenIntent && availableIntents.includes(prev.chosenIntent)
      ? prev.chosenIntent
      : (availableIntents[0] ?? null)

  let nextApp: AppIdentifier | null = null
  if (nextIntent) {
    const candidates = appIntents
      .filter(a => a.intent.name === nextIntent)
      .map(ai => relevantApps(ai, prev.newApps, channelId))
      .filter(a => a != null)
      .flatMap(a => a.apps)
    if (prev.chosenApp && candidates.some(c => isSameAppTarget(c, prev.chosenApp))) {
      nextApp = prev.chosenApp
    } else {
      nextApp = candidates[0] ?? null
    }
  }

  return {
    newApps: prev.newApps,
    chosenIntent: nextIntent,
    chosenApp: nextApp,
    channelId,
  }
}

export function selectResolverIntent(
  appIntents: AugmentedAppIntent[],
  prev: ResolverState,
  intent: string,
): ResolverState {
  if (prev.chosenIntent === intent) {
    return prev
  }
  return {
    newApps: prev.newApps,
    chosenIntent: intent,
    chosenApp: firstApp(appIntents, intent, prev.newApps, prev.channelId),
    channelId: prev.channelId,
  }
}

export function generateStartState(
  appIntents: AugmentedAppIntent[],
  currentChannel: string | null,
): ResolverState {
  const uniqueExistingAppIntents = generateUniqueExistingAppIntents(appIntents, currentChannel)
  const uniqueNewAppIntents = generateUniqueNewAppIntents(appIntents, currentChannel)

  if (uniqueExistingAppIntents.length > 0) {
    const intent = uniqueExistingAppIntents[0]!
    return {
      newApps: false,
      chosenApp: firstApp(appIntents, intent, false, currentChannel),
      chosenIntent: intent,
      channelId: currentChannel,
    }
  }

  const intent = uniqueNewAppIntents[0] ?? null
  return {
    newApps: true,
    chosenApp: intent ? firstApp(appIntents, intent, true, currentChannel) : null,
    chosenIntent: intent,
    channelId: currentChannel,
  }
}
