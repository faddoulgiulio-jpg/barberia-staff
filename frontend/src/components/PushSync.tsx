import { useEffect } from "react";
import { onNativeState } from "@/lib/native";
import { BANNER_DONE_KEY, syncPush } from "@/lib/push";
import { useMe } from "@/lib/shop";

/** Keeps this device's push token registered for the signed-in user (staff or client). */
export default function PushSync() {
  const me = useMe();
  const uid = me.data?.user_id;
  useEffect(() => {
    if (!uid) return;
    void syncPush().catch(() => undefined);
    return onNativeState((s) => {
      if (s.permission === "granted") localStorage.setItem(BANNER_DONE_KEY, "1");
      void syncPush().catch(() => undefined);
    });
  }, [uid]);
  return null;
}
