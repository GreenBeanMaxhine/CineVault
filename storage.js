
(() => {
  "use strict";

  const API = "https://cinevault-storage-api.theandrewellis12.workers.dev/api/storage";
  const SESSION_KEY = "cinevault_storage_session";

  const labels = {
    overview: ["Overview", "Monitor connected storage and manage your media uploads."],
    accounts: ["Accounts", "Authorize and monitor the Google accounts you control."],
    uploads: ["Upload center", "Send authorized media files to a connected Google Drive."],
    history: ["Upload history", "Review completed, pending, and failed transfers."],
    settings: ["Settings", "Configure upload behavior and storage preferences."]
  };

  let selectedFiles = [];
  let backendReady = false;
  let sessionToken = sessionStorage.getItem(SESSION_KEY) || "";

  const $ = id => document.getElementById(id);

  function showView(name, updateHash = true) {
    if (!labels[name]) name = "overview";

    document.querySelectorAll(".view").forEach(v =>
      v.classList.toggle("active", v.id === `view-${name}`)
    );

    document.querySelectorAll(".side-link").forEach(b =>
      b.classList.toggle("active", b.dataset.view === name)
    );

    $("page-title").textContent = labels[name][0];
    $("page-description").textContent = labels[name][1];

    if (updateHash) {
      history.replaceState(null, "", `#${name}`);
    }
  }

  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});

    if (sessionToken) {
      headers.set("Authorization", `Bearer ${sessionToken}`);
    }

    const response = await fetch(`${API}${path}`, {
      ...options,
      headers,
      credentials: "omit"
    });

    let data = null;

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      const error = new Error(
        data.error || `Storage service returned ${response.status}`
      );
      error.status = response.status;
      throw error;
    }

    return data;
  }

  function humanBytes(value) {
    const n = Number(value);

    if (!Number.isFinite(n) || n < 0) return "—";
    if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;

    return `${(n / 1024 ** 3).toFixed(2)} GB`;
  }

  function setBackendState(ready) {
    backendReady = ready;

    $("backend-notice").hidden = ready;

    [
      "connect-account-top",
      "connect-account",
      "connect-empty",
      "connect-empty-accounts"
    ].forEach(id => {
      const el = $(id);
      if (el) el.disabled = !ready;
    });

    $("start-upload").disabled = true;

    $("upload-status").textContent = ready
      ? "Storage service online. Connect your Google account to continue."
      : "Storage service is unavailable. Please try again later.";
  }

  function clearAccountDisplay() {
    $("overview-accounts").innerHTML = "";
    $("accounts-list").innerHTML = "";
    $("overview-activity").innerHTML = "";
    $("history-list").innerHTML = "";

    $("stat-accounts").textContent = "0";
    $("stat-used").textContent = "—";
    $("stat-free").textContent = "—";
    $("stat-uploads").textContent = "0";
  }

  function renderAccounts(accounts = []) {
    const targets = [
      $("overview-accounts"),
      $("accounts-list")
    ];

    if (!accounts.length) {
      targets.forEach(target => target.innerHTML = "");
      return;
    }

    targets.forEach((target, idx) => {
      target.className = idx === 0
        ? "account-list compact"
        : "account-list";

      target.innerHTML = accounts.map(a => {
        const used = Number(a.storageUsedBytes) || 0;
        const total = Number(a.storageQuotaBytes) || 0;
        const pct = total ? Math.min(100, used / total * 100) : 0;
        const email = escapeHtml(a.email || "Google account");

        return `
          <article class="account-row">
            <div class="account-top">
              <div>
                <strong>${email}</strong>
                <small>${escapeHtml(a.displayName || "Connected Google Drive")}</small>
              </div>
              <span class="account-state">Connected</span>
            </div>
            <div class="meter">
              <span style="width:${pct.toFixed(1)}%"></span>
            </div>
            <div class="account-meta">
              <span>${humanBytes(used)} used</span>
              <span>${total ? humanBytes(total) : "Quota unavailable"}</span>
            </div>
          </article>
        `;
      }).join("");
    });

    $("stat-accounts").textContent = accounts.length;

    $("stat-used").textContent = humanBytes(
      accounts.reduce(
        (sum, a) => sum + (Number(a.storageUsedBytes) || 0),
        0
      )
    );

    $("stat-free").textContent = humanBytes(
      accounts.reduce(
        (sum, a) => sum + Math.max(
          0,
          (Number(a.storageQuotaBytes) || 0) -
          (Number(a.storageUsedBytes) || 0)
        ),
        0
      )
    );
  }

  function renderHistory(items = []) {
    const html = items.slice(0, 8).map(item => `
      <div class="activity-row">
        <strong>${escapeHtml(item.fileName || "Media upload")}</strong>
        <span>${escapeHtml(item.status || "Unknown")}</span>
      </div>
    `).join("");

    $("overview-activity").innerHTML =
      html || "<span>No upload activity yet.</span>";

    $("history-list").innerHTML =
      html || "<span>No upload history yet.</span>";

    $("history-list").className = "activity-list";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);
  }

  async function checkHealth() {
    try {
      await api("/health");
      setBackendState(true);
      return true;
    } catch (error) {
      console.error("Storage health check failed:", error);
      setBackendState(false);
      return false;
    }
  }

  async function exchangeHandoff(code) {
    const result = await api("/session/exchange", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ code })
    });

    if (!result.token) {
      throw new Error("The server did not return a session token.");
    }

    sessionToken = result.token;
    sessionStorage.setItem(SESSION_KEY, sessionToken);
  }

  async function loadDashboard() {
    if (!backendReady) return;

    if (!sessionToken) {
      clearAccountDisplay();
      $("upload-status").textContent =
        "Connect your Google account to view storage information.";
      return;
    }

    try {
      const data = await api("/overview");

      renderAccounts(data.accounts || []);
      renderHistory(data.recentUploads || []);

      $("stat-uploads").textContent =
        Number(data.uploadsThisMonth) || 0;

      $("upload-status").textContent =
        "Google Drive connected. File uploads are not enabled yet.";

    } catch (error) {
      console.error("Dashboard loading failed:", error);

      if (error.status === 401) {
        sessionToken = "";
        sessionStorage.removeItem(SESSION_KEY);
        clearAccountDisplay();

        $("upload-status").textContent =
          "Your session expired. Please reconnect Google.";
      } else {
        $("upload-status").textContent =
          "Could not load Google Drive information.";
      }
    }
  }

  async function connectAccount() {
    if (!backendReady) return;

    try {
      const result = await api("/google/connect");

      if (!result.authorizationUrl) {
        throw new Error("Authorization URL missing.");
      }

      location.href = result.authorizationUrl;

    } catch (error) {
      console.error("Google connection failed:", error);
      alert(`Could not start Google authorization. ${error.message}`);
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
        </div>
      `).join("");
    }

    $("clear-files").disabled = !selectedFiles.length;

    // Uploads are intentionally disabled on the server for now.
    $("start-upload").disabled = true;
  }

  async function startUploads() {
    if (!backendReady || !sessionToken || !selectedFiles.length) return;

    const status = $("upload-status");
    status.textContent = "Uploads are not enabled yet.";

    try {
      await api("/uploads", { method: "POST" });
    } catch (error) {
      status.textContent = error.message;
    }
  }

  function handleOAuthHash() {
    const params = new URLSearchParams(location.hash.slice(1));

    const handoff = params.get("handoff");
    const oauthError = params.get("oauth_error");

    if (oauthError) {
      history.replaceState(null, "", "#overview");
      alert(`Google authorization failed: ${oauthError}`);
      return null;
    }

    if (handoff) {
      history.replaceState(null, "", "#overview");
      return handoff;
    }

    return null;
  }

  async function initialize() {
    const handoff = handleOAuthHash();
    const initialHash = location.hash.slice(1);

    showView(labels[initialHash] ? initialHash : "overview", false);

    const healthy = await checkHealth();

    if (!healthy) return;

    if (handoff) {
      try {
        await exchangeHandoff(handoff);
      } catch (error) {
        console.error("Session exchange failed:", error);
        sessionToken = "";
        sessionStorage.removeItem(SESSION_KEY);
        alert(`Google connected, but dashboard login failed: ${error.message}`);
      }
    }

    await loadDashboard();
  }

  document.querySelectorAll("[data-view]").forEach(btn => {
    btn.addEventListener("click", () => showView(btn.dataset.view));
  });

  document.querySelectorAll("[data-go]").forEach(btn => {
    btn.addEventListener("click", () => showView(btn.dataset.go));
  });

  [
    "connect-account-top",
    "connect-account",
    "connect-empty",
    "connect-empty-accounts"
  ].forEach(id => {
    const el = $(id);
    if (el) el.addEventListener("click", connectAccount);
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

  $("start-upload").addEventListener("click", startUploads);

  initialize();
})();
