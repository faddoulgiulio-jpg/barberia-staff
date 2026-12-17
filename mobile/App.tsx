/**
 * Native shell for iOS and Android: shows the barbershop web app (clients and staff) in a WebView
 * and adds real native push notifications (APNs / FCM through Emergent's relay), working with the app closed.
 *
 * Bridge with the web app (frontend/src/lib/native.ts):
 *   native → web: window.__NATIVE__ = { platform, permission, canAskAgain, token } + "native-state" event
 *   web → native: { type: "push-request" | "push-state" | "open-settings" }
 * The web app (signed in) sends the device token to POST /api/push/native and removes it at logout.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, BackHandler, Linking, Platform, StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ComponentType, Ref } from "react";
import { WebView, type WebViewMessageEvent, type WebViewProps } from "react-native-webview";

// react-native-webview's class typings don't line up with React 19.3's; same component, explicit prop type.
const WV = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? "").replace(/\/$/, "");
const BG = "#161616";

// 1. Foreground display, module scope
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

// 2. Android channel, module scope (max importance: heads-up banner + sound)
if (Platform.OS === "android") {
  void Notifications.setNotificationChannelAsync("default", {
    name: "Avvisi e promemoria",
    importance: Notifications.AndroidImportance.MAX,
    sound: "default",
  });
}

type NativeState = { platform: "ios" | "android"; permission: string; canAskAgain: boolean; token: string | null };

async function readState(): Promise<NativeState> {
  const platform = Platform.OS === "ios" ? "ios" : "android";
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  let token: string | null = null;
  if (status === "granted") {
    try { token = (await Notifications.getDevicePushTokenAsync()).data as string; } catch { token = null; }
  }
  return { platform, permission: status, canAskAgain, token };
}

const toUrl = (link?: string) => {
  if (!link) return null;
  if (link.startsWith("http")) return link;
  return `${WEB_URL}${link.startsWith("/") ? "" : "/"}${link}`;
};

const isInternal = (url: string) => {
  if (url.startsWith(WEB_URL) || url.startsWith("about:") || url.startsWith("blob:") || url.startsWith("data:")) return true;
  try { return /(^|\.)clerk\.|clerk\.accounts\.dev$|accounts\.dev$/.test(new URL(url).hostname); } catch { return false; }
};

function Shell() {
  const web = useRef<WebView>(null);
  const [startUrl, setStartUrl] = useState<string | null>(null);
  const [initial, setInitial] = useState<NativeState | null>(null);
  const canGoBack = useRef(false);

  const push = useCallback(async () => {
    const s = await readState();
    web.current?.injectJavaScript(
      `window.__NATIVE__=${JSON.stringify(s)};window.dispatchEvent(new CustomEvent("native-state",{detail:window.__NATIVE__}));true;`);
    return s;
  }, []);

  const open = useCallback((data: Record<string, unknown>) => {
    const url = toUrl((data.deeplink || data.action_url) as string | undefined);
    if (!url) return;
    if (!isInternal(url)) { void Linking.openURL(url); return; }
    web.current?.injectJavaScript(`window.location.assign(${JSON.stringify(url)});true;`);
  }, []);

  // Start: state for the web app + notification that launched the app from closed (3/4)
  useEffect(() => {
    (async () => {
      const [s, last] = await Promise.all([readState(), Notifications.getLastNotificationResponseAsync()]);
      setInitial(s);
      setStartUrl(toUrl(last?.notification.request.content.data?.action_url as string | undefined)
        ?? toUrl(last?.notification.request.content.data?.deeplink as string | undefined) ?? WEB_URL);
    })();
  }, []);

  useEffect(() => {
    // 3. Tap while the app is running
    const tapSub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data || {}));
    // tokens rotate: refresh when the app comes back to the foreground
    const appSub = AppState.addEventListener("change", (st) => { if (st === "active") void push(); });
    const backSub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack.current) { web.current?.goBack(); return true; }
      return false;
    });
    // 5. Weekly nudge for users who denied permission (canAskAgain is false)
    (async () => {
      const { status, canAskAgain } = await Notifications.getPermissionsAsync();
      if (status !== "denied" || canAskAgain) return;
      const last = await AsyncStorage.getItem("pushNudgeAt");
      if (last && Date.now() - Number(last) <= 7 * 24 * 60 * 60 * 1000) return;
      Alert.alert("Notifiche disattivate", "Attivale per ricevere promemoria e avvisi sui posti liberi.", [
        { text: "Più tardi", style: "cancel", onPress: () => void AsyncStorage.setItem("pushNudgeAt", String(Date.now())) },
        { text: "Apri impostazioni", onPress: async () => { await AsyncStorage.setItem("pushNudgeAt", String(Date.now())); void Linking.openSettings(); } },
      ]);
    })();
    return () => { tapSub.remove(); appSub.remove(); backSub.remove(); };
  }, [open, push]);

  const onMessage = useCallback(async (e: WebViewMessageEvent) => {
    let msg: { type?: string } = {};
    try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (msg.type === "push-request") {
      await Notifications.requestPermissionsAsync(); // permission first, then token
      await push();
    } else if (msg.type === "push-state") {
      await push();
    } else if (msg.type === "open-settings") {
      void Linking.openSettings();
    }
  }, [push]);

  if (!startUrl || !initial) {
    return <View style={styles.center}><ActivityIndicator color="#8a9a5b" /></View>;
  }
  return (
    <WV
      ref={web}
      source={{ uri: startUrl }}
      style={styles.web}
      originWhitelist={["*"]}
      injectedJavaScriptBeforeContentLoaded={`window.__NATIVE__=${JSON.stringify(initial)};true;`}
      onMessage={onMessage}
      onLoadEnd={() => void push()}
      onNavigationStateChange={(n: { canGoBack: boolean }) => { canGoBack.current = n.canGoBack; }}
      onShouldStartLoadWithRequest={(req: { url: string }) => {
        if (isInternal(req.url)) return true;
        void Linking.openURL(req.url); // tel:, mailto:, WhatsApp, maps, Google Calendar
        return false;
      }}
      applicationNameForUserAgent="OfficinaBarbiereApp/1.0"
      sharedCookiesEnabled
      domStorageEnabled
      javaScriptEnabled
      allowsBackForwardNavigationGestures
      pullToRefreshEnabled
      setSupportMultipleWindows={false}
      startInLoadingState
      renderLoading={() => <View style={styles.center}><ActivityIndicator color="#8a9a5b" /></View>}
    />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <StatusBar style="light" />
        <Shell />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  web: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG },
});
