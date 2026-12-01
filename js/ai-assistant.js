(function () {
  "use strict";

  var VOICEFLOW_URL = "https://cdn.voiceflow.com/widget-next/bundle.mjs";
  var ROOT_ATTRIBUTE = "data-parco-chiuso-ai-assistant";
  var STYLE_ID = "parco-chiuso-ai-assistant-style";
  var MODULE_FLAG = "__parcoChiusoAiAssistantModule";
  var CHAT_FLAG = "__parcoChiusoAiAssistantLoaded";
  var currentScript = document.currentScript;
  var stylesUrl = currentScript
    ? new URL("../css/ai-assistant.css", currentScript.src).href
    : new URL("css/ai-assistant.css", document.baseURI).href;

  if (window[MODULE_FLAG]) {
    return;
  }
  window[MODULE_FLAG] = true;

  function getShadowRoot() {
    return window.voiceflow &&
      window.voiceflow.chat &&
      window.voiceflow.chat._shadowRoot;
  }

  function installStyles(shadowRoot) {
    if (shadowRoot.querySelector("#" + STYLE_ID) || shadowRoot.__parcoChiusoAiStylesLoading) {
      return;
    }
    shadowRoot.__parcoChiusoAiStylesLoading = true;

    fetch(stylesUrl)
      .then(function (response) {
        if (!response.ok) {
          throw new Error("Unable to load the AI assistant stylesheet: " + response.status);
        }
        return response.text();
      })
      .then(function (cssText) {
        if (shadowRoot.querySelector("#" + STYLE_ID)) {
          return;
        }
        var style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = cssText;
        shadowRoot.appendChild(style);
      })
      .catch(function (error) {
        shadowRoot.__parcoChiusoAiStylesLoading = false;
        console.error("AI assistant styles could not be installed.", error);
      });
  }

  function brandLauncher() {
    var attempts = 0;
    var maxAttempts = 40;
    var observer;

    function applyBranding() {
      var shadowRoot = getShadowRoot();
      if (!shadowRoot) {
        return false;
      }

      var host = shadowRoot.host;
      if (host) {
        host.setAttribute(ROOT_ATTRIBUTE, "true");
        if (document.body.classList.contains("home-page")) {
          host.setAttribute("data-parco-homepage", "true");
        }
      }
      installStyles(shadowRoot);

      var launcher = shadowRoot.querySelector(".vfrc-launcher");
      if (!launcher) {
        return false;
      }

      var image = shadowRoot.querySelector(".vfrc-launcher--media img");
      if (image) {
        image.src = new URL("f1_logo.png", document.baseURI).href;
        image.alt = "Parco Chiuso";
      }
      launcher.setAttribute("aria-label", "Apri F1 Assistant - Parco Chiuso");
      launcher.setAttribute("aria-haspopup", "dialog");
      launcher.title = "F1 Assistant - Parco Chiuso";
      return true;
    }

    function tryBranding() {
      attempts += 1;
      if (applyBranding() || attempts >= maxAttempts) {
        if (observer) {
          observer.disconnect();
        }
        return;
      }
      window.setTimeout(tryBranding, 250);
    }

    observer = new MutationObserver(function () {
      if (applyBranding()) {
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    tryBranding();
  }

  function startVoiceflow() {
    if (window[CHAT_FLAG]) {
      brandLauncher();
      return;
    }
    if (!window.voiceflow || !window.voiceflow.chat) {
      console.error("Voiceflow chat failed to initialize.");
      return;
    }

    window[CHAT_FLAG] = true;
    window.voiceflow.chat.load({
      verify: { projectID: "6aecf3b261d33073a2b41079" },
      url: "https://general-runtime.voiceflow.com",
      voice: {
        url: "https://runtime-api.voiceflow.com"
      }
    });
    brandLauncher();
  }

  function onEscape(event) {
    if (event.key !== "Escape") {
      return;
    }

    var chat = window.voiceflow && window.voiceflow.chat;
    if (chat && typeof chat.close === "function") {
      chat.close();
      var shadowRoot = getShadowRoot();
      var launcher = shadowRoot && shadowRoot.querySelector(".vfrc-launcher");
      if (launcher) {
        launcher.focus();
      }
    }
  }

  function initializeAssistant() {
    document.addEventListener("keydown", onEscape);
    if (document.querySelector("[" + ROOT_ATTRIBUTE + '="true"]')) {
      return;
    }

    if (getShadowRoot()) {
      window[CHAT_FLAG] = true;
      brandLauncher();
      return;
    }

    var existingScript = document.querySelector('script[src="' + VOICEFLOW_URL + '"]');
    if (existingScript) {
      existingScript.addEventListener("load", startVoiceflow, { once: true });
      existingScript.addEventListener("error", function () {
        console.error("Voiceflow chat bundle failed to load.");
      }, { once: true });
      if (window.voiceflow && window.voiceflow.chat) {
        startVoiceflow();
      }
      return;
    }

    var script = document.createElement("script");
    script.src = VOICEFLOW_URL;
    script.type = "text/javascript";
    script.onload = startVoiceflow;
    script.onerror = function () {
      console.error("Voiceflow chat bundle failed to load.");
    };
    document.head.appendChild(script);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeAssistant, { once: true });
  } else {
    initializeAssistant();
  }
})();
