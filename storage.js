
(() => {
  "use strict";

  const API =
    "https://cinevault-storage-api.theandrewellis12.workers.dev/api/storage";

  const TOKEN_KEY = "cinevault_storage_session";
  const EXPIRY_KEY = "cinevault_storage_expiry";

  const labels = {
    overview: ["Overview", "Monitor connected storage and manage your media uploads."],
    accounts: ["Accounts", "Authorize and monitor your Google accounts."],
    uploads: ["Upload center", "Prepare media uploads to authorized Google Drive accounts."],
    history: ["Upload history", "Review completed, pending, and failed transfers."],
    settings: ["Settings", "Configure upload behavior and storage preferences."]
  };

  let selectedFiles = [];
  let serviceAvailable = false;
  let authenticated = false;

  const $ = id => document.getElementById(id);

  function getToken() {
    const token = sessionStorage.getItem(TOKEN_KEY);
    const expiry = Number(sessionStorage.getItem(EXPIRY_KEY));

    if (!token || !expiry || Date.now() >= expiry * 1000) {
      clearSession();
      return null;
    }

    return token;
  }

  function saveSession(token, expiresAt) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(EXPIRY_KEY, String(expiresAt));
  }

  function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRY_KEY);
  }

  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const token = getToken();

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await fetch(`${API}${path}`, {
      ...options,
      headers,
      credentials: "omit"
    });

    const data = response.status === 204 ? null : await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        clearSession();
        authenticated = false;
      }

      throw new Error(data?.error || `Storage service returned ${response.status}`);
    }

    return data;
  }

  function showView(name) {
    if (!labels[name]) return;

    document.querySelectorAll(".view").forEach(view => {
      view.classList.toggle("active", view.id === `view-${name}`);
    });

    document.querySelectorAll(".side-link").forEach(button => {
      button.classList.toggle("active", button.dataset.view === name);
    });

    $("page-title").textContent = labels[name][0];
    $("page-description").textContent = labels[name][1];

    history.replaceState(null, "", `#${name}`);
  }

  function humanBytes(value) {
    const n = Number(value);

    if (!Number.isFinite(n) || n < 0) return "—";
    if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;

    return `${(n / 1024 ** 3).toFixed(2)} GB`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function setServiceState(available) {
    serviceAvailable = available;

    [
      "connect-account-top",
      "connect-account",
      "connect-empty",
      "connect-empty-accounts"
    ].forEach(id => {
      const element = $(id);
      if (element) element.disabled = !available;
    });

    $("start-upload").disabled = true;
    $("upload-status").textContent =
      "Uploads will be enabled after the secure Drive upload system is implemented.";
  }

  function setAuthState(ready, message = "") {
    authenticated = ready;

    const notice = $("backend-notice");
    notice.hidden = ready;

    if (!ready) {
      notice.querySelector("strong").textContent = "Google account connection required";
      notice.querySelector("p").textContent =
        message || "Connect your authorized Google account to load live storage information.";
    }
  }

  function renderAccounts(accounts = []) {
    const targets = [
      $("overview-accounts"),
      $("accounts-list")
    ];

    if (!accounts.length) {
      $("stat-accounts").textContent = "0";
      $("stat-used").textContent = "0 MB";
      $("stat-free").textContent = "0 MB";

      targets.forEach((target, index) => {
        target.className = "empty-state" + (index === 0 ? " compact" : "");
        target.innerHTML = index === 0
          ? `<div class="empty-icon">▤</div>
             <strong>No accounts connected</strong>
             <p>Connect a Google account to display its Drive storage.</p>
             <button class="secondary-button" id="connect-empty">Connect Google account</button>`
          : `<div class="empty-icon large">▤</div>
             <strong>No Google accounts connected</strong>
             <p>Connect your authorized Google account to get started.</p>
             <button class="secondary-button" id="connect-empty-accounts">Connect account</button>`;

        const button = target.querySelector("button");
        if (button) {
          button.disabled = !serviceAvailable;
          button.addEventListener("click", connectAccount);
        }
      });

      return;
    }

    targets.forEach((target, index) => {
      target.className = index === 0
        ? "account-list compact"
        : "account-list";

      target.innerHTML = accounts.map(account => {
        const used = Number(account.storageUsedBytes) || 0;
        const total = Number(account.storageQuotaBytes) || 0;
        const percent = total ? Math.min(100, used / total * 100) : 0;

        return `
          <article class="account-row">
            <div class="account-top">
              <div>
                <strong>${escapeHtml(account.email || "Google account")}</strong>
                <small>${escapeHtml(account.displayName || "Connected Google Drive")}</small>
              </div>
              <span class="account-state">Connected</span>
            </div>
            <div class="meter">
              <span style="width:${percent.toFixed(1)}%"></span>
            </div>
            <div class="account-meta">
              <span>${humanBytes(used)} used</span>
              <span>${total ? humanBytes(total) : "Quota unavailable"}</span>
            </div>
          </article>`;
      }).join("");
    });

    $("stat-accounts").textContent = accounts.length;

    $("stat-used").textContent = humanBytes(
      accounts.reduce((sum, account) =>
        sum + (Number(account.storageUsedBytes) || 0), 0)
    );

    $("stat-free").textContent = humanBytes(
      accounts.reduce((sum, account) => {
        const total = Number(account.storageQuotaBytes) || 0;
        const used = Number(account.storageUsedBytes) || 0;
        return sum + Math.max(0, total - used);
      }, 0)
    );
  }

  function renderHistory(items = []) {
    const overview = $("overview-activity");
    const historyList = $("history-list");

    if (!items.length) {
      overview.className = "empty-state compact";
      overview.innerHTML = `
        <div class="empty-icon">◷</div>
        <strong>No activity yet</strong>
        <p>Upload events will appear here when uploads are enabled.</p>`;

      historyList.className = "empty-state";
      historyList.innerHTML = `
        <div class="empty-icon large">◷</div>
        <strong>No upload history</strong>
        <p>Completed transfers will appear here.</p>`;

      return;
    }

    const html = items.slice(0, 8).map(item => `
      <div class="activity-row">
        <strong>${escapeHtml(item.fileName || "Media upload")}</strong>
        <span>${escapeHtml(item.status || "Unknown")}</span>
      </div>`).join("");

    overview.className = "activity-list";
    overview.innerHTML = html;

    historyList.className = "activity-list";
    historyList.innerHTML = html;
  }

  async function exchangeHandoff() {
    const hash = location.hash.slice(1);
    const params = new URLSearchParams(hash);
    const handoff = params.get("handoff");

    if (params.has("oauth_error")) {
      history.replaceState(null, "", "#overview");
      throw new Error("Google authorization failed. Please try connecting again.");
    }

    if (!handoff) return;

    // Remove the one-time code from the visible URL immediately.
    history.replaceState(null, "", "#overview");

    const result = await api("/session/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: handoff })
    });

    saveSession(result.token, result.expiresAt);
  }

  async function connectAccount() {
    if (!serviceAvailable) return;

    try {
      const result = await api("/google/connect");

      if (!result?.authorizationUrl) {
        throw new Error("Google authorization URL missing.");
      }

      location.assign(result.authorizationUrl);
    } catch (error) {
      alert(`Could not start Google authorization. ${error.message}`);
    }
  }

  async function loadDashboard() {
    try {
      const healthResponse = await fetch(`${API}/health`, {
        credentials: "omit"
      });

      if (!healthResponse.ok) {
        throw new Error("Storage service unavailable.");
      }

      setServiceState(true);

      const data = await api("/overview");

      setAuthState(true);
      renderAccounts(data.accounts || []);
      renderHistory(data.recentUploads || []);

      $("stat-uploads").textContent =
        Number(data.uploadsThisMonth) || 0;

    } catch (error) {
      if (!serviceAvailable) {
        setAuthState(false, "The storage service could not be reached. Please try again later.");
        return;
      }

      setAuthState(false,
        error.message.includes("Authentication")
          ? "Connect your authorized Google account to view your storage."
          : error.message
      );
    }
  }

  function renderFileSelection() {
    const list = $("selected-files");

    if (!selectedFiles.length) {
      list.innerHTML = "<span>No files selected</span>";
    } else {
      list.innerHTML = selectedFiles.map(file => `
        <div class="file-row">
          <strong>${escapeHtml(file.name)}</strong>
          <span>${humanBytes(file.size)}</span>
        </div>`).join("");
    }

    $("clear-files").disabled = !selectedFiles.length;

    // Uploads intentionally remain disabled until implemented.
    $("start-upload").disabled = true;
  }

  function initializeEvents() {
    document.querySelectorAll("[data-view]").forEach(button => {
      button.addEventListener("click", () => showView(button.dataset.view));
    });

    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => showView(button.dataset.go));
    });

    [
      "connect-account-top",
      "connect-account",
      "connect-empty",
      "connect-empty-accounts"
    ].forEach(id => {
      const element = $(id);
      if (element) element.addEventListener("click", connectAccount);
    });

    const dropZone = document.querySelector(".drop-zone");

    $("media-files").addEventListener("change", event => {
      selectedFiles = Array.from(event.target.files || []);
      renderFileSelection();
    });

    ["dragenter", "dragover"].forEach(type => {
      dropZone.addEventListener(type, event => {
        event.preventDefault();
        dropZone.classList.add("drag-over");
      });
    });

    ["dragleave", "drop"].forEach(type => {
      dropZone.addEventListener(type, event => {
        event.preventDefault();
        dropZone.classList.remove("drag-over");
      });
    });

    dropZone.addEventListener("drop", event => {
      selectedFiles = Array.from(event.dataTransfer?.files || [])
        .filter(file =>
          file.type.startsWith("video/") ||
          /\.(mkv|mp4|mov|avi|m4v|webm)$/i.test(file.name)
        );

      renderFileSelection();
    });

    $("clear-files").addEventListener("click", () => {
      selectedFiles = [];
      $("media-files").value = "";
      renderFileSelection();
    });
  }

  async function initialize() {
    initializeEvents();

    const initial = location.hash.slice(1);
    showView(labels[initial] ? initial : "overview");

    try {
      await exchangeHandoff();
    } catch (error) {
      setAuthState(false, error.message);
    }

    await loadDashboard();
  }

  initialize();
})();
