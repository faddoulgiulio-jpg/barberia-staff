import { apiGet, apiPost } from "./api";
import { isNativeApp, nativeState, postNative, requestNativePush } from "./native";
import type { NativePushIn, NativePushOut, PushKey, PushSubIn } from "./types";

const OFF_KEY = "push-off";          // user switched notifications off on this device (profile toggle)
export const BANNER_DONE_KEY = "push-banner-done"; // once permission is granted the banner never comes back

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const userOff = () => localStorage.getItem(OFF_KEY) === "1";

function urlB64ToUint8Array(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** True once the browser/phone permission is granted, regardless of whether the subscription was saved yet. */
export function permissionGranted(): boolean {
  if (isNativeApp()) return nativeState()?.permission === "granted";
  return pushSupported() && Notification.permission === "granted";
}

/** Calls cb whenever the notification permission may have changed (native event, browser permission change, tab refocus). */
export function watchPermission(cb: () => void): () => void {
  const offs: (() => void)[] = [];
  const onNative = () => cb();
  window.addEventListener("native-state", onNative);
  offs.push(() => window.removeEventListener("native-state", onNative));
  const onVis = () => { if (document.visibilityState === "visible") cb(); };
  document.addEventListener("visibilitychange", onVis);
  offs.push(() => document.removeEventListener("visibilitychange", onVis));
  if (!isNativeApp() && navigator.permissions?.query) {
    void navigator.permissions.query({ name: "notifications" as PermissionName }).then((st) => {
      st.addEventListener("change", cb);
      offs.push(() => st.removeEventListener("change", cb));
    }).catch(() => undefined);
  }
  return () => offs.forEach((f) => f());
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

export type PushStatus = "on" | "off" | "denied" | "unsupported" | "needs-install";

export async function pushStatus(): Promise<PushStatus> {
  if (isNativeApp()) {
    const s = nativeState();
    if (!s) return "off";
    if (s.permission === "granted") return userOff() ? "off" : "on";
    return s.permission === "denied" && !s.canAskAgain ? "denied" : "off";
  }
  if (!pushSupported()) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted" || userOff()) return "off";
  return (await currentSubscription()) ? "on" : "off";
}

async function registerNative(): Promise<boolean> {
  const s = nativeState();
  if (!s?.token || s.permission !== "granted") return false;
  await apiPost<void>("/push/native", { platform: s.platform, device_token: s.token } satisfies NativePushIn);
  return true;
}

async function subscribeWeb() {
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  const { public_key } = await apiGet<PushKey>("/push/public-key");
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(public_key) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await apiPost<void>("/push/subscribe", { endpoint: json.endpoint, keys: json.keys } satisfies PushSubIn);
}

/** Ask permission (native phone or browser), then register this device with the backend. */
export async function enablePush(): Promise<"ok" | "denied" | "unsupported"> {
  if (isNativeApp()) {
    const s = await requestNativePush();
    if (s?.permission !== "granted") {
      if (s && !s.canAskAgain) postNative({ type: "open-settings" });
      return "denied";
    }
    localStorage.removeItem(OFF_KEY);
    return (await registerNative()) ? "ok" : "unsupported";
  }
  if (!pushSupported()) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  await subscribeWeb();
  localStorage.removeItem(OFF_KEY);
  return "ok";
}

/** Removes this device's token/subscription from the backend (logout or the profile switch). */
export async function forgetDevice(): Promise<void> {
  const s = nativeState();
  if (isNativeApp() && s?.token) {
    await apiPost<void>("/push/native/unregister", { device_token: s.token } satisfies NativePushOut).catch(() => undefined);
  }
  const sub = await currentSubscription().catch(() => null);
  if (sub) {
    await apiPost<void>("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  }
}

export async function disablePush(): Promise<void> {
  localStorage.setItem(OFF_KEY, "1");
  await forgetDevice();
}

/** Every app open while signed in: refresh the token (tokens rotate) unless the user switched it off. */
export async function syncPush(): Promise<void> {
  if (userOff()) return;
  if (isNativeApp()) {
    postNative({ type: "push-state" });
    await registerNative();
  } else if (pushSupported() && Notification.permission === "granted") {
    await subscribeWeb();
  }
}
