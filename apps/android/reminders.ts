import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import type { PlanItem } from "@swa/api-client";
import { catalogue, tr } from "@swa/content";
import { getDiscreet } from "./settings";

/**
 * Local daily reminders from the plan's reminder times. The plan on the server is the source of truth:
 * every sync cancels what is scheduled on the phone and schedules the plan again (cheap, a handful of alarms).
 * Timing is best effort (no exact-alarm permission): Android may deliver a few minutes late, which suits a nudge.
 */
const CHANNEL = "reminders";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

let channelReady: Promise<unknown> | null = null;
// The Android 13+ permission prompt only appears once a channel exists.
const ensureChannel = () =>
  (channelReady ??= Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Gentle reminders",
    description: "The times you chose for your activities",
    importance: AndroidImportance.DEFAULT,
  }));

export type Permission = "granted" | "denied" | "undetermined";

export async function permission(): Promise<Permission> {
  return (await Notifications.getPermissionsAsync()).status as Permission;
}

/** Ask once, only when the user picks a reminder time. Returns the resulting status. */
export async function askPermission(): Promise<Permission> {
  await ensureChannel();
  const p = await Notifications.getPermissionsAsync();
  if (p.status === "granted" || !p.canAskAgain) return p.status as Permission;
  return (await Notifications.requestPermissionsAsync()).status as Permission;
}

/** Make the phone's scheduled reminders match the plan. Returns how many are scheduled. */
export async function syncReminders(items: PlanItem[]): Promise<number> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if ((await permission()) !== "granted") return 0;
  await ensureChannel();
  const discreet = getDiscreet(); // lock-screen text never names the activity when on (the default)
  for (const item of items) {
    const act = catalogue.find((a) => a.id === item.activityId);
    if (!act) continue;
    for (const t of item.reminders) {
      const [hour, minute] = t.split(":").map(Number);
      await Notifications.scheduleNotificationAsync({
        identifier: `${act.id}@${t}`,
        content: { title: discreet ? tr("reminder.discreetTitle") : act.title.en, body: tr("reminder.body"), data: { activityId: act.id } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
      });
    }
  }
  return (await Notifications.getAllScheduledNotificationsAsync()).length;
}

/** On sign-out: nothing from this account should ring on the phone. */
export const clearReminders = () => Notifications.cancelAllScheduledNotificationsAsync();
