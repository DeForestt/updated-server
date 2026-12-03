const keys = (() => {
  const form = document.getElementById("keys-form");
  const labelInput = document.getElementById("keys-label");
  const generateButton = document.getElementById("keys-generate");
  const result = document.getElementById("keys-result");
  const keyText = document.getElementById("keys-key");
  const status = document.getElementById("keys-status");
  const copyButton = document.getElementById("keys-copy");
  const errorBox = document.getElementById("keys-error");
  const errorDetail = document.getElementById("keys-error-detail");

  const setStatus = (label, tone) => {
    if (!status) return;
    status.textContent = label;
    status.dataset.tone = tone;
  };

  const showError = (message) => {
    if (result) result.hidden = true;
    if (errorDetail) errorDetail.textContent = message;
    if (errorBox) errorBox.hidden = false;
  };

  const rememberKey = (key) => {
    // 7776000 seconds = 90 days, matching the key's own lifetime. The
    // cookie stays readable by the site's scripts on purpose: the
    // sandbox page reads it to attach the X-API-Key header for you.
    try {
      document.cookie = "aflat_api_key=" + encodeURIComponent(key) + "; path=/; max-age=7776000; SameSite=Lax";
    } catch (err) {
      console.warn("Failed to remember the api key in a cookie", err);
    }
  };

  const showKey = (key) => {
    if (errorBox) errorBox.hidden = true;
    if (keyText) keyText.textContent = key;
    if (result) result.hidden = false;
    setStatus("Save it now", "pending");
    if (copyButton) copyButton.textContent = "Copy";
    rememberKey(key);
  };

  const generate = async () => {
    if (!generateButton) return;
    const label = labelInput ? labelInput.value.trim() : "";
    if (!label) {
      showError("Give your key a label first — every key needs one so you can recognize it later.");
      return;
    }
    const payload = { label };

    try {
      generateButton.disabled = true;
      generateButton.textContent = "Generating...";

      const response = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (response.status !== 201) {
        let detail = `The server answered ${response.status}. Try again in a moment.`;
        try {
          const data = await response.json();
          if (data && typeof data.error === "string" && data.error) detail = data.error;
        } catch (err) {
          /* keep the status-based message */
        }
        showError(detail);
        return;
      }

      const data = await response.json();
      if (!data || typeof data.key !== "string" || !data.key) {
        showError("The server answered without a key. Try again in a moment.");
        return;
      }
      showKey(data.key);
    } catch (err) {
      console.error(err);
      showError("Unable to reach the key endpoint. Try again in a moment.");
    } finally {
      if (generateButton) {
        generateButton.disabled = false;
        generateButton.textContent = "Generate key";
      }
    }
  };

  const copyKey = async () => {
    if (!keyText || !copyButton) return;
    const key = keyText.textContent || "";
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      copyButton.textContent = "Copied";
      setStatus("Copied — save it somewhere safe", "success");
    } catch (err) {
      const range = document.createRange();
      range.selectNodeContents(keyText);
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      copyButton.textContent = "Select & copy";
      setStatus("Copy failed — the key is selected, copy it manually", "error");
    }
  };

  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      generate();
    });
  }

  if (copyButton) {
    copyButton.addEventListener("click", copyKey);
  }
})();

(() => {
  const toggle = document.getElementById("theme-toggle");
  if (!toggle) return;
  const sync = () => {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    toggle.textContent = dark ? "☀" : "☾";
    toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  };
  toggle.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("aflat-theme", next);
    } catch (e) {}
    sync();
  });
  sync();
})();
