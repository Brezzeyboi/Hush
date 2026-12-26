"use strict";

// Keep the invite in this tab while the APK downloads in a new one.
function androidDownloadLink(context = "menu") {
  if (window.HushAndroid || location.protocol !== "https:") return "";
  const url = "https://github.com/Brezzeyboi/Hush/releases/latest/download/Hush.apk";
  const attrs = 'href="' + url + '" target="_blank" rel="noopener noreferrer"';
  if (context === "invite") {
    return '<p class="jamCopy getHush">Don’t have Hush yet? ' +
      '<a ' + attrs + '>Download for Android</a></p>';
  }
  return '<a class="simple getHush" ' + attrs + '>' + I("Smartphone") +
    '<span class="grow">Download for Android</span><small>APK</small>' + I("ChevronRight") + '</a>';
}

if (!window.HushAndroid && location.protocol === "https:") {
  fetch("/api/android", {referrerPolicy:"no-referrer"})
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (data?.available === true) document.documentElement.classList.add("androidAvailable");
    })
    .catch(() => {}); // Offline and unreleased builds retain the web player.
}
