/* Faith for Everyday Life: shared runtime for the library and the planners.
   In the iPhone app it shows the AdMob banner (after Google's consent form and Apple's tracking
   prompt), keeps the status bar dark on the light pages, and turns PDF and backup downloads into
   the share sheet. On the web it does nothing but the layout. Keys come from launchpad-config.js. */
(function () {
  "use strict";
  var CAP = window.Capacitor;
  var NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
  var PLATFORM = NATIVE && CAP.getPlatform ? CAP.getPlatform() : "web";
  var CFG = window.LAUNCHPAD_CONFIG && typeof window.LAUNCHPAD_CONFIG === "object" ? window.LAUNCHPAD_CONFIG : {};
  var root = document.documentElement;
  if (NATIVE) root.classList.add("fe-native");

  function plug(name) {
    if (!NATIVE) return null;
    try { return (CAP.registerPlugin && CAP.registerPlugin(name)) || (CAP.Plugins && CAP.Plugins[name]) || null; }
    catch (e) { return (CAP.Plugins && CAP.Plugins[name]) || null; }
  }
  var Share = plug("Share"), Files = plug("Filesystem"), Bar = plug("StatusBar");
  if (Bar) { try { Bar.setStyle({ style: "LIGHT" }).catch(function () {}); } catch (e) {} }

  /* ---------- toast */
  var toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!document.body) return;
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "fe-toast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  /* ---------- files: share instead of download */
  function cleanName(n) { return String(n || "file").replace(/[^A-Za-z0-9._-]+/g, "-"); }
  function shareFile(path, title) {
    return Share.share({ title: title, files: [path] }).catch(function (e) {
      if (!/cancel/i.test(String(e && (e.message || e)))) toast("Couldn't open the share sheet.");
    });
  }
  function saveFile(name, content, type) {
    if (!Files || !Share) { toast("Sharing isn't available here."); return; }
    var path = cleanName(name);
    return Files.writeFile({ path: path, data: String(content), directory: "CACHE", encoding: "utf8" })
      .then(function (r) { return shareFile(r.uri, name); })
      .catch(function () { toast("Couldn't save the file."); });
  }
  function blobToBase64(blob) {
    return new Promise(function (ok, bad) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); ok(s.slice(s.indexOf(",") + 1)); };
      fr.onerror = bad; fr.readAsDataURL(blob);
    });
  }
  function sharePdf(href, name) {
    if (!Files || !Share) { location.href = href; return; }
    toast("Opening the PDF…");
    return fetch(href).then(function (r) { if (!r.ok) throw new Error("missing"); return r.blob(); })
      .then(blobToBase64)
      .then(function (b64) { return Files.writeFile({ path: cleanName(name), data: b64, directory: "CACHE" }); })
      .then(function (r) { return shareFile(r.uri, name); })
      .catch(function () { toast("Couldn't open the PDF."); });
  }

  /* ---------- ads */
  var ADS = NATIVE && CFG.admob ? CFG.admob : null;
  var TEST = { ios: "ca-app-pub-3940256099942544/2934735716", android: "ca-app-pub-3940256099942544/6300978111" };
  var UNIT = !ADS ? null : ADS.testing ? TEST[PLATFORM] : ADS[PLATFORM + "Banner"] || null;
  var AdM = UNIT ? plug("AdMob") : null;
  var ad = { state: AdM ? "off" : "none", privacy: false };
  function setAdHeight(h) {
    h = Math.round(h || 0);
    if (h > 0) { root.style.setProperty("--ad-h", h + "px"); try { sessionStorage.setItem("fe-ad-h", String(h)); } catch (e) {} root.classList.add("fe-ad-on"); }
  }
  function adsStart() {
    if (!AdM) return Promise.resolve();
    var saved = 0; try { saved = Number(sessionStorage.getItem("fe-ad-h")) || 0; } catch (e) {}
    if (saved) setAdHeight(saved);
    ad.state = "starting";
    return AdM.requestConsentInfo()
      .then(function (ci) { return ci && ci.isConsentFormAvailable && ci.status === "REQUIRED" ? AdM.showConsentForm() : ci; })
      .then(function (ci) {
        ad.privacy = !!(ci && ci.privacyOptionsRequirementStatus === "REQUIRED");
        try { localStorage.setItem("fe-ad-privacy", ad.privacy ? "1" : "0"); } catch (e) {}
        document.dispatchEvent(new CustomEvent("fe-ads"));
        if (!ci || !ci.canRequestAds) { ad.state = "off-consent"; root.classList.remove("fe-ad-on"); throw "stop"; }
        if (PLATFORM !== "ios") return;
        return AdM.trackingAuthorizationStatus().then(function (t) {
          if (t && t.status === "notDetermined") return AdM.requestTrackingAuthorization();
        }).catch(function () {});
      })
      .then(function () { return AdM.initialize({ maxAdContentRating: "ParentalGuidance" }); })
      .then(function () {
        try { AdM.addListener("bannerAdSizeChanged", function (z) { if (z && z.height > 0) setAdHeight(z.height); }); } catch (e) {}
        var shown = false; try { shown = sessionStorage.getItem("fe-ad-shown") === "1"; } catch (e) {}
        var resume = shown ? AdM.resumeBanner().then(function () { return true; }, function () { return false; }) : Promise.resolve(false);
        return resume.then(function (ok) {
          if (ok) return;
          return AdM.showBanner({ adId: UNIT, adSize: "ADAPTIVE_BANNER", position: "BOTTOM_CENTER", margin: 0 })
            .then(function () { try { sessionStorage.setItem("fe-ad-shown", "1"); } catch (e) {} });
        });
      })
      .then(function () { ad.state = "shown"; root.classList.add("fe-ad-on"); })
      .catch(function (e) { if (e !== "stop") { ad.state = "off-error"; root.classList.remove("fe-ad-on"); } });
  }
  function adPrivacyNeeded() {
    if (!AdM) return false;
    if (ad.privacy) return true;
    try { return localStorage.getItem("fe-ad-privacy") === "1"; } catch (e) { return false; }
  }
  function adPrivacy() { if (AdM) AdM.showPrivacyOptionsForm().catch(function () {}); }

  /* ---------- page wiring */
  function onReady() {
    var id = document.body.getAttribute("data-planner");
    if (id) { try { localStorage.setItem("faith-last", id); } catch (e) {} }

    // The bar shows the planner's name once the page header scrolls away.
    var bar = document.querySelector(".fe-bar");
    if (bar) {
      var tick = function () { bar.classList.toggle("fe-scrolled", window.scrollY > 120); };
      window.addEventListener("scroll", tick, { passive: true }); tick();
    }

    // In the app, PDF links open the share sheet (save to Files, open in Books, print).
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || !NATIVE) return;
      var href = a.getAttribute("href");
      if (/\.pdf$/i.test(href)) {
        e.preventDefault(); e.stopPropagation();
        sharePdf(href, (id || "planner") + "-planner.pdf");
      }
    }, true);

    adsStart();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReady); else onReady();

  window.FE = {
    native: NATIVE, platform: PLATFORM, toast: toast, saveFile: saveFile, sharePdf: sharePdf,
    adPrivacyNeeded: adPrivacyNeeded, adPrivacy: adPrivacy,
    get ads() { return { state: ad.state, unit: UNIT, privacy: adPrivacyNeeded() }; }
  };
})();
