import { useState, useEffect } from "react";
import { Icon } from "./components/Controls";
const apk =
  "https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk";
let availability: Promise<boolean> | undefined;
function available() {
  return (availability ??= fetch("/api/android", {
    referrerPolicy: "no-referrer",
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => data?.available === true)
    .catch(() => false));
}
export function Download({ compact = false }: { compact?: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if ("HushAndroid" in window) return;
    let active = true;
    available().then((ok) => {
      if (active) setShow(ok);
    });
    return () => {
      active = false;
    };
  }, []);
  if (!show) return null;
  const props = { href: apk, target: "_blank", rel: "noopener noreferrer" };
  return compact ? (
    <p className="jamCopy getHush">
      Don’t have Hush yet? <a {...props}>Download for Android</a>
    </p>
  ) : (
    <a className="simple getHush" {...props}>
      <Icon name="Smartphone" />
      <span className="grow">Download for Android</span>
      <small>APK</small>
      <Icon name="ChevronRight" />
    </a>
  );
}
