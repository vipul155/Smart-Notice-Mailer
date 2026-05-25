import webpush from 'web-push';
import { databaseState } from '../lib/database.js';
import { demoStore } from '../lib/demoStore.js';
import { PushSubscription } from '../models/PushSubscription.js';

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;

if (publicKey && privateKey) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@smartnotice.ai',
    publicKey,
    privateKey
  );
}

export function getVapidPublicKey() {
  return publicKey || '';
}

export async function savePushSubscription(userId, subscription) {
  if (databaseState.connected) {
    return PushSubscription.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      { user: userId, ...subscription },
      { upsert: true, new: true }
    );
  }

  const index = demoStore.pushSubscriptions.findIndex((item) => item.endpoint === subscription.endpoint);
  const record = { ...subscription, user: userId };
  if (index >= 0) demoStore.pushSubscriptions[index] = record;
  else demoStore.pushSubscriptions.push(record);
  return record;
}

export async function notifyUsers(userIds, payload) {
  if (!publicKey || !privateKey) {
    console.log('Push skipped. VAPID keys are not configured.');
    return;
  }

  const ids = userIds.map((id) => id.toString());
  const subscriptions = databaseState.connected
    ? await PushSubscription.find({ user: { $in: ids } })
    : demoStore.pushSubscriptions.filter((item) => ids.includes(item.user?.toString()));

  await Promise.allSettled(
    subscriptions.map((subscription) =>
      webpush.sendNotification(subscription, JSON.stringify(payload))
    )
  );
}
