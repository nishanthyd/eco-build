/**
 * Shared client utilities, formatting, API Keys Manager, and API calls for ECOBUILD AI.
 */

const EcoBuild = (() => {
  const API_BASE = "";
  const LS_GOOGLE_KEY = "ecobuild_google_api_key";
  const LS_GROQ_KEY = "ecobuild_groq_api_key";

  function getKeys() {
    return {
      googleKey: (localStorage.getItem(LS_GOOGLE_KEY) || "").trim(),
      groqKey: (localStorage.getItem(LS_GROQ_KEY) || "").trim(),
    };
  }

  function saveKeys(googleKey, groqKey) {
    const g = (googleKey || "").trim();
    const q = (groqKey || "").trim();
    if (g) localStorage.setItem(LS_GOOGLE_KEY, g);
    else localStorage.removeItem(LS_GOOGLE_KEY);
    if (q) localStorage.setItem(LS_GROQ_KEY, q);
    else localStorage.removeItem(LS_GROQ_KEY);
  }

  async function apiFetch(path, options = {}) {
    const { googleKey, groqKey } = getKeys();
    const customHeaders = {};
    if (googleKey) customHeaders["X-Google-Api-Key"] = googleKey;
    if (groqKey) customHeaders["X-Groq-Api-Key"] = groqKey;

    const config = {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...customHeaders,
        ...(options.headers || {}),
      },
    };
    const response = await fetch(`${API_BASE}${path}`, config);
    if (!response.ok) {
      let detail = `Request failed (${response.status})`;
      try {
        const body = await response.json();
        if (body && body.detail) {
          detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
        }
      } catch (_) {
        // Keep generic error
      }
      throw new Error(detail);
    }
    return response.json();
  }

  function formatINR(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return "—";
    }
    const num = Number(value);
    const abs = Math.abs(num);
    const formatted = abs.toLocaleString("en-IN", { maximumFractionDigits: 0 });
    return `${num < 0 ? "-" : ""}₹${formatted}`;
  }

  function formatNumber(value, digits = 0) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return "—";
    }
    return Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function formatDate(isoString) {
    if (!isoString) return "—";
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch (_) {
      return isoString;
    }
  }

  function showToast(message) {
    let el = document.getElementById("ecobuild-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "ecobuild-toast";
      el.className = "toast-message";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.classList.remove("is-visible");
    }, 2500);
  }

  async function refreshHealthBadges() {
    const pill = document.getElementById("ai-status-pill");
    const modalBadges = document.getElementById("api-key-status-badges");
    try {
      const data = await apiFetch("/api/health");
      const parts = [];
      if (data.gemini_connected) parts.push("Gemini");
      if (data.groq_connected) parts.push("Groq");

      if (pill) {
        const dot = pill.querySelector(".status-dot");
        const txt = pill.querySelector(".status-text");
        if (data.gemini_connected && data.groq_connected) {
          txt.textContent = "Live AI Mode: Groq + Gemini Active";
          if (dot) dot.style.background = "#2e5a36";
        } else if (parts.length > 0) {
          txt.textContent = `Live AI Mode: ${parts[0]} Active`;
          if (dot) dot.style.background = "#2e5a36";
        } else {
          txt.textContent = "Demo Fallback (Add Keys)";
          if (dot) dot.style.background = "#9a6521";
        }
      }

      if (modalBadges) {
        modalBadges.innerHTML = `
          <span class="badge ${data.gemini_connected ? "badge-ok" : "badge-warn"}">
            ${data.gemini_connected ? "Gemini Connected" : "Gemini Not Set"}
          </span>
          <span class="badge ${data.groq_connected ? "badge-ok" : "badge-warn"}">
            ${data.groq_connected ? "Groq Connected" : "Groq Not Set"}
          </span>
        `;
      }

      return data;
    } catch (_) {
      if (pill) {
        pill.querySelector(".status-text").textContent = "Backend offline";
      }
      return null;
    }
  }

  function ensureApiKeysModal() {
    const headerActions = document.querySelector(".header-actions");
    if (headerActions && !document.getElementById("btn-open-api-keys")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-open-api-keys";
      btn.className = "btn btn-dark-ghost btn-sm";
      btn.textContent = "API Keys";
      headerActions.prepend(btn);
    }

    let dialog = document.getElementById("api-keys-dialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "api-keys-dialog";
      dialog.className = "app-dialog";
      dialog.setAttribute("closedby", "any");
      dialog.innerHTML = `
        <form method="dialog">
          <div class="dialog-head">
            <h2>AI Provider API Keys</h2>
            <button type="submit" value="cancel" class="btn btn-secondary btn-sm">Close</button>
          </div>
          <div id="api-key-status-badges" style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-block-end:0.85rem;"></div>
          <p style="margin:0 0 0.9rem; font-size:0.82rem; color:var(--text-secondary);">
            Keys are stored locally in your browser (<code>localStorage</code>) and sent per request to orchestrate Gemini Vision floorplan extraction and Groq 3D synthesis.
          </p>
          <div style="display:grid; gap:0.75rem;">
            <div class="field">
              <label for="input-google-api-key">GOOGLE_API_KEY (Gemini Vision &amp; Multimodal)</label>
              <input type="password" id="input-google-api-key" placeholder="AIza..." autocomplete="off">
            </div>
            <div class="field">
              <label for="input-groq-api-key">GROQ_API_KEY (Groq Llama 3.3 Synthesis)</label>
              <input type="password" id="input-groq-api-key" placeholder="gsk_..." autocomplete="off">
            </div>
          </div>
          <div class="dialog-actions">
            <button type="button" id="btn-clear-api-keys" class="btn btn-danger btn-sm" style="margin-inline-end:auto;">Clear Keys</button>
            <button type="submit" value="cancel" class="btn btn-secondary">Cancel</button>
            <button type="button" id="btn-save-api-keys" class="btn btn-primary">Save &amp; Connect</button>
          </div>
        </form>
      `;
      document.body.appendChild(dialog);
    }

    const openBtns = [
      document.getElementById("btn-open-api-keys"),
      document.getElementById("sidebar-api-keys-btn"),
    ].filter(Boolean);

    openBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const { googleKey, groqKey } = getKeys();
        document.getElementById("input-google-api-key").value = googleKey;
        document.getElementById("input-groq-api-key").value = groqKey;
        refreshHealthBadges();
        dialog.showModal();
      });
    });

    document.getElementById("btn-save-api-keys")?.addEventListener("click", async () => {
      const g = document.getElementById("input-google-api-key").value;
      const q = document.getElementById("input-groq-api-key").value;
      saveKeys(g, q);
      await refreshHealthBadges();
      dialog.close();
      showToast("API keys saved locally");
    });

    document.getElementById("btn-clear-api-keys")?.addEventListener("click", async () => {
      saveKeys("", "");
      document.getElementById("input-google-api-key").value = "";
      document.getElementById("input-groq-api-key").value = "";
      await refreshHealthBadges();
      showToast("Browser API keys cleared");
    });
  }

  function bindSidebarToggle() {
    const toggleBtn = document.getElementById("btn-toggle-sidebar");
    const shell = document.querySelector(".app-shell");
    if (!toggleBtn || !shell) return;
    toggleBtn.addEventListener("click", () => {
      const collapsed = shell.classList.toggle("is-sidebar-collapsed");
      toggleBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      setTimeout(() => {
        if (typeof window.windowResized === "function") {
          window.windowResized();
        }
      }, 260);
    });
  }

  return {
    apiFetch,
    getKeys,
    saveKeys,
    formatINR,
    formatNumber,
    formatDate,
    showToast,
    refreshHealthBadges,
    ensureApiKeysModal,
    bindSidebarToggle,
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  EcoBuild.ensureApiKeysModal();
  EcoBuild.bindSidebarToggle();
  EcoBuild.refreshHealthBadges();
});
