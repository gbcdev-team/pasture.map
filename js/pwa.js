// PWA: 서비스 워커 등록. file://·로컬 http 외 HTTPS에서만 동작한다.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
