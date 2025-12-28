import webpush from "web-push";
import { config } from "../config.js";

const pushEnabled = Boolean(config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY && config.VAPID_SUBJECT);

if (pushEnabled) {
  webpush.setVapidDetails(config.VAPID_SUBJECT!, config.VAPID_PUBLIC_KEY!, config.VAPID_PRIVATE_KEY!);
}

export function assertPushEnabled() {
  if (!pushEnabled) throw new Error("push_not_configured");
}

export async function sendPushNotification(
  subscription: webpush.PushSubscription,
  payload: Record<string, unknown>
) {
  assertPushEnabled();
  await webpush.sendNotification(subscription, JSON.stringify(payload));
}

