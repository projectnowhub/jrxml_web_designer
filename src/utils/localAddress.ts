import { isDesktopApp } from "./desktopApp";

// Running locally: the backend lets the app sign in only from
// http://localhost:<port> (exact match). Opened at another name of this
// computer (http://vim-2.localhost:1420, http://127.0.0.1:1420) the same page
// is opened at localhost instead; true when it is on its way there. The desktop
// app is left alone (its own address on Windows is tauri.localhost).
export function moveToLocalhost(): boolean {
  const { hostname, href } = window.location;
  if (isDesktopApp() || !(hostname.endsWith(".localhost") || hostname === "127.0.0.1")) return false;
  const url = new URL(href);
  url.hostname = "localhost";
  window.location.replace(url.href);
  return true;
}
