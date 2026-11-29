import { ConditionKind, type MatrixClient, PushRuleKind } from "matrix-js-sdk"

export const isMuted = (client: MatrixClient, roomId: string) =>
  client.pushRules?.global.override?.some(
    rule =>
      rule.rule_id === roomId &&
      rule.enabled &&
      rule.actions.every(action => action === "dont_notify"),
  ) ?? false

const mute = (client: MatrixClient, roomId: string) =>
  client.addPushRule("global", PushRuleKind.Override, roomId, {
    actions: [],
    conditions: [
      { kind: ConditionKind.EventMatch, key: "room_id", pattern: roomId },
    ],
  })

const unmute = (client: MatrixClient, roomId: string) =>
  isMuted(client, roomId)
    ? client.deletePushRule("global", PushRuleKind.Override, roomId)
    : Promise.resolve()

export const setMuted = (
  client: MatrixClient,
  roomIds: string[],
  muted: boolean,
) =>
  Promise.all(
    roomIds.map(roomId =>
      muted ? mute(client, roomId) : unmute(client, roomId),
    ),
  )
