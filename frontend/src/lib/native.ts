// Bridge to the native iOS/Android shell (/app/mobile), which loads this web app in a WebView.
// Native → web: window.__NATIVE__ + "native-state" events. Web → native: ReactNativeWebView.postMessage.
export interface NativeState { platform: "ios" | "android"; permission: "granted" | "denied" | "undetermined"; canAskAgain: boolean; token: string | null }

declare global {
  interface Window { ReactNativeWebView?: { postMessage: (m: string) => void }; __NATIVE__?: NativeState }
}

export const isNativeApp = () => typeof window !== "undefined" && !!window.ReactNativeWebView;
export const nativeState = (): NativeState | null => (typeof window !== "undefined" ? window.__NATIVE__ ?? null : null);

export function postNative(msg: { type: "push-request" | "open-settings" | "push-state" }) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(msg));
}

export function onNativeState(cb: (s: NativeState) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<NativeState>).detail);
  window.addEventListener("native-state", h);
  return () => window.removeEventListener("native-state", h);
}

/** Asks the phone for notification permission and resolves with the new state (token included when granted). */
export function requestNativePush(): Promise<NativeState | null> {
  return new Promise((resolve) => {
    const t = window.setTimeout(() => { off(); resolve(nativeState()); }, 30000);
    const off = onNativeState((s) => { window.clearTimeout(t); off(); resolve(s); });
    postNative({ type: "push-request" });
  });
}
