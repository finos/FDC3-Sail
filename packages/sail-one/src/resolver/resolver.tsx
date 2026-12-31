import styles from "./styles.module.css"
import { Popup, PopupButton } from "../popups/popup"
import type { Context } from "@finos/fdc3-context-v3"
import type { AppIdentifier, Intent } from "@finos/fdc3-standard-v3"
import { useState } from "react"
import type { AugmentedAppIntent, AugmentedAppMetadata } from "./types"
import type { TabDetail } from "../state"
import { DEFAULT_ICON, getIcon } from "../icon/app-icon"
import {
  generateStartState,
  generateUniqueExistingAppIntents,
  generateUniqueNewAppIntents,
  isSameAppTarget,
  relevantApps,
  selectResolverChannel,
  selectResolverIntent,
  selectResolverMode,
  type ResolverState,
} from "./resolver-state"

import Color from "color"

function selectHighestContrast(bgColorCSS: string, ...candidates: string[]) {
  const bgColor = Color(bgColorCSS)
  const contrasts: number[] = candidates.map(candidate => {
    return bgColor.contrast(Color(candidate))
  })
  let bestCandidate = candidates[0],
    highestContrast = contrasts[0]
  for (let i = 1; i < contrasts.length; i++) {
    if (contrasts[i]! > highestContrast!) {
      bestCandidate = candidates[i]
      highestContrast = contrasts[i]
    }
  }
  return bestCandidate
}

const LineItemComponent = ({
  li,
  text,
  icon,
  background,
  setState,
  isSelected,
}: {
  li: Intent | AppIdentifier | TabDetail
  text: string
  icon: string
  background: string | null
  setState: (a: Intent | AppIdentifier | TabDetail) => void
  isSelected: (a: Intent | AppIdentifier | TabDetail) => boolean
}) => {
  const selected = isSelected(li)
  const lightBackground = background ? background + "44" : undefined

  return (
    <div
      className={`${styles.lineItem} ${selected ? styles.highlightedLineItem : ""}`}
      onClick={() => {
        setState(li)
      }}
      style={
        background
          ? {
              backgroundColor: selected ? background : lightBackground,
              color: selectHighestContrast(background, "#FFFFFF", "#DDDDDD"),
            }
          : {}
      }
    >
      <img
        src={icon}
        alt={text}
        className={styles.lineItemIcon}
        onError={x => ((x.target as HTMLImageElement).src = DEFAULT_ICON)}
      />
      <div className={styles.lineItemText}>{text}</div>
    </div>
  )
}

function getFirstIcon(a: AugmentedAppMetadata): string {
  return getIcon(a)
}

function getAppTitle(app: AugmentedAppMetadata): string {
  return app.instanceTitle ?? `New ${app.title}`
}

export const ResolverPanel = ({
  context,
  appIntents,
  currentChannel,
  channelDetails,
  closeAction,
  chooseAction,
}: {
  context: Context
  appIntents: AugmentedAppIntent[]
  currentChannel: string | null
  channelDetails: TabDetail[]
  closeAction: () => void
  chooseAction: (
    chosenApp: AppIdentifier | null,
    chosenIntent: string | null,
    chosenChannel: string | null,
  ) => void
}) => {
  const [state, setState]: [ResolverState, (x: ResolverState) => void] = useState(
    generateStartState(appIntents, currentChannel),
  )

  const uniqueChannelDetails = [...new Set(channelDetails)]

  const uniqueExistingAppIntents = generateUniqueExistingAppIntents(appIntents, state.channelId)

  const uniqueNewAppIntents = generateUniqueNewAppIntents(appIntents, state.channelId)

  const intentsToUse = state.newApps ? uniqueNewAppIntents : uniqueExistingAppIntents

  return (
    <Popup
      key="Intent Resolver"
      title={`Where do you want to send this ${context.type}?`}
      area={
        <div className={styles.resolverContainer}>
          <div className={styles.resolverChoiceContainer}>
            <div className={styles.choiceBox}>Location</div>
            <div
              className={` ${styles.choiceBox} ${state.newApps ? "" : styles.highlightedChoiceBox} ${uniqueExistingAppIntents.length > 0 ? styles.activeChoiceBox : styles.inactiveChoiceBox}`}
              onClick={() => {
                setState(selectResolverMode(appIntents, state, false))
              }}
            >
              Use An Existing App
            </div>
            <div
              className={` ${styles.choiceBox} ${state.newApps ? styles.highlightedChoiceBox : ""}`}
              onClick={() => {
                setState(selectResolverMode(appIntents, state, true))
              }}
            >
              Open A New App
            </div>
          </div>
          <div className={styles.resolverPanesContainer}>
            <div className={styles.resolverPane}>
              {uniqueChannelDetails.map(c => (
                <LineItemComponent
                  key={c.id}
                  li={c}
                  text={c.id}
                  background={c.background}
                  icon={c.icon}
                  setState={() => {
                    setState(selectResolverChannel(appIntents, state, c.id))
                  }}
                  isSelected={() => c.id === state.channelId}
                />
              ))}
              <LineItemComponent
                key={"no-channel"}
                li={"No Channel"}
                text={"New Tab"}
                background={null}
                icon={"/icons/logo/logo.svg"}
                setState={() => {
                  setState(selectResolverChannel(appIntents, state, null))
                }}
                isSelected={() => state.channelId === null}
              />
            </div>
            <div className={styles.resolverPane}>
              {intentsToUse.map(i => (
                <LineItemComponent
                  key={i}
                  li={i}
                  icon={"/icons/control/intent.svg"}
                  background={null}
                  text={i}
                  setState={a => {
                    setState(selectResolverIntent(appIntents, state, a as string))
                  }}
                  isSelected={a => a === state.chosenIntent}
                />
              ))}
            </div>
            <div className={styles.resolverPane}>
              {appIntents
                .filter(a => a.intent.name === state.chosenIntent)
                .map(ai => relevantApps(ai, state.newApps, state.channelId))
                .filter(a => a != null)
                .flatMap(a => a.apps)
                .map(i => (
                  <LineItemComponent
                    key={`${i.appId}::${i.instanceId ?? "new"}`}
                    li={i}
                    text={getAppTitle(i)}
                    icon={getFirstIcon(i)}
                    background={null}
                    setState={a => setState({ ...state, chosenApp: a as AppIdentifier })}
                    isSelected={a => isSameAppTarget(a as AppIdentifier, state.chosenApp)}
                  />
                ))}
            </div>
          </div>
        </div>
      }
      buttons={[
        <PopupButton
          key="go"
          text="Go"
          disabled={state.chosenApp == null || state.chosenIntent == null}
          onClick={() => {
            if (state.chosenApp && state.chosenIntent) {
              chooseAction(state.chosenApp, state.chosenIntent, state.channelId)
              closeAction()
            }
          }}
        />,
      ]}
      closeAction={() => {
        chooseAction(null, null, null)
        closeAction()
      }}
      closeName="Cancel"
    />
  )
}
