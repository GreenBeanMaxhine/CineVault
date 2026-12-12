

function dehydrateMovie(m){
  var x = {};
  if(m.status && m.status !== 'unwatched') x.status = m.status;
  if(m.poster) x.poster = m.poster;
  if(m.notes) x.notes = m.notes;
  if(m.description) x.description = m.description;
  var t = [m.id, m.title, m.year ?? null, m.type || 'movie', m.genre || 'Uncategorized', m.driveUrl || ''];
  if(Object.keys(x).length) t.push(x);
  return t;
}

    const POSTER_CACHE_KEY = "cinevault_posters_v3";
    const LEGACY_POSTER_CACHE_KEY = "cinevault_wiki_posters_v2";
    const STATE_CACHE_KEY = "cinevault_user_state_v1";
    const CUSTOM_ITEMS_KEY = "cinevault_custom_items_v1";
    const DELETED_IDS_KEY = "cinevault_deleted_ids_v1";
    const LINK_HEALTH_KEY = "cinevault_link_health_v1";
    const REMOVED_EPISODES_KEY = "cinevault_removed_episodes_v1";
    const TMDB_API_KEY_STORAGE = "cinevault_tmdb_api_key_v1";
    // Preconfigured by the owner. This browser-side key is visible in the HTML source.
    const TMDB_API_KEY_DEFAULT = "67232d7d06412062c7f4c2c051dab43d";
    const APP_BUILD_VERSION = "2026.12.11.10";
    const APP_VERSION_KEY = "cinevault_app_version";

    // --- Admin gate (client-side; change this password) ---
    // Anyone who can view page source can find this. Fine for a private household vault.
    const ADMIN_PASSWORD = "cinevault";
    const ADMIN_SESSION_KEY = "cinevault_admin_session_v1";
    let isAdmin = false;

    function readAdminSession() {
      try {
        return sessionStorage.getItem(ADMIN_SESSION_KEY) === "1";
      } catch (e) {
        return false;
      }
    }

    function writeAdminSession(on) {
      try {
        if (on) sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
        else sessionStorage.removeItem(ADMIN_SESSION_KEY);
      } catch (e) {}
    }

    function requireAdmin(actionLabel) {
      if (isAdmin) return true;
      showToast(actionLabel ? `Admin only: ${actionLabel}` : "Admin login required");
      openAdminLogin();
      return false;
    }

    function applyAdminUI() {
      document.body.classList.toggle("is-admin", isAdmin);
      document.querySelectorAll(".admin-only").forEach((el) => {
        el.hidden = !isAdmin;
      });
      const lockBtn = document.getElementById("adminLoginBtn");
      if (lockBtn) {
        lockBtn.textContent = isAdmin ? "🔓" : "🔒";
        lockBtn.title = isAdmin ? "Admin active — click to log out" : "Admin login";
      }
      // Re-filter catalog so incomplete titles only show for admin
      try {
        if (typeof library !== "undefined" && Array.isArray(library) && library.length) {
          if (typeof renderCatalog === "function") renderCatalog();
          if (typeof renderSpotlight === "function") renderSpotlight();
          if (typeof updateLibraryStatusCapsule === "function") updateLibraryStatusCapsule();
        }
      } catch (e) {}
    }

    function openAdminLogin() {
      if (isAdmin) {
        adminLogout();
        return;
      }
      const backdrop = document.getElementById("adminLoginBackdrop");
      if (!backdrop) return;
      backdrop.classList.add("open");
      setTimeout(() => document.getElementById("adminPasswordInput")?.focus(), 40);
    }

    function closeAdminLogin() {
      document.getElementById("adminLoginBackdrop")?.classList.remove("open");
      const input = document.getElementById("adminPasswordInput");
      if (input) input.value = "";
    }

    function closeAdminLoginOnBackdrop(e) {
      if (e.target.id === "adminLoginBackdrop") closeAdminLogin();
    }

    function toggleAdminLogin() {
      if (isAdmin) adminLogout();
      else openAdminLogin();
    }

    function submitAdminLogin(e) {
      e.preventDefault();
      const input = document.getElementById("adminPasswordInput");
      const pwd = (input && input.value) || "";
      if (pwd === ADMIN_PASSWORD) {
        isAdmin = true;
        writeAdminSession(true);
        applyAdminUI();
        closeAdminLogin();
        showToast("Admin unlocked");
      } else {
        showToast("Wrong password");
        if (input) {
          input.value = "";
          input.focus();
        }
      }
    }

    function adminLogout() {
      isAdmin = false;
      writeAdminSession(false);
      applyAdminUI();
      closeToolsMenu();
      showToast("Admin locked");
    }

    // Restore admin session for this browser tab
    isAdmin = readAdminSession();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", applyAdminUI);
    } else {
      applyAdminUI();
    }

    function isCompleteTitle(m) {
      if (!m) return false;
      const has = (v) => v !== undefined && v !== null && String(v).trim() !== "";
      // Shows only need a title + playable Drive link to be visible.
      // Posters/descriptions are filled in asynchronously by the existing hydrators.
      if (m.type === "show") {
        return has(m.title) && has(m.driveUrl);
      }
      return (
        has(m.title) &&
        has(m.year) &&
        has(m.genre) &&
        has(m.rating) &&
        has(m.driveUrl) &&
        has(m.poster) &&
        has(m.description)
      );
    }

    function getVisibleLibrary() {
      if (isAdmin) return library;
      return library.filter(isCompleteTitle);
    }

    function countCompleteTitles() {
      return library.filter(isCompleteTitle).length;
    }

    function updateLibraryStatusCapsule(extra) {
      const statusDot = document.getElementById("statusDot");
      const statusText = document.getElementById("statusText");
      if (!statusText) return;
      const complete = countCompleteTitles();
      const total = library.length;
      const incomplete = total - complete;
      if (extra) {
        statusText.textContent = extra;
        return;
      }
      if (isAdmin && incomplete > 0) {
        statusText.textContent = `${complete} titles ready · ${incomplete} incomplete`;
        statusDot?.classList.add("error");
        statusDot?.classList.remove("done");
      } else {
        statusText.textContent = `${complete} title${complete === 1 ? "" : "s"} ready`;
        statusDot?.classList.remove("error");
        statusDot?.classList.add("done");
      }
    }


    try {
      if (localStorage.getItem(APP_VERSION_KEY) !== APP_BUILD_VERSION) {
        localStorage.removeItem("cinevault_descriptions_v1");
        localStorage.removeItem("cinevault_tmdb_top10_ratings_v1");
        localStorage.setItem(APP_VERSION_KEY, APP_BUILD_VERSION);
      }
    } catch (e) {}

    let tmdbApiKey = "";
    let posterCache = {};
    let userState = {};
    let customItems = [];
    let deletedIds = [];
    let linkHealth = {};
    let removedEpisodes = {};

    try {
      const legacyPosters = JSON.parse(localStorage.getItem(LEGACY_POSTER_CACHE_KEY) || "{}");
      const currentPosters = JSON.parse(localStorage.getItem(POSTER_CACHE_KEY) || "{}");
      posterCache = { ...legacyPosters, ...currentPosters };
      userState = JSON.parse(localStorage.getItem(STATE_CACHE_KEY) || "{}");
      customItems = JSON.parse(localStorage.getItem(CUSTOM_ITEMS_KEY) || "[]");
      deletedIds = JSON.parse(localStorage.getItem(DELETED_IDS_KEY) || "[]");
      linkHealth = JSON.parse(localStorage.getItem(LINK_HEALTH_KEY) || "{}");
      removedEpisodes = JSON.parse(localStorage.getItem(REMOVED_EPISODES_KEY) || "{}");
      tmdbApiKey = localStorage.getItem(TMDB_API_KEY_STORAGE) || TMDB_API_KEY_DEFAULT;
      if (tmdbApiKey && !localStorage.getItem(TMDB_API_KEY_STORAGE)) {
        localStorage.setItem(TMDB_API_KEY_STORAGE, tmdbApiKey);
      }
    } catch (e) {}


    const deletedSet = new Set(deletedIds);

    function isTmdbPosterUrl(url) {
      return /(?:^|\/\/)(?:image\.tmdb\.org|www\.themoviedb\.org)/i.test(String(url || ""));
    }

    function extractDriveFileIdFromUrl(url) {
      const m = String(url || "").match(/[?&]id=([^&]+)/) || String(url || "").match(/\/d\/([^/?#]+)/);
      return m ? decodeURIComponent(m[1]) : "";
    }

    function collectShowEpisodeFileIds(item) {
      const ids = new Set();
      const seasons = (item && item.seasons) || {};
      Object.keys(seasons).forEach((sk) => {
        (seasons[sk] || []).forEach((ep) => {
          let fid = ep.fileId || "";
          if (!fid && ep.driveLink) {
            const m = String(ep.driveLink).match(/\/d\/([^/?#]+)/);
            if (m) fid = m[1];
          }
          if (fid) ids.add(fid);
        });
      });
      return ids;
    }

    function drivePosterFromShow(item) {
      if (!item) return "";
      // 1) Dedicated poster image uploaded to Drive (best quality, survives episode cleanup)
      if (item.posterFileId) {
        return `https://drive.google.com/thumbnail?id=${item.posterFileId}&sz=w500`;
      }
      // 2) Existing poster URL if it still points at a living episode file or a stable poster id
      const existingId = extractDriveFileIdFromUrl(item.poster);
      const liveIds = collectShowEpisodeFileIds(item);
      if (existingId && (liveIds.has(existingId) || existingId === item.posterFileId)) {
        return `https://drive.google.com/thumbnail?id=${existingId}&sz=w500`;
      }
      // 3) Fall back to the first remaining episode thumbnail
      const seasons = item.seasons || {};
      const keys = Object.keys(seasons).sort((a, b) => {
        const na = /^\d+$/.test(a) ? parseInt(a, 10) : 9999;
        const nb = /^\d+$/.test(b) ? parseInt(b, 10) : 9999;
        return na - nb || String(a).localeCompare(String(b));
      });
      for (const key of keys) {
        for (const ep of seasons[key] || []) {
          let fid = ep.fileId || "";
          if (!fid && ep.driveLink) {
            const m = String(ep.driveLink).match(/\/d\/([^/?#]+)/);
            if (m) fid = m[1];
          }
          if (fid) return `https://drive.google.com/thumbnail?id=${fid}&sz=w500`;
        }
      }
      try {
        const info = extractDriveInfo(item.driveUrl || "");
        if (info.kind === "file" && info.id) {
          return `https://drive.google.com/thumbnail?id=${info.id}&sz=w500`;
        }
      } catch (e) {}
      return "";
    }

    function applyUserOverlays(item) {
      const saved = userState[item.id] || {};
      let poster = saved.customPoster || posterCache[item.id] || item.poster || "";
      // School networks often block TMDB — shows use Google Drive images only.
      if (item.type === "show") {
        const resolved = drivePosterFromShow({ ...item, poster });
        // Prefer dedicated posterFileId or a poster that still matches a live episode.
        if (item.posterFileId) {
          poster = `https://drive.google.com/thumbnail?id=${item.posterFileId}&sz=w500`;
        } else if (resolved) {
          poster = resolved;
        } else if (isTmdbPosterUrl(poster)) {
          poster = "";
        }
        // Drop cached posters that pointed at deleted episode files
        const posterId = extractDriveFileIdFromUrl(poster);
        const liveIds = collectShowEpisodeFileIds(item);
        if (posterId && liveIds.size && !liveIds.has(posterId) && posterId !== item.posterFileId) {
          poster = drivePosterFromShow({ ...item, poster: "" }) || "";
        }
      }
      return {
        ...item,
        driveUrl: saved.customDriveUrl || item.driveUrl,
        status: saved.status || item.status || "unwatched",
        poster,
        description: saved.customDescription !== undefined ? saved.customDescription : (item.description || "")
      };
    }

    // Movies from data.js + any admin-added custom items.
    // TV series from tv-shows-data.js (RAW_TV_SHOWS) are merged below before first render.
    let library = [...RAW_MOVIES, ...customItems]
      .filter((item) => !deletedSet.has(item.id))
      .map(applyUserOverlays);

    let selectedGenre = "All";
    let viewMode = "rows"; // "rows" | "grid" | "list"
    let activeNavTab = "home";
    let heroLocked = false; // becomes true once the user picks a featured title themselves
    let featuredSeenIds = new Set(); // prevents repeats until the current library cycle is exhausted
    let spotlightItem = pickFeatured();
    let activePlayerItemId = null;
    let pendingDeleteMode = null;
    let pendingDeleteId = null;
    let lastDeletedBatch = null;
    let toastTimer = null;
    let isScanningLinks = false;

    // Scroll Listener for iOS Translucent Sticky Navigation Bar
    window.addEventListener("scroll", () => {
      const header = document.getElementById("mainHeader");
      if (window.scrollY > 24) {
        header.classList.add("scrolled");
      } else {
        header.classList.remove("scrolled");
      }
    }, { passive: true });

    // Close Tools Menu when clicking outside
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".dropdown-wrap")) {
        closeToolsMenu();
      }
    });

    function toggleToolsMenu(e) {
      e.stopPropagation();
      document.getElementById("toolsDropdown").classList.toggle("open");
    }

    function closeToolsMenu() {
      document.getElementById("toolsDropdown").classList.remove("open");
    }

    function savePosterCache() {
      try { localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache)); } catch (e) {}
    }

    function configureTmdbApiKey() {
      const current = tmdbApiKey ? "A TMDB API key is currently saved in this browser.\n\n" : "";
      const entered = window.prompt(
        current + "Enter your TMDB API Key (v3). Leave blank to remove it.\n\nYou can request a developer API key from your TMDB account settings.",
        ""
      );
      if (entered === null) return;
      tmdbApiKey = entered.trim();
      try {
        if (tmdbApiKey) localStorage.setItem(TMDB_API_KEY_STORAGE, tmdbApiKey);
        else localStorage.removeItem(TMDB_API_KEY_STORAGE);
      } catch (e) {
        showToast("Could not save the TMDB key in this browser.");
        return;
      }
      showToast(tmdbApiKey ? "TMDB API key saved. Fetch Missing Posters to begin." : "TMDB API key removed.");
    }

    function posterIdentity(url) {
      if (!url) return "";
      try {
        const parsed = new URL(url, window.location.href);
        const host = parsed.hostname.toLowerCase();
        const path = parsed.pathname.replace(/\/t\/p\/(?:w\d+|original)\//i, "/t/p/*/");
        // Google encrypted thumbnails and Google Drive thumbnails share a single
        // pathname (/images or /thumbnail) and identify the image via query params.
        if (
          host === "encrypted-tbn0.gstatic.com" ||
          host.endsWith(".gstatic.com") ||
          (host === "drive.google.com" && parsed.searchParams.has("id"))
        ) {
          return host + path.toLowerCase() + "?" + parsed.searchParams.toString();
        }
        return host + path.toLowerCase();
      } catch (e) {
        return String(url).toLowerCase();
      }
    }

    function isPosterAlreadyUsed(url, excludeId) {
      const identity = posterIdentity(url);
      if (!identity) return false;
      return library.some((entry) => entry.id !== excludeId && entry.poster && posterIdentity(entry.poster) === identity);
    }

    function saveUserState() {
      try { localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(userState)); } catch (e) {}
    }

    function saveCustomItems() {
      try { localStorage.setItem(CUSTOM_ITEMS_KEY, JSON.stringify(customItems)); } catch (e) {}
    }

    function saveDeletedIds() {
      try { localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(Array.from(deletedSet))); } catch (e) {}
    }

    function saveLinkHealth() {
      try { localStorage.setItem(LINK_HEALTH_KEY, JSON.stringify(linkHealth)); } catch (e) {}
    }

    function saveRemovedEpisodes() {
      try { localStorage.setItem(REMOVED_EPISODES_KEY, JSON.stringify(removedEpisodes)); } catch (e) {}
    }

    function episodeHealthKey(showId, seasonKey, epIndex) {
      return `${showId}::ep::${seasonKey}::${epIndex}`;
    }

    function episodeIdentity(ep) {
      if (!ep) return "";
      if (ep.fileId) return String(ep.fileId);
      const m = String(ep.driveLink || "").match(/\/d\/([^/?#]+)/);
      return m ? m[1] : String(ep.driveLink || "");
    }

    function isEpisodeRemoved(showId, ep) {
      const list = removedEpisodes[showId];
      if (!list || !list.length) return false;
      const id = episodeIdentity(ep);
      return id ? list.includes(id) : false;
    }

    function markEpisodeRemoved(showId, ep) {
      const id = episodeIdentity(ep);
      if (!id) return;
      const list = removedEpisodes[showId] ? removedEpisodes[showId].slice() : [];
      if (!list.includes(id)) list.push(id);
      removedEpisodes[showId] = list;
    }

    function applyRemovedEpisodesToShow(item) {
      if (!item || item.type !== "show" || !item.seasons) return item;
      const next = {};
      let total = 0;
      Object.keys(item.seasons).forEach((sk) => {
        const kept = (item.seasons[sk] || []).filter((ep) => !isEpisodeRemoved(item.id, ep));
        if (kept.length) {
          next[sk] = kept;
          total += kept.length;
        }
      });
      item.seasons = next;
      item.totalEpisodes = total;
      const keys = Object.keys(next).sort((a, b) => {
        const na = /^\d+$/.test(a) ? parseInt(a, 10) : 9999;
        const nb = /^\d+$/.test(b) ? parseInt(b, 10) : 9999;
        return na - nb || String(a).localeCompare(String(b));
      });
      let firstLink = "";
      for (const k of keys) {
        for (const ep of next[k]) {
          if (ep.driveLink) { firstLink = ep.driveLink; break; }
        }
        if (firstLink) break;
      }
      if (firstLink) item.driveUrl = firstLink;
      // Poster may still point at a deleted episode file — rebind it.
      if (item.posterFileId) {
        item.poster = `https://drive.google.com/thumbnail?id=${item.posterFileId}&sz=w500`;
      } else {
        const posterId = extractDriveFileIdFromUrl(item.poster);
        const liveIds = collectShowEpisodeFileIds(item);
        if (!posterId || !liveIds.has(posterId)) {
          item.poster = drivePosterFromShow({ ...item, poster: "" }) || "";
        }
      }
      if (item.poster && posterCache) {
        posterCache[item.id] = item.poster;
      }
      return item;
    }

    function getShowEpisodeScanTargets(item) {
      const targets = [];
      if (!item || item.type !== "show" || !item.seasons) return targets;
      Object.keys(item.seasons).forEach((sk) => {
        (item.seasons[sk] || []).forEach((ep, idx) => {
          if (!ep || !ep.driveLink) return;
          targets.push({ seasonKey: sk, epIndex: idx, ep, url: ep.driveLink });
        });
      });
      return targets;
    }

    function countFlaggedEpisodesForShow(showId) {
      let n = 0;
      const prefix = showId + "::ep::";
      Object.keys(linkHealth).forEach((k) => {
        if (k.startsWith(prefix) && linkHealth[k] === "flagged") n++;
      });
      return n;
    }

    function getTotalFlaggedEpisodeCount() {
      let n = 0;
      Object.keys(linkHealth).forEach((k) => {
        if (k.includes("::ep::") && linkHealth[k] === "flagged") n++;
      });
      return n;
    }

    function refreshShowLinkHealthAggregate(item) {
      if (!item || item.type !== "show") return;
      const targets = getShowEpisodeScanTargets(item);
      if (!targets.length) {
        if (!item.driveUrl) linkHealth[item.id] = "flagged";
        return;
      }
      let flagged = 0;
      let known = 0;
      targets.forEach((t) => {
        const key = episodeHealthKey(item.id, t.seasonKey, t.epIndex);
        const st = linkHealth[key];
        if (st === "flagged") { flagged++; known++; }
        else if (st === "ok" || st === "folder") known++;
      });
      if (known === 0) return;
      if (flagged === 0) linkHealth[item.id] = "ok";
      else if (flagged >= targets.length) linkHealth[item.id] = "flagged";
      else linkHealth[item.id] = "partial";
    }

    function removeFlaggedEpisodesFromLibrary() {
      let removedEps = 0;
      const emptyShowIds = [];
      for (const item of library) {
        if (item.type !== "show" || !item.seasons) continue;
        const targets = getShowEpisodeScanTargets(item);
        let changed = false;
        targets.forEach((t) => {
          const key = episodeHealthKey(item.id, t.seasonKey, t.epIndex);
          if (linkHealth[key] === "flagged") {
            markEpisodeRemoved(item.id, t.ep);
            delete linkHealth[key];
            removedEps++;
            changed = true;
          }
        });
        if (changed) {
          applyRemovedEpisodesToShow(item);
          // Clear stale episode health keys for this show (indexes shifted)
          Object.keys(linkHealth).forEach((k) => {
            if (k.startsWith(item.id + "::ep::")) delete linkHealth[k];
          });
          if (!item.totalEpisodes) emptyShowIds.push(item.id);
          else {
            linkHealth[item.id] = "ok";
          }
        }
      }
      saveRemovedEpisodes();
      saveLinkHealth();
      return { removedEps, emptyShowIds };
    }


    function showToast(message, allowUndo = false) {
      const toast = document.getElementById("toast");
      document.getElementById("toastText").textContent = message;
      document.getElementById("toastUndoBtn").style.display = allowUndo ? "inline-flex" : "none";
      toast.classList.add("show");
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.classList.remove("show");
      }, 6500);
    }

    function normalizeDriveUrl(input) {
      const val = input.trim();
      if (!val.startsWith("http://") && !val.startsWith("https://")) {
        return `https://drive.google.com/file/d/${val}/view`;
      }
      return val;
    }

    function extractDriveInfo(driveUrl) {
      let resourceKey = "";
      try {
        const urlObj = new URL(driveUrl);
        resourceKey = urlObj.searchParams.get("resourcekey") || "";
      } catch (e) {}

      const fileMatch = driveUrl.match(/\/file\/(?:u\/\d+\/)?d\/([^/?#]+)/);
      if (fileMatch) {
        return { kind: "file", id: fileMatch[1], resourceKey };
      }

      const folderMatch = driveUrl.match(/\/folders\/([^/?#]+)/);
      if (folderMatch) {
        return { kind: "folder", id: folderMatch[1], resourceKey };
      }

      return { kind: "unknown", id: "", resourceKey };
    }

    function getEmbedPlayerUrl(driveUrl, variant) {
      const info = extractDriveInfo(driveUrl);
      if (info.kind === "file") {
        const rk = info.resourceKey ? `resourcekey=${encodeURIComponent(info.resourceKey)}` : "";
        // variant: "preview" (default) | "docs" — alternate hosts sometimes avoid a temporary quota hit
        if (variant === "docs") {
          const q = rk ? `?${rk}` : "";
          return `https://docs.google.com/file/d/${info.id}/preview${q}`;
        }
        const q = rk ? `?${rk}` : "";
        return `https://drive.google.com/file/d/${info.id}/preview${q}`;
      }
      if (info.kind === "folder") {
        return `https://drive.google.com/embeddedfolderview?id=${info.id}${info.resourceKey ? `&resourcekey=${encodeURIComponent(info.resourceKey)}` : ""}#list`;
      }
      return driveUrl;
    }

    function getDriveOpenUrl(driveUrl) {
      const info = extractDriveInfo(driveUrl);
      if (info.kind === "file") {
        const rk = info.resourceKey ? `?resourcekey=${encodeURIComponent(info.resourceKey)}` : "";
        return `https://drive.google.com/file/d/${info.id}/view${rk}`;
      }
      return driveUrl;
    }

    let playerEmbedVariant = "preview";

    function retryPlayerWithAlternateEmbed() {
      if (!activePlayerItemId) return;
      const m = library.find((x) => x.id === activePlayerItemId);
      if (!m || !m.driveUrl) return;
      playerEmbedVariant = playerEmbedVariant === "preview" ? "docs" : "preview";
      document.getElementById("playerIframe").src = getEmbedPlayerUrl(m.driveUrl, playerEmbedVariant);
      showToast(playerEmbedVariant === "docs" ? "Trying alternate Drive player…" : "Trying standard Drive player…");
    }

    function openActiveInDrive() {
      if (!activePlayerItemId) return;
      const m = library.find((x) => x.id === activePlayerItemId);
      if (!m || !m.driveUrl) return;
      window.open(getDriveOpenUrl(m.driveUrl), "_blank", "noopener,noreferrer");
    }

    // --- Navigation Tabs & View Mode Switcher ---
    function setActiveTabUI(tabName) {
      activeNavTab = tabName;
      document.body.classList.toggle("search-mode", tabName === "search");
      document.querySelectorAll(".nav-tab").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.tab === tabName);
      });

      const headingEl = document.getElementById("iosPageHeading");
      const subEl = document.getElementById("iosPageSubheading");
      const map = {
        home: ["CineVault", "Personal Cloud Cinema & Series Vault"],
        movies: ["Movies", "Feature Films in Your Vault"],
        shows: ["Shows & Specials", "TV Series, Miniseries & Complete Folders"],
        watchlist: ["Watchlist", "Currently Watching & Queued Titles"],
        all: ["Library", "Complete A–Z Catalog & Inspector"],
        search: ["Search", "Find anything in your personal vault"]
      };
      const pair = map[tabName] || map.home;
      const searchPanel = document.getElementById("searchPagePanel");
      if (searchPanel) searchPanel.classList.toggle("active", tabName === "search");
      if (headingEl) headingEl.textContent = pair[0];
      if (subEl) subEl.textContent = pair[1];
    }

    function switchNavTab(tabName) {
      setActiveTabUI(tabName);
      document.getElementById("searchInput").value = "";
      document.getElementById("searchClearBtn").classList.remove("visible");
      document.getElementById("searchPagePanel")?.classList.remove("has-query");
      selectedGenre = "All";
      document.getElementById("qualityFilter").value = "all";
      document.getElementById("posterFilter").value = "all";
      document.getElementById("sortSelect").value = "default";

      if (tabName === "home") {
        document.getElementById("typeFilter").value = "all";
        document.getElementById("statusFilter").value = "all";
        setViewMode("rows");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (tabName === "movies") {
        document.getElementById("typeFilter").value = "movie";
        document.getElementById("statusFilter").value = "all";
        setViewMode("grid");
      } else if (tabName === "shows") {
        document.getElementById("typeFilter").value = "show";
        document.getElementById("statusFilter").value = "all";
        setViewMode("grid");
      } else if (tabName === "watchlist") {
        document.getElementById("typeFilter").value = "all";
        document.getElementById("statusFilter").value = "watching";
        setViewMode("grid");
      } else if (tabName === "all" || tabName === "search") {
        document.getElementById("typeFilter").value = "all";
        document.getElementById("statusFilter").value = "all";
        setViewMode("grid");
        if (tabName === "search") setTimeout(() => document.getElementById("searchInput")?.focus(), 80);
      }
      renderGenres();
      renderCatalog();
    }

    function setViewMode(mode) {
      viewMode = mode;
      document.getElementById("viewRowsBtn").classList.toggle("active", mode === "rows");
      document.getElementById("viewGridBtn").classList.toggle("active", mode === "grid");
      const listBtn = document.getElementById("viewListBtn");
      if (listBtn) listBtn.classList.toggle("active", mode === "list");
      renderCatalog();
    }

    function hasActiveFilters() {
      const q = document.getElementById("searchInput").value.trim();
      const typeVal = document.getElementById("typeFilter").value;
      const statusVal = document.getElementById("statusFilter").value;
      const qualityVal = document.getElementById("qualityFilter").value;
      const posterVal = document.getElementById("posterFilter").value;
      const sortVal = document.getElementById("sortSelect").value;
      return Boolean(q || selectedGenre !== "All" || typeVal !== "all" || statusVal !== "all" || qualityVal !== "all" || posterVal !== "all" || sortVal !== "default");
    }

    function handleSearchInput() {
      const input = document.getElementById("searchInput");
      const clearBtn = document.getElementById("searchClearBtn");
      const hasQuery = input.value.trim().length > 0;
      clearBtn.classList.toggle("visible", hasQuery);
      document.getElementById("searchPagePanel")?.classList.toggle("has-query", hasQuery);
      if (hasQuery && viewMode === "rows") {
        viewMode = "grid";
        document.getElementById("viewRowsBtn").classList.remove("active");
        document.getElementById("viewGridBtn").classList.add("active");
        const listBtn = document.getElementById("viewListBtn");
        if (listBtn) listBtn.classList.remove("active");
      }
      renderCatalog();
    }

    function clearSearchInput() {
      document.getElementById("searchInput").value = "";
      document.getElementById("searchClearBtn").classList.remove("visible");
      document.getElementById("searchPagePanel")?.classList.remove("has-query");
      if (!hasActiveFilters() && activeNavTab === "home") {
        setViewMode("rows");
      } else {
        renderCatalog();
      }
    }

    function onFilterControlChange() {
      if (hasActiveFilters() && viewMode === "rows") {
        viewMode = "grid";
        document.getElementById("viewRowsBtn").classList.remove("active");
        document.getElementById("viewGridBtn").classList.add("active");
        const listBtn = document.getElementById("viewListBtn");
        if (listBtn) listBtn.classList.remove("active");
      }
      renderCatalog();
    }

    // --- Automated Google Drive Link Scanner ---
    function probeDriveFileThumbnail(driveUrl) {
      const info = extractDriveInfo(driveUrl);
      if (info.kind === "folder") return Promise.resolve("folder");
      if (info.kind !== "file" || !info.id) return Promise.resolve("flagged");

      return new Promise((resolve) => {
        const img = new Image();
        let settled = false;

        const finish = (status) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          img.onload = null;
          img.onerror = null;
          resolve(status);
        };

        const timer = setTimeout(() => finish("flagged"), 9000);

        img.onload = () => {
          if (img.naturalWidth > 0) {
            finish("ok");
          } else {
            finish("flagged");
          }
        };

        img.onerror = () => finish("flagged");

        const rk = info.resourceKey ? `&resourcekey=${encodeURIComponent(info.resourceKey)}` : "";
        img.src = `https://drive.google.com/thumbnail?id=${encodeURIComponent(info.id)}&sz=w320${rk}`;
      });
    }

    async function scanAllDriveLinks() {
      if (!requireAdmin("scan Drive links")) return;
      if (isScanningLinks || !library.length) return;
      isScanningLinks = true;

      const scanBtn = document.getElementById("scanLinksBtn");
      const statusDot = document.getElementById("statusDot");
      const statusText = document.getElementById("statusText");

      scanBtn.disabled = true;
      statusDot.classList.remove("done");

      const jobs = [];
      for (const item of library) {
        if (item.type === "show") {
          const targets = getShowEpisodeScanTargets(item);
          if (!targets.length) {
            jobs.push({ kind: "title", item, url: item.driveUrl });
          } else {
            targets.forEach((t) => {
              jobs.push({
                kind: "episode",
                item,
                url: t.url,
                seasonKey: t.seasonKey,
                epIndex: t.epIndex
              });
            });
          }
        } else {
          jobs.push({ kind: "title", item, url: item.driveUrl });
        }
      }

      let checked = 0;
      const total = jobs.length || 1;
      const batchSize = 8;

      for (let i = 0; i < jobs.length; i += batchSize) {
        const batch = jobs.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (job) => {
            const result = await probeDriveFileThumbnail(job.url);
            if (job.kind === "episode") {
              linkHealth[episodeHealthKey(job.item.id, job.seasonKey, job.epIndex)] = result;
            } else {
              linkHealth[job.item.id] = result;
            }
            checked++;
            statusText.textContent = `Scanning ${checked}/${jobs.length}...`;
          })
        );
        library.forEach((m) => { if (m.type === "show") refreshShowLinkHealthAggregate(m); });
        saveLinkHealth();
        updateFlaggedUI();
        renderCatalog();
      }

      library.forEach((m) => { if (m.type === "show") refreshShowLinkHealthAggregate(m); });
      saveLinkHealth();

      isScanningLinks = false;
      scanBtn.disabled = false;
      const flaggedTitles = getFlaggedItems().length;
      const flaggedEps = getTotalFlaggedEpisodeCount();
      statusDot.classList.toggle("error", flaggedTitles > 0 || flaggedEps > 0);
      statusDot.classList.toggle("done", flaggedTitles === 0 && flaggedEps === 0);
      statusText.textContent =
        flaggedEps > 0 || flaggedTitles > 0
          ? `${flaggedTitles} title${flaggedTitles === 1 ? "" : "s"} · ${flaggedEps} episode${flaggedEps === 1 ? "" : "s"} broken`
          : `All ${jobs.length} links verified`;

      if (flaggedEps > 0 || flaggedTitles > 0) {
        showToast(
          flaggedEps > 0
            ? `Found ${flaggedEps} broken episode${flaggedEps === 1 ? "" : "s"} across ${flaggedTitles} title${flaggedTitles === 1 ? "" : "s"}.`
            : `Found ${flaggedTitles} dead or restricted Drive link${flaggedTitles === 1 ? "" : "s"}.`
        );
      } else {
        showToast("All Drive file links passed the check!");
      }
    }

    function getFlaggedItems() {
      return library.filter((m) => linkHealth[m.id] === "flagged" || linkHealth[m.id] === "partial");
    }

    function updateFlaggedUI() {
      const flagged = getFlaggedItems();
      const count = flagged.length;
      const banner = document.getElementById("scanBanner");
      const filterOpt = document.getElementById("flaggedFilterOption");

      if (filterOpt) {
        filterOpt.textContent = `⚠ Flagged Links (${count})`;
      }

      if (count > 0) {
        banner.classList.add("show");
        const epCount = getTotalFlaggedEpisodeCount();
        document.getElementById("scanBannerMsg").textContent =
          epCount > 0
            ? `${count} title${count === 1 ? "" : "s"} have broken links (${epCount} episode${epCount === 1 ? "" : "s"}). You can remove dead episodes without deleting the whole show.`
            : `${count} title${count === 1 ? "" : "s"} failed the Drive check (deleted on Drive or restricted).`;
        document.getElementById("bulkRemoveFlaggedBtn").textContent =
          epCount > 0 ? `Remove Broken Episodes (${epCount})` : `Remove All Flagged (${count})`;
      } else {
        banner.classList.remove("show");
      }
    }

    function filterToFlagged() {
      document.getElementById("statusFilter").value = "flagged";
      setViewMode("grid");
    }

    function clearLinkFlags() {
      linkHealth = {};
      saveLinkHealth();
      if (document.getElementById("statusFilter").value === "flagged") {
        document.getElementById("statusFilter").value = "all";
      }
      updateFlaggedUI();
      renderCatalog();
      showToast("Cleared all link flags.");
    }

    // --- Add Movie / Show Workflow ---
    function openAddModal() {
      if (!requireAdmin("add titles")) return;
      document.getElementById("addForm").reset();
      document.getElementById("addYear").value = new Date().getFullYear();
      document.getElementById("addBackdrop").classList.add("open");
      setTimeout(() => document.getElementById("addTitle").focus(), 40);
    }

    function closeAddModal() {
      document.getElementById("addBackdrop").classList.remove("open");
    }

    function closeAddOnBackdrop(e) {
      if (e.target.id === "addBackdrop") closeAddModal();
    }

    function generateNextId() {
      let maxNum = 974;
      for (const item of [...RAW_MOVIES, ...customItems]) {
        const m = String(item.id).match(/^drv-(\d+)$/);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
      return `drv-${String(maxNum + 1).padStart(3, "0")}`;
    }

    function normalizeTitleKey(title) {
      return normalizeSearchText(title)
        .replace(/\b(the|a|an)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }

    function findSimilarTitles(title, year) {
      const key = normalizeTitleKey(title);
      if (!key) return [];
      const keyTokens = key.split(" ").filter((t) => t.length > 1);
      return library.filter((m) => {
        const other = normalizeTitleKey(m.title);
        if (!other) return false;
        if (other === key) return true;
        if (year && m.year === year) {
          const otherTokens = new Set(other.split(" ").filter((t) => t.length > 1));
          const overlap = keyTokens.filter((t) => otherTokens.has(t)).length;
          if (keyTokens.length && overlap / Math.max(keyTokens.length, otherTokens.size) >= 0.75) return true;
        }
        if (Math.abs(other.length - key.length) <= 2 && editDistance(other, key) <= 2) return true;
        return false;
      });
    }

    function scanDuplicateTitles() {
      const groups = new Map();
      for (const m of library) {
        const key = normalizeTitleKey(m.title);
        if (!key) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(m);
      }
      const dups = [...groups.entries()].filter(([, items]) => items.length > 1).sort((a, b) => b[1].length - a[1].length);
      if (!dups.length) {
        showToast("No exact-title duplicates found.");
        return;
      }
      const preview = dups.slice(0, 8).map(([, items]) => {
        const years = items.map((i) => i.year).join("/");
        return `• ${items[0].title} (${items.length}× — ${years})`;
      }).join("\n");
      const more = dups.length > 8 ? `\n…and ${dups.length - 8} more groups` : "";
      window.alert(`Found ${dups.length} duplicate title group${dups.length === 1 ? "" : "s"}:\n\n${preview}${more}\n\nTip: open Library, search the title, and delete the extra copy.`);
      showToast(`${dups.length} duplicate title group${dups.length === 1 ? "" : "s"} found`);
    }

    async function handleAddSubmit(e) {
      e.preventDefault();
      const title = document.getElementById("addTitle").value.trim();
      const type = document.getElementById("addType").value;
      const year = parseInt(document.getElementById("addYear").value, 10) || new Date().getFullYear();
      const genre = document.getElementById("addGenre").value;
      const quality = document.getElementById("addQuality").value;
      const driveUrl = normalizeDriveUrl(document.getElementById("addDriveUrl").value);
      const status = document.getElementById("addStatus").value;
      const notes = document.getElementById("addNotes").value.trim();
      const description = document.getElementById("addDescription").value.trim();
      const customPoster = document.getElementById("addPoster").value.trim();

      if (!title || !driveUrl) return;

      const similars = findSimilarTitles(title, year);
      if (similars.length) {
        const list = similars.slice(0, 5).map((m) => `• ${m.title} (${m.year})`).join("\n");
        const ok = window.confirm(`Possible duplicate${similars.length > 1 ? "s" : ""} already in your vault:\n\n${list}\n\nAdd "${title}" anyway?`);
        if (!ok) return;
      }

      const newItem = {
        id: generateNextId(),
        title,
        type,
        year,
        genre,
        quality,
        status,
        driveUrl,
        poster: customPoster,
        notes,
        description,
        addedAt: Date.now()
      };

      customItems.push(newItem);
      saveCustomItems();

      if (customPoster) {
        userState[newItem.id] = { ...(userState[newItem.id] || {}), status, customPoster };
        saveUserState();
      } else if (status !== "unwatched") {
        userState[newItem.id] = { ...(userState[newItem.id] || {}), status };
        saveUserState();
      }

      library.unshift({ ...newItem });
      if (!spotlightItem) spotlightItem = library[0];

      closeAddModal();
      renderGenres();
      renderSpotlight();
      renderCatalog();
      showToast(`Added "${title}" to your vault!`);

      if (!customPoster) {
        const wikiUrl = await fetchBestPoster(newItem);
        if (wikiUrl) {
          const target = library.find((x) => x.id === newItem.id);
          if (target) target.poster = wikiUrl;
          const customRecord = customItems.find((x) => x.id === newItem.id);
          if (customRecord) customRecord.poster = wikiUrl;
          posterCache[newItem.id] = wikiUrl;
          savePosterCache();
          saveCustomItems();
          renderCatalog();
          if (spotlightItem && spotlightItem.id === newItem.id) renderSpotlight();
        }
      }
    }

    // --- Delete Single or Bulk Flagged Workflow ---
    function promptDelete(id, event) {
      if (event) event.stopPropagation();
      if (!requireAdmin("delete titles")) return;
      const item = library.find((m) => m.id === id);
      if (!item) return;

      pendingDeleteMode = "single";
      pendingDeleteId = id;
      document.getElementById("deleteModalTitle").textContent = "Delete Title?";
      document.getElementById("deleteConfirmText").textContent =
        `Remove "${item.title}" (${item.year}) from your CineVault library?`;
      document.getElementById("confirmDeleteBtn").textContent = "Delete";
      document.getElementById("deleteBackdrop").classList.add("open");
    }

    function promptBulkRemoveFlagged() {
      const flagged = getFlaggedItems();
      if (!flagged.length) return;

      pendingDeleteMode = "bulk-flagged";
      pendingDeleteId = null;
      const epCount = getTotalFlaggedEpisodeCount();
      if (epCount > 0) {
        document.getElementById("deleteModalTitle").textContent = `Remove ${epCount} Broken Episodes?`;
        document.getElementById("deleteConfirmText").textContent =
          `This removes only episodes that failed the Drive check. Shows that still have working episodes stay in your vault. Fully broken movies/shows with no working files are removed entirely.`;
        document.getElementById("confirmDeleteBtn").textContent = `Remove Broken (${epCount})`;
      } else {
        document.getElementById("deleteModalTitle").textContent = `Remove ${flagged.length} Flagged Titles?`;
        document.getElementById("deleteConfirmText").textContent =
          `This will remove all ${flagged.length} titles that failed the Google Drive link check. You can tap Undo right afterward if needed.`;
        document.getElementById("confirmDeleteBtn").textContent = `Remove All (${flagged.length})`;
      }
      document.getElementById("deleteBackdrop").classList.add("open");
    }

    function closeDeleteModal() {
      document.getElementById("deleteBackdrop").classList.remove("open");
      pendingDeleteMode = null;
      pendingDeleteId = null;
    }

    function closeDeleteOnBackdrop(e) {
      if (e.target.id === "deleteBackdrop") closeDeleteModal();
    }

    function removeIdsFromVault(idsToRemove) {
      const idSet = new Set(idsToRemove);
      const removedRecords = [];

      for (let i = library.length - 1; i >= 0; i--) {
        const item = library[i];
        if (idSet.has(item.id)) {
          const wasCustom = customItems.some((c) => c.id === item.id);
          removedRecords.unshift({
            item: { ...item },
            index: i,
            wasCustom,
            prevHealth: linkHealth[item.id]
          });
          library.splice(i, 1);
          delete linkHealth[item.id];

          if (wasCustom) {
            customItems = customItems.filter((c) => c.id !== item.id);
          } else {
            deletedSet.add(item.id);
          }
        }
      }

      saveCustomItems();
      saveDeletedIds();
      saveLinkHealth();
      return removedRecords;
    }

    function executeDelete() {
      if (pendingDeleteMode === "single" && pendingDeleteId) {
        const id = pendingDeleteId;
        const records = removeIdsFromVault([id]);
        closeDeleteModal();
        closeModal();
        if (activePlayerItemId === id) closePlayer();

        if (records.length) {
          lastDeletedBatch = records;
          if (spotlightItem && spotlightItem.id === id) {
            spotlightItem = library.length ? library[Math.floor(Math.random() * library.length)] : null;
          }
          updateFlaggedUI();
          renderGenres();
          renderSpotlight();
          renderCatalog();
          showToast(`Deleted "${records[0].item.title}"`, true);
        }
        return;
      }

      if (pendingDeleteMode === "bulk-flagged") {
        const epCountBefore = getTotalFlaggedEpisodeCount();
        let removedEps = 0;
        let emptyShowIds = [];
        if (epCountBefore > 0) {
          const result = removeFlaggedEpisodesFromLibrary();
          removedEps = result.removedEps;
          emptyShowIds = result.emptyShowIds || [];
        }

        // Fully broken movies, or shows with zero episodes left
        const fullyBrokenIds = getFlaggedItems()
          .filter((m) => {
            if (m.type === "show") return emptyShowIds.includes(m.id) || linkHealth[m.id] === "flagged" && countFlaggedEpisodesForShow(m.id) === 0 && getShowEpisodeScanTargets(m).length === 0;
            return linkHealth[m.id] === "flagged";
          })
          .map((m) => m.id);
        // Also delete empty shows
        emptyShowIds.forEach((id) => {
          if (!fullyBrokenIds.includes(id)) fullyBrokenIds.push(id);
        });

        const records = fullyBrokenIds.length ? removeIdsFromVault(fullyBrokenIds) : [];
        closeDeleteModal();
        closeModal();
        if (activePlayerItemId && fullyBrokenIds.includes(activePlayerItemId)) closePlayer();

        if (document.getElementById("statusFilter").value === "flagged") {
          document.getElementById("statusFilter").value = "all";
        }

        if (records.length) {
          lastDeletedBatch = records;
          if (spotlightItem && fullyBrokenIds.includes(spotlightItem.id)) {
            spotlightItem = library.length ? library[Math.floor(Math.random() * library.length)] : null;
          }
        }
        updateFlaggedUI();
        renderGenres();
        renderSpotlight();
        renderCatalog();
        const parts = [];
        if (removedEps) parts.push(`${removedEps} episode${removedEps === 1 ? "" : "s"}`);
        if (records.length) parts.push(`${records.length} title${records.length === 1 ? "" : "s"}`);
        showToast(parts.length ? `Removed ${parts.join(" and ")}` : "Nothing to remove", records.length > 0);
      }
    }

    function undoLastDelete() {
      if (!lastDeletedBatch || !lastDeletedBatch.length) return;

      for (const rec of lastDeletedBatch) {
        if (rec.wasCustom) {
          customItems.push(rec.item);
        } else {
          deletedSet.delete(rec.item.id);
        }
        if (rec.prevHealth) {
          linkHealth[rec.item.id] = rec.prevHealth;
        }
        const insertAt = Math.min(rec.index, library.length);
        library.splice(insertAt, 0, rec.item);
      }

      saveCustomItems();
      saveDeletedIds();
      saveLinkHealth();

      if (!spotlightItem && library.length) spotlightItem = library[0];

      const restoredCount = lastDeletedBatch.length;
      const singleName = restoredCount === 1 ? lastDeletedBatch[0].item.title : `${restoredCount} titles`;
      lastDeletedBatch = null;

      document.getElementById("toast").classList.remove("show");
      updateFlaggedUI();
      renderGenres();
      renderSpotlight();
      renderCatalog();
      showToast(`Restored ${singleName}`);
    }

    // --- Quick Toggle Watched on Card Hover ---
    function quickToggleWatched(id, event) {
      if (event) event.stopPropagation();
      const m = library.find((item) => item.id === id);
      if (!m) return;
      const nextStatus = m.status === "watched" ? "unwatched" : "watched";
      m.status = nextStatus;
      userState[id] = { ...(userState[id] || {}), status: nextStatus };
      if (nextStatus === "watched") { clearProgressFields(userState[id]); }
      saveUserState();
      renderCatalog();
      if (spotlightItem && spotlightItem.id === id) renderSpotlight();
      showToast(`${m.title}: marked ${nextStatus}`);
    }

    // --- In-Site Cinema Player ---
    // Reveal near the top, then hide 2 seconds after the last pointer movement.
    let playerHeaderHideTimer = null;
    const PLAYER_HEADER_HIDE_DELAY = 2000;

    function schedulePlayerHeaderHide() {
      if (playerHeaderHideTimer) clearTimeout(playerHeaderHideTimer);
      playerHeaderHideTimer = setTimeout(() => {
        // Keep header up while the user is typing a resume time
        const active = document.activeElement;
        if (active && (active.id === "playerProgressInput" || active.closest?.("#playerProgressBar"))) {
          schedulePlayerHeaderHide();
          return;
        }
        const shell = document.getElementById("playerShell");
        if (shell) shell.classList.remove("player-header-visible");
        playerHeaderHideTimer = null;
      }, PLAYER_HEADER_HIDE_DELAY);
    }

    function showPlayerHeader() {
      const shell = document.getElementById("playerShell");
      if (!shell) return;
      if (playerHeaderHideTimer) {
        clearTimeout(playerHeaderHideTimer);
        playerHeaderHideTimer = null;
      }
      shell.classList.add("player-header-visible");
      // Start the inactivity countdown immediately. Every later movement resets it.
      schedulePlayerHeaderHide();
    }

    // Any pointer movement while the header is visible restarts the countdown.
    // Movement near the top edge reveals it, even if it was previously hidden.
    window.addEventListener("pointermove", (event) => {
      const backdrop = document.getElementById("playerBackdrop");
      if (!backdrop || !backdrop.classList.contains("open")) return;

      const shell = document.getElementById("playerShell");
      if (!shell) return;

      if (event.clientY <= 110) {
        showPlayerHeader();
      } else if (shell.classList.contains("player-header-visible")) {
        schedulePlayerHeaderHide();
      }
    }, { passive: true });

    // Keep the timer reliable when entering/leaving the title or close-button area.
    document.addEventListener("DOMContentLoaded", () => {
      ["playerIntro", "playerCloseZone"].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener("pointerenter", showPlayerHeader);
        el.addEventListener("pointerleave", schedulePlayerHeaderHide);
      });
    });

    function watchInSite(id) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      if (!isAdmin && !isCompleteTitle(m)) {
        showToast("This title is incomplete (admin only)");
        return;
      }

      closeModal();
      activePlayerItemId = id;
      markPlayed(id);
      document.getElementById("playerEditBar").classList.remove("open");

      if (m.status === "unwatched") {
        m.status = "watching";
        userState[id] = { ...(userState[id] || {}), status: "watching" };
        saveUserState();
        renderCatalog();
      }

      const posterEl = document.getElementById("playerPoster");
      if (m.poster) {
        posterEl.src = m.poster;
        posterEl.style.display = "block";
      } else {
        posterEl.style.display = "none";
      }

      document.getElementById("playerTitle").textContent = m.title;
      document.getElementById("playerSub").textContent = `${m.year} • ${m.genre} • ${m.quality}${m.notes ? ` • ${m.notes}` : ""}`;
      document.getElementById("playerStatusSelect").value = m.status;
      document.getElementById("playerDriveInput").value = m.driveUrl;
      document.getElementById("playerFallbackLink").href = m.driveUrl;
      if (typeof syncPlayerProgressUI === "function") syncPlayerProgressUI(id);
      const playerBackdrop = document.getElementById("playerBackdrop");
      const playerIntro = document.getElementById("playerIntro");
      if (playerIntro) playerIntro.classList.remove("player-intro-fade");
      playerBackdrop.classList.add("open");
      // The title header now appears on pointer hover near the top edge.
      // It is no longer auto-faded after the player opens.
      playerEmbedVariant = "preview";
      document.getElementById("playerIframe").src = getEmbedPlayerUrl(m.driveUrl, "preview");
      const fallback = document.getElementById("playerFallbackLink");
      if (fallback) {
        fallback.href = getDriveOpenUrl(m.driveUrl);
        fallback.target = "_blank";
        fallback.rel = "noopener noreferrer";
      }
      const quota = document.getElementById("playerQuotaHelp");
      if (quota) quota.style.display = "flex";
    }

    function togglePlayerEditBar() {
      const bar = document.getElementById("playerEditBar");
      bar.classList.toggle("open");
      if (bar.classList.contains("open")) {
        const input = document.getElementById("playerDriveInput");
        input.focus();
        input.select();
      }
    }

    async function savePlayerDriveUrl() {
      if (!activePlayerItemId) return;
      const rawVal = document.getElementById("playerDriveInput").value;
      if (!rawVal.trim()) return;
      const newUrl = normalizeDriveUrl(rawVal);
      await updateItemDriveUrl(activePlayerItemId, newUrl);
      document.getElementById("playerFallbackLink").href = newUrl;
      document.getElementById("playerIframe").src = getEmbedPlayerUrl(newUrl);
      document.getElementById("playerEditBar").classList.remove("open");
      showToast("Updated Drive link & reloaded player!");
    }

    function deleteActivePlayerItem() {
      if (!activePlayerItemId) return;
      promptDelete(activePlayerItemId);
    }

    function closePlayer() {
      if (playerHeaderHideTimer) {
        clearTimeout(playerHeaderHideTimer);
        playerHeaderHideTimer = null;
      }
      if (activePlayerItemId) {
        const input = document.getElementById("playerProgressInput");
        if (input && input.value.trim() && typeof parseProgressTime === "function") {
          const parsed = parseProgressTime(input.value);
          if (parsed) persistProgressTime(activePlayerItemId, parsed);
        }
      }
      document.getElementById("playerShell").classList.remove("player-header-visible");
      document.getElementById("playerBackdrop").classList.remove("open");
      document.getElementById("playerEditBar").classList.remove("open");
      document.getElementById("playerIframe").src = "";
      const quota = document.getElementById("playerQuotaHelp");
      if (quota) quota.style.display = "none";
      activePlayerItemId = null;
      if (viewMode === "rows") renderCatalog();
    }

    function closePlayerOnBackdrop(e) {
      if (e.target.id === "playerBackdrop") closePlayer();
    }

    function togglePlayerExpand() {
      document.getElementById("playerShell").classList.toggle("expanded");
    }

    function updateStatusFromPlayer(newStatus) {
      if (!activePlayerItemId) return;
      const m = library.find((item) => item.id === activePlayerItemId);
      if (!m) return;
      m.status = newStatus;
      userState[activePlayerItemId] = { ...(userState[activePlayerItemId] || {}), status: newStatus };
      if (newStatus === "watched") {
        if (typeof clearProgressFields === "function") clearProgressFields(userState[activePlayerItemId]);
        else {
          delete userState[activePlayerItemId].progress;
          delete userState[activePlayerItemId].lastPlayed;
        }
      }
      saveUserState();
      if (typeof syncPlayerProgressUI === "function") syncPlayerProgressUI(activePlayerItemId);
      renderCatalog();
    }

    async function updateItemDriveUrl(id, newUrl) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      m.driveUrl = newUrl;
      userState[id] = { ...(userState[id] || {}), customDriveUrl: newUrl };
      saveUserState();

      const customRec = customItems.find((c) => c.id === id);
      if (customRec) {
        customRec.driveUrl = newUrl;
        saveCustomItems();
      }

      const probe = await probeDriveFileThumbnail(newUrl);
      linkHealth[id] = probe;
      saveLinkHealth();
      updateFlaggedUI();
      renderCatalog();
      if (spotlightItem && spotlightItem.id === id) renderSpotlight();
    }

    // --- Automated Multi-Source Poster Engine (iTunes + TVMaze + Wikipedia) ---
    let isHydratingPosters = false;

    function cleanTitleForSearch(rawTitle) {
      let t = String(rawTitle || "").trim();
      t = t.replace(/\bVampieres\b/gi, "Vampires");
      t = t.replace(/\bShippuuden\b/gi, "Shippuden");
      t = t.replace(/([a-zA-Z0-9]{2,})\.(?=[a-zA-Z0-9])/g, "$1 ");
      t = t.replace(/\s*\((?:Complete Series Folder|Seasons?\s*[\d-]+(?:\s*Folder)?|US DVD|UK DVD|DVD|BluRay|1080p|720p|540p|4K|HD)\)?\s*$/i, "");
      t = t.replace(/\s+(?:540p|720p|1080p|2160p|4K|DVDRip|BluRay|WEB-DL)\s*$/i, "");
      t = t.replace(/\s+-\s+(?:Horror|Comedy|Action|Drama|Sci-Fi|Thriller|Animation|Documentary)\s*$/i, "");
      t = t.replace(/\s*\(\d{4}\)\s*$/, "");
      return t.replace(/\s+/g, " ").trim();
    }

    function getSearchTitleVariants(rawTitle) {
      const cleaned = cleanTitleForSearch(rawTitle);
      const variants = [cleaned];

      const noPartOne = cleaned.replace(/\s+(?:1|Part\s*1|Part\s*I)$/i, "").trim();
      if (noPartOne && noPartOne !== cleaned) variants.push(noPartOne);

      if (/^Mission Impossible\b/i.test(cleaned)) {
        variants.push(cleaned.replace(/^Mission Impossible\b/i, "Mission: Impossible"));
      }

      const baseOnly = cleaned.split(/\s*(?::|\s-\s)\s*/)[0].trim();
      if (baseOnly && baseOnly.length >= 4 && !variants.includes(baseOnly)) {
        variants.push(baseOnly);
      }

      return Array.from(new Set(variants));
    }

    function normalizeCompareStr(str) {
      return String(str || "")
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/[^a-z0-9\s]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    }

    function scoreTitleMatch(candidateTitle, candidateYear, targetTitle, targetYear) {
      const normCand = normalizeCompareStr(cleanTitleForSearch(candidateTitle));
      const normTarg = normalizeCompareStr(targetTitle);
      if (!normCand || !normTarg) return 0;

      let titleScore = 0;
      if (normCand === normTarg) {
        titleScore = 100;
      } else if (normCand.startsWith(normTarg + " ") || normTarg.startsWith(normCand + " ")) {
        titleScore = 78;
      } else {
        const candTokens = new Set(normCand.split(" "));
        const targTokens = normTarg.split(" ");
        const overlap = targTokens.filter((tok) => candTokens.has(tok)).length;
        const ratio = overlap / Math.max(targTokens.length, candTokens.size);
        titleScore = Math.round(ratio * 75);
      }

      if (titleScore < 55) return 0;

      let yearBonus = 0;
      if (candidateYear && targetYear) {
        const diff = Math.abs(candidateYear - targetYear);
        if (diff === 0) yearBonus = 30;
        else if (diff === 1) yearBonus = 20;
        else if (diff <= 3) yearBonus = 5;
        else yearBonus = -25;
      }

      return titleScore + yearBonus;
    }

    async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return null;
        return await res.json();
      } catch (e) {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    // Known catalog naming differences for titles that commonly fail exact matching.
    // Each entry is a verified-style search alias; alternate years are explicit so
    // the matcher does not broadly accept unrelated releases.
    const TMDB_TITLE_ALIASES = {
      "godzilla": [{ title: "The Return of Godzilla", year: 1984 }, { title: "Godzilla 1985", year: 1985 }],
      "michael jackson live in munich history world tour": [{ title: "Michael Jackson Live in Munich", year: 1997 }],
      "pokemon pikachus vacation": [{ title: "Pokémon Pikachu's Vacation", year: 1998 }, { title: "Pikachu's Vacation", year: 1998 }],
      "pokemon pikachus winter vacation": [{ title: "Pikachu's Winter Vacation", year: 1999 }, { title: "Pikachu's Winter Vacation 2", year: 1999 }],
      "halloween 6 the curse of michael myers": [{ title: "Halloween The Curse of Michael Myers", year: 1995 }],
      "pokemon pikachu the movie 2001": [{ title: "Pikachu the Movie", year: 2001 }, { title: "Pikachu and Pichu", year: 2000 }],
      "tom and jerry paws for a holiday": [{ title: "Tom and Jerry Paws for a Holiday", year: 2003 }],
      "the mystery of britannic": [{ title: "The Mystery of the Britannic", year: 2018 }, { title: "Mystery of Britannic", year: 2018 }],
      "mickey and minnie 10 classic shorts": [{ title: "Mickey Mouse 10 Classic Shorts", year: 2023 }, { title: "Mickey and Minnie 10 Classic Shorts", year: 2023 }],
      "unsinkable titanic untold": [{ title: "Unsinkable Titanic Untold", year: 2024 }, { title: "Unsinkable The Titanic Untold", year: 2024 }],
      "sonic the hedgehog the movie ova": [{ title: "Sonic the Hedgehog The Movie", year: 1996 }],
      "digimon revenge of diaboromon": [{ title: "Digimon Adventure 02 Diablomon Strikes Back", year: 2001 }, { title: "Revenge of Diaboromon", year: 2001 }],
      "digimon tamers 1 battle of adventurers": [{ title: "Digimon Tamers Battle of Adventurers", year: 2001 }],
      "digimon tamers 2 runaway locomon": [{ title: "Digimon Tamers Runaway Locomon", year: 2002 }],
      "evil bong 1": [{ title: "Evil Bong", year: 2006 }, { title: "Evil Bong", year: 2008 }],
      "pokemon camp pikachu": [{ title: "Camp Pikachu", year: 2002 }],
      "pokemon mewtwo returns": [{ title: "Pokémon Mewtwo Returns", year: 2000 }],
      "pokemon pikachu the movie 2001": [{ title: "Pikachu the Movie", year: 2001 }, { title: "Pikachu's PikaBoo", year: 2001 }],
      "pokemon gotta dance": [{ title: "Gotta Dance", year: 2003 }, { title: "Pokémon Gotta Dance", year: 2003 }],
      "the cheetah girls 1": [{ title: "The Cheetah Girls", year: 2003 }],
      "the sandlot 3 heading home": [{ title: "The Sandlot: Heading Home", year: 2007 }],
      "final destination 1": [{ title: "Final Destination", year: 2000 }],
      "digimon tamers movie 1 battle of adventurers eng": [{ title: "Digimon Tamers Battle of Adventurers", year: 2001 }],
      "digimon tamers movie 2 runaway locomon eng": [{ title: "Digimon Tamers Runaway Locomon", year: 2002 }],
      "family guy presents its a trap": [{ title: "It's a Trap!", year: 2010 }, { title: "Family Guy Presents It's a Trap", year: 2011 }],
      "naruto shippuden movie 5 blood prison": [{ title: "Naruto Shippuden the Movie Blood Prison", year: 2011 }],
      "pokemon meloettas moonlight serenade": [{ title: "Meloetta's Moonlight Serenade", year: 2012 }],
      "curious george a halloween boofest": [{ title: "Curious George: A Halloween Boo Fest", year: 2013 }],
      "curious george curious george swings into spring": [{ title: "Curious George Swings Into Spring", year: 2013 }],
      "freebirds": [{ title: "Free Birds", year: 2013 }, { title: "Free Birds", year: 2014 }],
      "terrifier 1": [{ title: "Terrifier", year: 2016 }],
      "my hero academia movie 1 two heroes english dub": [{ title: "My Hero Academia The Movie Two Heroes", year: 2018 }, { title: "My Hero Academia Two Heroes", year: 2018 }],
      "digimon last evolution kizuna": [{ title: "Digimon Adventure Last Evolution Kizuna", year: 2020 }],
      "pokemon the movie secrets of the jungle": [{ title: "Pokémon the Movie Secrets of the Jungle", year: 2020 }, { title: "Pokémon the Movie Secrets of the Jungle", year: 2021 }],
      "five nights at freddys movie": [{ title: "Five Nights at Freddy's", year: 2023 }],
      "ballerina a john wick movie": [{ title: "From the World of John Wick Ballerina", year: 2025 }, { title: "Ballerina", year: 2025 }],
      "evil bong a thon": [{ title: "Evil Bong-a-Thon", year: 2025 }],
      "the calendar killer": [{ title: "The Calendar Killer", year: 2025 }, { title: "Das Kalenderblatt", year: 2025 }],
      "scooby doo chill out scooby doo": [{ title: "Chill Out, Scooby-Doo!", year: 2007 }, { title: "Chill Out Scooby Doo", year: 2007 }],
      "legend of the northwest": [{ title: "Legend of the Northwest", year: 2013 }, { title: "The Legend of the Northwest", year: 2013 }],
      "drain the titanic": [{ title: "Drain the Titanic", year: 2015 }, { title: "Drain the Titanic", year: 2016 }],
      "clownado": [{ title: "Clownado", year: 2019 }],
      "evil bong 888 infinity": [{ title: "Evil Bong 888: Infinity", year: 2022 }, { title: "Evil Bong 888 Infinity", year: 2022 }],
      "ouija shark 2": [{ title: "Ouija Shark 2", year: 2022 }],
      "hustler dreams": [{ title: "Hustler Dreams", year: 2025 }, { title: "Hustler's Dreams", year: 2025 }],
      "michael jackson live in munich history world tour": [{ title: "Michael Jackson: Live in Munich", year: 1997 }, { title: "Michael Jackson Live in Munich", year: 1997 }, { title: "Michael Jackson: HIStory World Tour", year: 1997 }],
      "pokemon pikachus vacation": [{ title: "Pokémon: Pikachu's Vacation", year: 1998 }, { title: "Pikachu's Vacation", year: 1998 }, { title: "Pikachu's Vacation", year: 1999 }],
      "pokemon pikachus winter vacation": [{ title: "Pokémon: Pikachu's Winter Vacation", year: 1999 }, { title: "Pikachu's Winter Vacation", year: 1999 }],
      "digimon revenge of diaboromon": [{ title: "Digimon Adventure 02: Diablomon Strikes Back", year: 2001 }, { title: "Digimon Revenge of Diaboromon", year: 2001 }],
      "evil bong 1": [{ title: "Evil Bong", year: 2006 }, { title: "Evil Bong", year: 2008 }],
      "pokemon camp pikachu": [{ title: "Camp Pikachu", year: 2002 }, { title: "Pokémon: Camp Pikachu", year: 2002 }],
      "pokemon mewtwo returns": [{ title: "Pokémon: Mewtwo Returns", year: 2000 }, { title: "Mewtwo Returns", year: 2000 }],
      "tom and jerry paws for a holiday": [{ title: "Tom and Jerry: Paws for a Holiday", year: 2003 }, { title: "Paws for a Holiday", year: 2003 }],
      "digimon tamers movie 1 battle of adventurers eng": [{ title: "Digimon Tamers: Battle of Adventurers", year: 2001 }],
      "digimon tamers movie 2 runaway locomoon eng": [{ title: "Digimon Tamers: Runaway Locomon", year: 2002 }],
      "family guy presents its a trap": [{ title: "Family Guy Presents: It's a Trap!", year: 2010 }, { title: "It's a Trap!", year: 2010 }, { title: "Family Guy Presents It's a Trap", year: 2011 }],
      "terrifier 1": [{ title: "Terrifier", year: 2016 }],
      "pokemon the movie secrets of the jungle": [{ title: "Pokémon the Movie: Secrets of the Jungle", year: 2020 }, { title: "Pokémon the Movie: Secrets of the Jungle", year: 2021 }],
      "mickey and minnie 10 classic shorts": [{ title: "Mickey & Minnie: 10 Classic Shorts", year: 2023 }, { title: "Mickey Mouse: 10 Classic Shorts", year: 2023 }],
      "the mystery of britannic": [{ title: "The Mystery of the Britannic", year: 2018 }, { title: "Mystery of Britannic", year: 2018 }]
    };

    // Additional catalog-specific spellings for the final hard-to-match titles.
    // These are search terms, not permission to accept unrelated results.
    Object.assign(TMDB_TITLE_ALIASES, {
      "michael jackson live in munich history world tour": [
        ...(TMDB_TITLE_ALIASES["michael jackson live in munich history world tour"] || []),
        { title: "Michael Jackson Live in Munich HIStory World Tour", year: 1997 },
        { title: "Michael Jackson HIStory World Tour Munich", year: 1997 }
      ],
      "pokemon pikachus vacation": [
        ...(TMDB_TITLE_ALIASES["pokemon pikachus vacation"] || []),
        { title: "Pikachu's Vacation", year: 1998 },
        { title: "Pikachu's Vacation short film", year: 1998 }
      ],
      "digimon revenge of diaboromon": [
        ...(TMDB_TITLE_ALIASES["digimon revenge of diaboromon"] || []),
        { title: "Digimon Adventure 02 Diaboromon Strikes Back", year: 2001 },
        { title: "Diaboromon Strikes Back", year: 2001 }
      ],
      "evil bong 1": [
        ...(TMDB_TITLE_ALIASES["evil bong 1"] || []),
        { title: "Evil Bong", year: 2006 }
      ],
      "pokemon camp pikachu": [
        ...(TMDB_TITLE_ALIASES["pokemon camp pikachu"] || []),
        { title: "Camp Pikachu", year: 2002 },
        { title: "Pikachu's PikaBoo Camp Pikachu", year: 2002 }
      ],
      "scooby doo chill out scooby doo": [
        ...(TMDB_TITLE_ALIASES["scooby doo chill out scooby doo"] || []),
        { title: "Chill Out Scooby-Doo", year: 2007 }
      ],
      "digimon tamers movie 1 battle of adventurers eng": [
        ...(TMDB_TITLE_ALIASES["digimon tamers movie 1 battle of adventurers eng"] || []),
        { title: "Digimon Tamers The Battle of Adventurers", year: 2001 },
        { title: "Digimon Tamers Battle of Adventurers", year: 2001 }
      ],
      "digimon tamers movie 2 runaway locomoon eng": [
        ...(TMDB_TITLE_ALIASES["digimon tamers movie 2 runaway locomoon eng"] || []),
        { title: "Digimon Tamers The Runaway Locomon", year: 2002 },
        { title: "Digimon Tamers Runaway Locomon", year: 2002 }
      ],
      "legend of the northwest": [
        ...(TMDB_TITLE_ALIASES["legend of the northwest"] || []),
        { title: "The Legend of the Northwest", year: 2013 }
      ],
      "terrifier 1": [
        ...(TMDB_TITLE_ALIASES["terrifier 1"] || []),
        { title: "Terrifier", year: 2016 }
      ],
      "clownado": [
        ...(TMDB_TITLE_ALIASES["clownado"] || []),
        { title: "Clownado", year: 2019 }
      ],
      "evil bong 888 infinity": [
        ...(TMDB_TITLE_ALIASES["evil bong 888 infinity"] || []),
        { title: "Evil Bong 888 Infinity", year: 2022 }
      ],
      "mickey and minnie 10 classic shorts": [
        ...(TMDB_TITLE_ALIASES["mickey and minnie 10 classic shorts"] || []),
        { title: "Mickey and Minnie Ten Classic Shorts", year: 2023 },
        { title: "Mickey Mouse Ten Classic Shorts", year: 2023 }
      ],
      "hustler dreams": [
        ...(TMDB_TITLE_ALIASES["hustler dreams"] || []),
        { title: "Hustler's Dreams", year: 2025 },
        { title: "Hustler Dreams", year: 2025 }
      ]
    });

    // Extra aliases for the last unresolved catalog entries. These include
    // official English titles and known release-year variations; matching still
    // requires a strong title match and an available poster image.
    Object.assign(TMDB_TITLE_ALIASES, {
      "digimon revenge of diaboromon": [
        ...(TMDB_TITLE_ALIASES["digimon revenge of diaboromon"] || []),
        { title: "Digimon Adventure 02: Revenge of Diaboromon", year: 2001 },
        { title: "Digimon Adventure 02 Revenge of Diaboromon", year: 2001 },
        { title: "Revenge of Diaboromon", year: 2001 },
        { title: "Digimon Adventure 02: Diablomon Strikes Back", year: 2001 }
      ],
      "evil bong 1": [
        ...(TMDB_TITLE_ALIASES["evil bong 1"] || []),
        { title: "Evil Bong", year: 2006 },
        { title: "Evil Bong", year: 2008 }
      ],
      "pokemon camp pikachu": [
        ...(TMDB_TITLE_ALIASES["pokemon camp pikachu"] || []),
        { title: "Pokémon Camp Pikachu", year: 2002 },
        { title: "Camp Pikachu", year: 2002 },
        { title: "Pikachu's Camp Pikachu", year: 2002 }
      ],
      "digimon tamers movie 1 battle of adventurers eng": [
        ...(TMDB_TITLE_ALIASES["digimon tamers movie 1 battle of adventurers eng"] || []),
        { title: "Digimon Tamers: Battle of Adventurers", year: 2001 },
        { title: "Digimon Tamers: The Adventurers' Battle", year: 2001 },
        { title: "The Adventurers' Battle", year: 2001 }
      ],
      "digimon tamers movie 2 runaway locomon eng": [
        ...(TMDB_TITLE_ALIASES["digimon tamers movie 2 runaway locomon eng"] || []),
        { title: "Digimon Tamers: Runaway Locomon", year: 2002 },
        { title: "Digimon Tamers: Runaway Digimon Express", year: 2002 },
        { title: "Runaway Locomon", year: 2002 }
      ],
      "legend of the northwest": [
        ...(TMDB_TITLE_ALIASES["legend of the northwest"] || []),
        { title: "The Legend of the Northwest", year: 2013 },
        { title: "Legend of the Northwest", year: 2013 }
      ],
      "clownado": [
        ...(TMDB_TITLE_ALIASES["clownado"] || []),
        { title: "Clownado", year: 2018 },
        { title: "Clownado", year: 2019 }
      ],
      "mickey and minnie 10 classic shorts": [
        ...(TMDB_TITLE_ALIASES["mickey and minnie 10 classic shorts"] || []),
        { title: "Mickey & Minnie: 10 Classic Shorts - Volume 1", year: 2023 },
        { title: "Mickey and Minnie 10 Classic Shorts Volume 1", year: 2023 },
        { title: "Mickey & Minnie: 10 Classic Shorts", year: 2023 }
      ],
      "hustler dreams": [
        ...(TMDB_TITLE_ALIASES["hustler dreams"] || []),
        { title: "Hustler Dreams", year: 2024 },
        { title: "Hustler Dreams", year: 2025 },
        { title: "Hustler's Dreams", year: 2025 }
      ]
    });

    // Correct spelling variant for the Locomon catalog entry (the earlier
    // alias key contained an extra 'o', so it could never be selected).
    TMDB_TITLE_ALIASES["digimon tamers movie 2 runaway locomon eng"] = [
      ...(TMDB_TITLE_ALIASES["digimon tamers movie 2 runaway locomon eng"] || []),
      { title: "Digimon Tamers: Runaway Locomon", year: 2002 }
    ];

    function tmdbTitleSimilarity(a, b) {
      const left = normalizeCompareStr(cleanTitleForSearch(a));
      const right = normalizeCompareStr(cleanTitleForSearch(b));
      if (!left || !right) return 0;
      if (left === right) return 1;
      if (left.startsWith(right + " ") || right.startsWith(left + " ")) return 0.9;
      const aTokens = [...new Set(left.split(" ").filter(Boolean))];
      const bTokens = [...new Set(right.split(" ").filter(Boolean))];
      const bSet = new Set(bTokens);
      const overlap = aTokens.filter((token) => bSet.has(token)).length;
      return overlap / Math.max(aTokens.length, bTokens.length);
    }

    function getTmdbSearchCandidates(item, variants) {
      const key = normalizeCompareStr(cleanTitleForSearch(item.title));
      const targetYear = parseInt(item.year, 10) || null;
      const candidates = [];
      for (const title of variants.slice(0, 4)) candidates.push({ title, year: targetYear });
      for (const alias of (TMDB_TITLE_ALIASES[key] || [])) candidates.push(alias);
      const seen = new Set();
      const explicit = candidates.filter((candidate) => {
        const id = `${normalizeCompareStr(candidate.title)}|${candidate.year || ""}`;
        if (!candidate.title || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      // Search both with and without a year: catalog years for concert films and shorts
      // are sometimes broadcast/home-video dates rather than the database release date.
      const yearless = explicit.map((candidate) => ({ title: candidate.title, year: null, yearFallback: true }));
      return [...explicit, ...yearless].slice(0, 64);
    }

    async function fetchTmdbPoster(item, variants) {
      if (!tmdbApiKey) return "";

      const isShow = item.type === "show";
      const endpoint = isShow ? "tv" : "movie";
      const candidates = getTmdbSearchCandidates(item, variants);
      if (!candidates.length) return "";

      for (const candidate of candidates) {
        const params = new URLSearchParams({
          api_key: tmdbApiKey,
          query: candidate.title,
          include_adult: "false",
          language: "en-US",
          page: "1"
        });
        if (candidate.year) params.set(isShow ? "first_air_date_year" : "year", String(candidate.year));

        const data = await fetchJsonWithTimeout(`https://api.themoviedb.org/3/search/${endpoint}?${params.toString()}`, 9000);
        const results = Array.isArray(data?.results) ? data.results : [];

        for (const result of results) {
          const resultTitle = isShow
            ? (result.name || result.original_name || "")
            : (result.title || result.original_title || "");
          if (!resultTitle || !result.poster_path) continue;

          // Permit minor subtitle/romanization differences, but require a strong title
          // overlap. This avoids accepting a merely related franchise entry.
          const similarity = tmdbTitleSimilarity(resultTitle, candidate.title);
          if (similarity < 0.80) continue;

          const dateValue = isShow ? result.first_air_date : result.release_date;
          const resultYear = dateValue ? parseInt(String(dateValue).slice(0, 4), 10) : null;
          if (candidate.year && resultYear !== candidate.year) continue;
          if (candidate.yearFallback && item.year && resultYear && Math.abs(resultYear - (parseInt(item.year, 10) || resultYear)) > 2) continue;

          const posterUrl = `https://image.tmdb.org/t/p/w500${result.poster_path}`;
          if (!isPosterAlreadyUsed(posterUrl, item.id)) return posterUrl;
        }
      }
      return "";
    }

    async function fetchItunesPoster(item, variants) {
      const isShow = item.type === "show";
      const mediaParam = isShow ? "media=tvShow&entity=tvSeason" : "media=movie&entity=movie";

      for (const queryTitle of variants.slice(0, 2)) {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(queryTitle)}&${mediaParam}&country=US&limit=8`;
        const data = await fetchJsonWithTimeout(url, 7500);
        const results = data?.results || [];
        if (!results.length) continue;

        let bestUrl = "";
        let bestScore = 0;

        for (const r of results) {
          const rTitle = isShow ? (r.collectionName || r.artistName || "") : (r.trackName || r.collectionName || "");
          const rYear = r.releaseDate ? parseInt(String(r.releaseDate).slice(0, 4), 10) : null;
          const art = r.artworkUrl100 || r.artworkUrl60 || "";
          if (!art) continue;

          const exactTitleMatch = normalizeCompareStr(cleanTitleForSearch(rTitle)) === normalizeCompareStr(cleanTitleForSearch(item.title));
          const targetYear = parseInt(item.year, 10) || null;
          if (!exactTitleMatch || (targetYear && rYear !== targetYear)) continue;
          const score = scoreTitleMatch(rTitle, rYear, item.title, item.year);
          if (score > bestScore) {
            bestScore = score;
            bestUrl = art.replace(/\/\d+x\d+bb\./, "/600x900bb.");
          }
        }

        if (bestUrl) return bestUrl;
      }
      return "";
    }

    async function fetchTvMazePoster(item, variants) {
      for (const queryTitle of variants.slice(0, 2)) {
        const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(queryTitle)}`;
        const results = await fetchJsonWithTimeout(url, 7500);
        if (!Array.isArray(results) || !results.length) continue;

        let bestUrl = "";
        let bestScore = 0;

        for (const entry of results) {
          const show = entry?.show;
          if (!show?.image) continue;
          const imgUrl = show.image.original || show.image.medium || "";
          if (!imgUrl) continue;
          const rYear = show.premiered ? parseInt(String(show.premiered).slice(0, 4), 10) : null;
          const exactTitleMatch = normalizeCompareStr(cleanTitleForSearch(show.name || "")) === normalizeCompareStr(cleanTitleForSearch(item.title));
          const targetYear = parseInt(item.year, 10) || null;
          if (!exactTitleMatch || (targetYear && rYear !== targetYear)) continue;
          const score = scoreTitleMatch(show.name || "", rYear, item.title, item.year);
          if (score > bestScore) {
            bestScore = score;
            bestUrl = imgUrl;
          }
        }

        if (bestUrl) return bestUrl;
      }
      return "";
    }

    function isFilmOrTvPage(page) {
      const titleLower = (page.title || "").toLowerCase();
      if (
        titleLower.startsWith("list of ") ||
        titleLower.includes(" in film") ||
        titleLower.includes("(soundtrack)") ||
        titleLower.includes("(video game)") ||
        titleLower.includes("discography")
      ) {
        return false;
      }

      if (
        titleLower.endsWith("film)") ||
        titleLower.endsWith("miniseries)") ||
        titleLower.endsWith("tv series)") ||
        titleLower.endsWith("television series)")
      ) {
        return true;
      }

      const cats = (page.categories || []).map((c) => c.title.toLowerCase());
      return cats.some(
        (c) =>
          c.includes("film") ||
          c.includes("television") ||
          c.includes("miniseries") ||
          c.includes("animated") ||
          c.includes("spongebob") ||
          c.includes("family guy") ||
          c.includes("movie")
      );
    }

    function getWikipediaTitleCandidates(item, cleanTitle) {
      const isMiniseries = (item.notes || "").toLowerCase().includes("miniseries");

      if (item.type === "show") {
        return [
          `${cleanTitle} (TV series)`,
          `${cleanTitle} (American TV series)`,
          `${cleanTitle}`,
          `${cleanTitle} (film)`
        ];
      }

      if (isMiniseries) {
        return [
          `${cleanTitle} (miniseries)`,
          `${cleanTitle} (${item.year} film)`,
          `${cleanTitle} (film)`,
          `${cleanTitle}`
        ];
      }

      return [
        `${cleanTitle} (${item.year} American film)`,
        `${cleanTitle} (${item.year} film)`,
        `${cleanTitle} (film)`,
        `${cleanTitle}`
      ];
    }

    async function fetchWikipediaPoster(item, variants) {
      const cleanTitle = variants[0] || cleanTitleForSearch(item.title);
      const candidates = getWikipediaTitleCandidates(item, cleanTitle);
      const titlesParam = candidates.join("|");

      const exactEndpoint =
        `https://en.wikipedia.org/w/api.php?action=query` +
        `&titles=${encodeURIComponent(titlesParam)}` +
        `&redirects=1` +
        `&prop=pageimages|categories` +
        `&clshow=!hidden` +
        `&cllimit=max` +
        `&piprop=thumbnail` +
        `&pithumbsize=500` +
        `&pilicense=any` +
        `&format=json&origin=*`;

      const data = await fetchJsonWithTimeout(exactEndpoint, 8000);
      if (data?.query) {
        const query = data.query;
        const pages = Object.values(query.pages || {});

        const normMap = {};
        for (const n of query.normalized || []) normMap[n.from] = n.to;
        const redirMap = {};
        for (const r of query.redirects || []) redirMap[r.from] = r.to;

        const resolveName = (name) => {
          let cur = normMap[name] || name;
          const seen = new Set();
          while (redirMap[cur] && !seen.has(cur)) {
            seen.add(cur);
            cur = redirMap[cur];
          }
          return cur;
        };

        for (const candidate of candidates) {
          const finalTitle = resolveName(candidate);
          const matchedPage = pages.find(
            (p) => !p.missing && p.title === finalTitle && p.thumbnail?.source && isFilmOrTvPage(p)
          );
          if (matchedPage) {
            return matchedPage.thumbnail.source;
          }
        }
      }

      const searchTerm =
        item.type === "show"
          ? `intitle:"${cleanTitle}" television series`
          : `intitle:"${cleanTitle}" ${item.year} film`;

      const searchEndpoint =
        `https://en.wikipedia.org/w/api.php?action=query` +
        `&generator=search` +
        `&gsrsearch=${encodeURIComponent(searchTerm)}` +
        `&gsrlimit=5` +
        `&prop=pageimages|categories` +
        `&clshow=!hidden` +
        `&cllimit=max` +
        `&piprop=thumbnail` +
        `&pithumbsize=500` +
        `&pilicense=any` +
        `&format=json&origin=*`;

      const sData = await fetchJsonWithTimeout(searchEndpoint, 8000);
      if (sData?.query?.pages) {
        const pages = Object.values(sData.query.pages).sort((a, b) => a.index - b.index);
        for (const page of pages) {
          if (page.thumbnail?.source && isFilmOrTvPage(page)) {
            return page.thumbnail.source;
          }
        }
      }

      return "";
    }

    async function fetchBestPoster(item) {
      const variants = getSearchTitleVariants(item.title);
      const isMiniseries = (item.notes || "").toLowerCase().includes("miniseries");

      // TMDB is the preferred source because it has dedicated movie and TV artwork records.
      const tmdbUrl = await fetchTmdbPoster(item, variants);
      if (tmdbUrl && !isPosterAlreadyUsed(tmdbUrl, item.id)) return tmdbUrl;

      // Keep the existing providers as fallbacks for titles TMDB cannot confidently match.
      if (item.type === "show" || isMiniseries) {
        const tvMazeUrl = await fetchTvMazePoster(item, variants);
        if (tvMazeUrl && !isPosterAlreadyUsed(tvMazeUrl, item.id)) return tvMazeUrl;

        const itunesTvUrl = await fetchItunesPoster(item, variants);
        if (itunesTvUrl && !isPosterAlreadyUsed(itunesTvUrl, item.id)) return itunesTvUrl;

        const wikiTvUrl = await fetchWikipediaPoster(item, variants);
        if (wikiTvUrl && !isPosterAlreadyUsed(wikiTvUrl, item.id)) return wikiTvUrl;
        return "";
      }

      const itunesMovieUrl = await fetchItunesPoster(item, variants);
      if (itunesMovieUrl && !isPosterAlreadyUsed(itunesMovieUrl, item.id)) return itunesMovieUrl;

      const wikiMovieUrl = await fetchWikipediaPoster(item, variants);
      if (wikiMovieUrl && !isPosterAlreadyUsed(wikiMovieUrl, item.id)) return wikiMovieUrl;
      return "";
    }

    const DESCRIPTION_CACHE_KEY = "cinevault_descriptions_v1";
    let descriptionCache = {};
    try { descriptionCache = JSON.parse(localStorage.getItem(DESCRIPTION_CACHE_KEY) || "{}"); } catch (e) { descriptionCache = {}; }

    async function fetchTmdbDescription(item) {
      if (!tmdbApiKey) return "";
      const params = new URLSearchParams({
        api_key: tmdbApiKey,
        query: cleanTitleForSearch(item.title),
        include_adult: "false",
        language: "en-US",
        page: "1"
      });
      if (item.year) params.set("year", String(item.year));
      const data = await fetchJsonWithTimeout(`https://api.themoviedb.org/3/search/movie?${params.toString()}`, 9000);
      if (!data) return null;
      const results = Array.isArray(data?.results) ? data.results : [];
      const targetYear = parseInt(item.year, 10) || null;
      const best = results
        .map((result) => {
          const title = result.title || result.original_title || "";
          const date = result.release_date || "";
          const year = date ? parseInt(date.slice(0, 4), 10) : null;
          const similarity = tmdbTitleSimilarity(title, item.title);
          const yearOkay = !targetYear || !year || Math.abs(year - targetYear) <= 2;
          return { result, similarity, yearOkay, year };
        })
        .filter((match) => match.result.overview && match.similarity >= 0.82 && match.yearOkay)
        .sort((a, b) => (b.similarity - a.similarity) || (targetYear ? Math.abs((a.year || targetYear) - targetYear) - Math.abs((b.year || targetYear) - targetYear) : 0));
      return best[0]?.result?.overview?.trim() || "";
    }

    async function hydrateMissingDescriptions() {
      const pending = library.filter((item) => item.type !== "show" && !item.description && !Object.prototype.hasOwnProperty.call(descriptionCache, item.id));
      if (!pending.length) return;
      let completed = 0;
      const batchSize = 4;
      for (let i = 0; i < pending.length; i += batchSize) {
        const batch = pending.slice(i, i + batchSize);
        await Promise.all(batch.map(async (item) => {
          const description = await fetchTmdbDescription(item);
          if (description) {
            item.description = description;
            descriptionCache[item.id] = description;
            const customRec = customItems.find((entry) => entry.id === item.id);
            if (customRec) customRec.description = description;
            const saved = userState[item.id] || {};
            if (!saved.customDescription) {
              userState[item.id] = { ...saved, customDescription: description };
            }
          } else if (description === "") {
            // Cache confirmed no-match results; transient network/API failures return null and retry later.
            descriptionCache[item.id] = "";
          }
          completed++;
        }));
        try {
          localStorage.setItem(DESCRIPTION_CACHE_KEY, JSON.stringify(descriptionCache));
          localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(userState));
          saveCustomItems();
        } catch (e) {}
        if (completed % 20 === 0 || completed === pending.length) {
          renderCatalog();
          if (spotlightItem) renderSpotlight();
        }
      }
      const filled = pending.filter((item) => Boolean(item.description)).length;
      if (filled) showToast(`Added descriptions to ${filled} movie${filled === 1 ? "" : "s"}.`);
    }

    async function hydrateAllPosters(forceRefresh = false) {
      if (isHydratingPosters) {
        showToast("Poster sync is already running...");
        return;
      }

      const statusDot = document.getElementById("statusDot");
      const statusText = document.getElementById("statusText");
      statusDot.classList.remove("done", "error");

      if (forceRefresh) {
        posterCache = {};
        savePosterCache();
        library.forEach((m) => {
          if (!userState[m.id]?.customPoster) {
            m.poster = "";
          }
        });
        renderCatalog();
        renderSpotlight();
      }

      // Keep the first occurrence of an artwork file and re-fetch later duplicates.
      const seenPosterIdentities = new Set();
      let removedDuplicatePoster = false;
      for (const item of library) {
        if (!item.poster) continue;
        const identity = posterIdentity(item.poster);
        if (!identity) continue;
        if (seenPosterIdentities.has(identity) && !userState[item.id]?.customPoster) {
          item.poster = "";
          delete posterCache[item.id];
          removedDuplicatePoster = true;
        } else {
          seenPosterIdentities.add(identity);
        }
      }
      if (removedDuplicatePoster) savePosterCache();

      const alreadyReady = library.filter((m) => Boolean(m.poster)).length;
      if (alreadyReady === library.length) {
        updateLibraryStatusCapsule();
        updatePosterStatsUI();
        return;
      }

      // Shows: use Google Drive thumbnails only (TMDB CDN is often blocked on school networks).
      let driveFilled = 0;
      for (const m of library) {
        if (m.type !== "show") continue;
        if (userState[m.id]?.customPoster) continue;
        const drivePoster = drivePosterFromShow(m);
        if (drivePoster) {
          if (!m.poster || isTmdbPosterUrl(m.poster)) {
            m.poster = drivePoster;
            posterCache[m.id] = drivePoster;
            driveFilled++;
          }
        } else if (isTmdbPosterUrl(m.poster)) {
          m.poster = "";
        }
      }
      if (driveFilled) savePosterCache();

      isHydratingPosters = true;
      const pending = library.filter((m) => !m.poster && m.type !== "show");
      let processed = 0;
      const batchSize = 4;

      statusText.textContent = `Updating library ${library.filter((m) => Boolean(m.poster)).length}/${library.length}...`;

      try {
        for (let i = 0; i < pending.length; i += batchSize) {
          const batch = pending.slice(i, i + batchSize);
          await Promise.all(
            batch.map(async (item) => {
              const url = await fetchBestPoster(item);
              if (url && !isPosterAlreadyUsed(url, item.id)) {
                item.poster = url;
                posterCache[item.id] = url;
                updateCardPosterDOM(item.id, url);
                if (spotlightItem && spotlightItem.id === item.id) {
                  renderSpotlight();
                } else if (!heroLocked && spotlightItem && !spotlightItem.poster && item.description) {
                  spotlightItem = item;
                  renderSpotlight();
                }
              }
              processed++;
              const readyNow = library.filter((m) => Boolean(m.poster)).length;
              statusText.textContent = `Updating ${readyNow}/${library.length}...`;
            })
          );
          savePosterCache();
          updatePosterStatsUI();
          await new Promise((r) => setTimeout(r, 180));
        }
      } finally {
        isHydratingPosters = false;
      }

      const matchedCount = library.filter((m) => Boolean(m.poster)).length;
      const unmatchedCount = library.length - matchedCount;
      updateLibraryStatusCapsule();
      updatePosterStatsUI();
      showToast(unmatchedCount
        ? `Library updated: ${countCompleteTitles()} complete; ${unmatchedCount} still missing artwork.`
        : `Library ready: ${countCompleteTitles()} movies.`);
    }

    function retryMissingPosters() {
      hydrateAllPosters(false);
    }

    async function refreshAllDescriptions() {
  const builtInIds = new Set(RAW_MOVIES.map(item => item.id));

  // Refresh descriptions for built-in movies, not shows or user-added titles.
  const pending = library.filter(item =>
    item.type !== "show" &&
    builtInIds.has(item.id)
  );

  let updated = 0;
  let failed = 0;

  const batchSize = 4;

  for (let i = 0; i < pending.length; i += batchSize) {
    const batch = pending.slice(i, i + batchSize);

    await Promise.all(batch.map(async item => {
      try {
        const description = await fetchTmdbDescription(item);

        if (description) {
          item.description = description;
          descriptionCache[item.id] = description;

          const saved = userState[item.id] || {};
          userState[item.id] = {
            ...saved,
            customDescription: description
          };

          const customRec = customItems.find(entry => entry.id === item.id);
          if (customRec) customRec.description = description;

          updated++;
        } else {
          failed++;
        }
      } catch (error) {
        failed++;
      }
    }));

    // Save progress after each batch.
    try {
      localStorage.setItem(
        DESCRIPTION_CACHE_KEY,
        JSON.stringify(descriptionCache)
      );

      localStorage.setItem(
        STATE_CACHE_KEY,
        JSON.stringify(userState)
      );

      saveCustomItems();
    } catch (error) {}

    renderCatalog();

    if (spotlightItem) {
      renderSpotlight();
    }
  }

  return { updated, failed };
}


async function refreshAllPosters() {
  const button = document.querySelector(
    'button[onclick*="refreshAllPosters()"]'
  );

  const originalLabel = button?.querySelector("span:first-child")?.textContent;

  if (button) {
    button.disabled = true;

    const label = button.querySelector("span:first-child");
    if (label) label.textContent = "Refreshing Posters & Descriptions...";
  }

  try {
    // First refresh all posters.
    await hydrateAllPosters(true);

    // Then refresh movie descriptions.
    const results = await refreshAllDescriptions();

    showToast(
      `Refresh complete! Updated ${results.updated} descriptions. ${results.failed} could not be matched.`
    );

  } catch (error) {
    console.error("Artwork refresh error:", error);
    showToast("Something went wrong while refreshing artwork.");

  } finally {
    if (button) {
      button.disabled = false;

      const label = button.querySelector("span:first-child");
      if (label && originalLabel) {
        label.textContent = originalLabel;
      }
    }
  }
}

    function updateCardPosterDOM(id, url) {
      document.querySelectorAll(`[data-poster-img="${id}"]`).forEach((img) => {
        img.src = url;
        img.style.display = "block";
      });
      document.querySelectorAll(`[data-poster-fb="${id}"]`).forEach((fb) => {
        fb.style.display = "none";
      });
      document.querySelectorAll(`[data-no-poster-badge="${id}"]`).forEach((b) => {
        b.style.display = "none";
      });
    }

    function updatePosterStatsUI() {
      const withPoster = library.filter((m) => Boolean(m.poster)).length;
      const missingPoster = library.length - withPoster;
      const hasOpt = document.getElementById("hasPosterOption");
      const missOpt = document.getElementById("missingPosterOption");
      if (hasOpt) hasOpt.textContent = `✓ Has Poster (${withPoster})`;
      if (missOpt) missOpt.textContent = `⚠ Missing Poster (${missingPoster})`;
    }

    function filterToMissingPosters() {
      if (!requireAdmin("filter missing posters")) return;
      document.getElementById("posterFilter").value = "missing-poster";
      setViewMode("grid");
    }

    function renderGenres() {
      const genres = ["All", ...Array.from(new Set(library.map((m) => m.genre))).sort()];
      if (!genres.includes(selectedGenre)) selectedGenre = "All";
      const bar = document.getElementById("genreBar");
      bar.innerHTML = genres
        .map(
          (g) =>
            `<button class="genre-chip ${g === selectedGenre ? "active" : ""}" onclick="setGenre('${g}')">${g}</button>`
        )
        .join("");
    }

    function setGenre(genre) {
      selectedGenre = genre;
      renderGenres();
      if (genre !== "All") {
        setViewMode("grid");
      } else if (!hasActiveFilters() && activeNavTab === "home") {
        setViewMode("rows");
      } else {
        renderCatalog();
      }
    }

    // --- Featured Title Selection (always drawn from the real library) ---
    function pickFeatured(excludeId) {
      const pool = getVisibleLibrary();
      const tiers = [
        pool.filter((m) => m.poster && m.description && m.status !== "watched" && linkHealth[m.id] !== "flagged"),
        pool.filter((m) => m.poster && m.status !== "watched"),
        pool.filter((m) => m.poster),
        pool
      ];
      // Use the best available tier, but cycle through every eligible title before repeating.
      for (const tier of tiers) {
        let candidates = tier.filter((m) => m.id !== excludeId && !featuredSeenIds.has(m.id));
        if (!candidates.length) continue;
        const chosen = candidates[Math.floor(Math.random() * candidates.length)];
        featuredSeenIds.add(chosen.id);
        return chosen;
      }
      // All eligible titles have appeared. Start a fresh cycle, keeping the current title excluded.
      featuredSeenIds.clear();
      for (const tier of tiers) {
        const candidates = tier.filter((m) => m.id !== excludeId);
        if (candidates.length) {
          const chosen = candidates[Math.floor(Math.random() * candidates.length)];
          featuredSeenIds.add(chosen.id);
          return chosen;
        }
      }
      return library[0] || null;
    }

    let heroSwapTimer = null;
    let heroAutoShuffleTimer = null;

    function startFeaturedAutoShuffle() {
      if (heroAutoShuffleTimer) clearInterval(heroAutoShuffleTimer);
      // Rotate automatically every 45 seconds; manual Discover Another still works immediately.
      heroAutoShuffleTimer = setInterval(() => {
        if (document.hidden || !library.length) return;
        const playerOpen = document.getElementById("playerBackdrop")?.classList.contains("open");
        const modalOpen = document.getElementById("modalBackdrop")?.classList.contains("open");
        if (playerOpen || modalOpen) return;
        shuffleSpotlight();
      }, 45000);
    }

    function shuffleSpotlight() {
      if (!library.length) return;
      heroLocked = true;
      const el = document.getElementById("spotlight");

      // Rotate the featured title without changing the current page, tab, filters, or scroll position.
      if (viewMode !== "rows" || activeNavTab !== "home") {
        spotlightItem = pickFeatured(spotlightItem && spotlightItem.id);
        renderSpotlight();
        return;
      }

      clearTimeout(heroSwapTimer);
      el.classList.add("is-leaving");
      heroSwapTimer = setTimeout(() => {
        spotlightItem = pickFeatured(spotlightItem && spotlightItem.id);
        renderSpotlight();
        el.classList.remove("is-leaving");
      }, 240);
    }

    function renderSpotlight() {
      const el = document.getElementById("spotlight");
      if (!spotlightItem) {
        el.style.display = "none";
        el.innerHTML = "";
        return;
      }
      el.style.display = "";

      const m = spotlightItem;
      const isFlagged = linkHealth[m.id] === "flagged";
      const hasPoster = Boolean(m.poster);
      const safePosterCss = hasPoster ? m.poster.replace(/'/g, "%27").replace(/"/g, "%22") : "";
      const isNewHero = el.dataset.heroId !== m.id;

      const metaBits = [
        `<span>${escapeHtml(String(m.year))}</span>`,
        m.genre ? `<span class="cv-sep">•</span><span>${escapeHtml(m.genre)}</span>` : "",
        m.quality ? `<span class="cv-chip">${escapeHtml(m.quality)}</span>` : "",
        `<span class="cv-sep">•</span><span>${m.type === "show" ? "Series & Specials" : "Feature Film"}</span>`,
        m.notes ? `<span class="cv-sep">•</span><span>${escapeHtml(m.notes)}</span>` : ""
      ].join("");

      el.innerHTML = `
        <div class="cv-hero-bg ${hasPoster ? "" : "no-art"}" ${hasPoster ? `style="background-image: url('${safePosterCss}')"` : ""}></div>
        ${hasPoster ? `<img class="cv-hero-poster" src="${escapeHtml(m.poster)}" alt="" draggable="false" onerror="this.style.display='none'" />` : ""}
        <div class="cv-hero-shade-left"></div>
        <div class="cv-hero-shade-top"></div>
        <div class="cv-hero-shade-bottom"></div>

        <div class="cv-hero-content">
          <div class="cv-hero-eyebrow">
            <span>Featured in Your Vault</span>
            ${isFlagged ? `<span class="cv-hero-flag">⚠ Flagged Link</span>` : ""}
          </div>
          <h2 class="cv-hero-title">${escapeHtml(m.title)}</h2>
          <div class="cv-hero-meta">${metaBits}</div>
          ${m.description ? `<p class="cv-hero-desc">${escapeHtml(m.description)}</p>` : ""}
          <div class="cv-hero-actions">
            <button class="cv-btn cv-btn-play" onclick="watchInSite('${m.id}')">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>
              ${m.status === "watching" ? "Resume" : "Play"}
            </button>
            <button class="cv-btn cv-btn-glass" onclick="openModal('${m.id}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><line x1="12" y1="11" x2="12" y2="16.5"/><circle cx="12" cy="7.7" r="0.7" fill="currentColor" stroke="none"/></svg>
              More Info
            </button>
            <button class="cv-btn cv-btn-glass cv-btn-discover" onclick="shuffleSpotlight()" title="Discover another featured title" aria-label="Discover another featured title">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
              <span class="label">Discover Another</span>
            </button>
          </div>
        </div>
      `;

      // Only choreograph the entrance when the featured title actually changes
      // (not when artwork simply finishes loading for the same title).
      el.classList.remove("is-entering");
      if (isNewHero) {
        void el.offsetWidth;
        el.classList.add("is-entering");
      }
      el.dataset.heroId = m.id;
    }

    // --- Viewing helpers (only real data is ever surfaced) ---
    function clearProgressFields(stateObj) {
      if (!stateObj) return;
      delete stateObj.progress;
      delete stateObj.progressTime;
      delete stateObj.progressSeconds;
      delete stateObj.lastPlayed;
    }

    function parseProgressTime(raw) {
      if (raw === undefined || raw === null) return null;
      let s = String(raw).trim().toLowerCase();
      if (!s) return null;
      const hmsMatch = s.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/i);
      if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3]) && /[hms]/.test(s)) {
        const total = parseInt(hmsMatch[1] || "0", 10) * 3600 + parseInt(hmsMatch[2] || "0", 10) * 60 + parseInt(hmsMatch[3] || "0", 10);
        if (total <= 0) return null;
        return { seconds: total, label: formatProgressSeconds(total) };
      }
      if (s.includes(":")) {
        const parts = s.split(":").map((p) => p.trim());
        if (parts.some((p) => p === "" || !/^\d+$/.test(p))) return null;
        const nums = parts.map((p) => parseInt(p, 10));
        let total = 0;
        if (nums.length === 3) total = nums[0] * 3600 + nums[1] * 60 + nums[2];
        else if (nums.length === 2) total = nums[0] * 60 + nums[1];
        else if (nums.length === 1) total = nums[0] * 60;
        else return null;
        if (!isFinite(total) || total <= 0) return null;
        return { seconds: total, label: formatProgressSeconds(total) };
      }
      if (/^\d+(\.\d+)?$/.test(s)) {
        const total = Math.round(parseFloat(s) * 60);
        if (!isFinite(total) || total <= 0) return null;
        return { seconds: total, label: formatProgressSeconds(total) };
      }
      return null;
    }

    function formatProgressSeconds(totalSeconds) {
      const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const sec = s % 60;
      if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
      return `${m}:${String(sec).padStart(2, "0")}`;
    }

    function getProgressTimeLabel(idOrItem) {
      const id = typeof idOrItem === "string" ? idOrItem : idOrItem && idOrItem.id;
      if (!id) return null;
      const saved = userState[id] || {};
      if (saved.progressTime) return String(saved.progressTime);
      if (typeof saved.progressSeconds === "number" && saved.progressSeconds > 0) return formatProgressSeconds(saved.progressSeconds);
      return null;
    }

    function persistProgressTime(id, parsed) {
      if (!id || !parsed) return;
      const m = library.find((item) => item.id === id);
      if (m && (m.status === "unwatched" || m.status === "watched")) m.status = "watching";
      userState[id] = {
        ...(userState[id] || {}),
        status: m ? m.status : "watching",
        progressTime: parsed.label,
        progressSeconds: parsed.seconds,
        lastPlayed: Date.now()
      };
      delete userState[id].progress;
      saveUserState();
    }

    function syncPlayerProgressUI(id) {
      const input = document.getElementById("playerProgressInput");
      const savedEl = document.getElementById("playerProgressSaved");
      const label = getProgressTimeLabel(id);
      if (input) input.value = label || "";
      if (savedEl) savedEl.textContent = label ? `Saved: ${label}` : "";
    }

    function savePlayerProgressTime() {
      if (!activePlayerItemId) return;
      const input = document.getElementById("playerProgressInput");
      if (!input) return;
      const parsed = parseProgressTime(input.value);
      if (!parsed) {
        showToast("Enter a time like 1:23:45, 45:30, or 90 (minutes).");
        input.focus();
        return;
      }
      persistProgressTime(activePlayerItemId, parsed);
      input.value = parsed.label;
      syncPlayerProgressUI(activePlayerItemId);
      renderCatalog();
      showToast(`Saved resume point at ${parsed.label}`);
    }

    function clearPlayerProgressTime() {
      if (!activePlayerItemId) return;
      const saved = userState[activePlayerItemId] || {};
      delete saved.progress;
      delete saved.progressTime;
      delete saved.progressSeconds;
      userState[activePlayerItemId] = saved;
      saveUserState();
      const input = document.getElementById("playerProgressInput");
      if (input) input.value = "";
      syncPlayerProgressUI(activePlayerItemId);
      renderCatalog();
      showToast("Cleared saved resume time");
    }

    function getProgressPct(m) {
      const saved = userState[m.id] && userState[m.id].progress;
      const raw = saved !== undefined && saved !== null && saved !== "" ? saved : m.progress;
      if (raw === undefined || raw === null || raw === "") return null;
      const n = Number(raw);
      if (!isFinite(n) || n <= 0) return null;
      const pct = n <= 1 ? n * 100 : n;
      if (pct >= 100) return null;
      return Math.round(pct);
    }

    function getLastPlayed(id) {
      const t = userState[id] && userState[id].lastPlayed;
      return typeof t === "number" && isFinite(t) ? t : 0;
    }

    function markPlayed(id) {
      userState[id] = { ...(userState[id] || {}), lastPlayed: Date.now() };
      saveUserState();
    }

    function markContinueFinished(id) {
      const item = library.find((entry) => entry.id === id);
      if (!item) return;
      item.status = "watched";
      const saved = { ...(userState[id] || {}), status: "watched" };
      clearProgressFields(saved);
      userState[id] = saved;
      saveUserState();
      renderCatalog();
      showToast(`${item.title} marked as finished`);
    }

    function clearContinueWatching(id) {
      const item = library.find((entry) => entry.id === id);
      if (!item) return;
      item.status = "unwatched";
      const saved = { ...(userState[id] || {}) };
      saved.status = "unwatched";
      clearProgressFields(saved);
      userState[id] = saved;
      saveUserState();
      renderCatalog();
      showToast(`Removed ${item.title} from Continue Watching`);
    }

    function timeAgo(ts) {
      const secs = Math.max(0, (Date.now() - ts) / 1000);
      const mins = Math.floor(secs / 60);
      if (mins < 2) return "just now";
      if (mins < 60) return `${mins}m ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs}h ago`;
      const days = Math.floor(hrs / 24);
      if (days === 1) return "yesterday";
      if (days < 14) return `${days}d ago`;
      const weeks = Math.floor(days / 7);
      if (weeks < 9) return `${weeks}w ago`;
      return new Date(ts).toLocaleDateString(undefined, { month: "short", year: "numeric" });
    }

    function idNumber(id) {
      const m = String(id).match(/(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    }

    // Stable per-session random rank so "Ready for Your Next Watch" feels fresh on each visit
    const sessionShuffleRank = new Map();
    function sessionRank(id) {
      if (!sessionShuffleRank.has(id)) sessionShuffleRank.set(id, Math.random());
      return sessionShuffleRank.get(id);
    }

    const ICON_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>`;
    const ICON_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

    // --- Shared Card Renderer (used in Shelves & Full Grid) ---
    function buildPosterCardHtml(m, opts = {}) {
      const hasPoster = Boolean(m.poster);
      const isFlagged = linkHealth[m.id] === "flagged";
      const isWatched = m.status === "watched";
      const pct = opts.variant === "resume" ? getProgressPct(m) : null;
      const rating = String(m.rating || "").trim();
      const caption = opts.caption !== undefined
        ? [opts.caption, rating].filter(Boolean).join(" • ")
        : [m.year, m.genre, rating].filter(Boolean).join(" • ");
      const safeTitle = escapeHtml(m.title);
      const resumeClearButton = opts.variant === "resume"
        ? `<div class="cv-resume-actions"><button class="cv-resume-clear" onclick="event.stopPropagation(); markContinueFinished('${m.id}')" aria-label="Mark ${safeTitle} as finished">Mark finished</button><button class="cv-resume-clear" onclick="event.stopPropagation(); clearContinueWatching('${m.id}')" aria-label="Remove ${safeTitle} from Continue Watching">Remove</button></div>`
        : "";

      return `
        <article class="nf-card cv-card ${opts.variant ? `cv-card--${opts.variant}` : ""} ${isFlagged ? "is-flagged" : ""}">
          <div class="poster-wrap" role="button" tabindex="0" onclick="openModal('${m.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openModal('${m.id}')}" title="${safeTitle}" aria-label="${safeTitle} — details">
            <img
              data-poster-img="${m.id}"
              src="${escapeHtml(m.poster)}"
              alt="${safeTitle}"
              loading="lazy"
              draggable="false"
              style="display:${hasPoster ? "block" : "none"}"
              onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';"
            />
            <div class="poster-fallback" data-poster-fb="${m.id}" style="display:${hasPoster ? "none" : "flex"}">
              <span>${safeTitle}</span>
              <small>${[m.year, m.genre, rating].filter(Boolean).map((value) => escapeHtml(value)).join(" • ")}</small>
            </div>

            ${isWatched ? `<span class="cv-badge-watched" title="Watched">${ICON_CHECK}</span>` : ""}
            ${isFlagged ? `<div class="cv-badge-flag">⚠ Broken Link</div>` : ""}
            ${pct !== null ? `<div class="cv-progress" title="${pct}% watched"><i style="width:${pct}%"></i></div>` : ""}

            <div class="cv-card-overlay">
              <button class="cv-play-btn" onclick="event.stopPropagation(); watchInSite('${m.id}')" aria-label="${m.status === "watching" ? "Resume" : "Play"} ${safeTitle}" title="${m.status === "watching" ? "Resume" : "Play"}">${ICON_PLAY}</button>
              <button class="cv-check-btn ${isWatched ? "is-on" : ""}" onclick="quickToggleWatched('${m.id}', event)" aria-label="${isWatched ? "Mark unwatched" : "Mark watched"}" title="${isWatched ? "Mark Unwatched" : "Mark Watched"}">${ICON_CHECK}</button>
              <div class="cv-overlay-title">${safeTitle}</div>
              <div class="cv-overlay-sub">${[m.year, m.genre, m.quality, rating].filter(Boolean).map((value) => escapeHtml(value)).join(" • ")}</div>
            </div>
          </div>
          <div class="cv-card-caption">
            <div class="cv-card-title" onclick="openModal('${m.id}')" title="${safeTitle}">${safeTitle}</div>
            <div class="cv-card-sub">${caption ? escapeHtml(caption) : "&nbsp;"}</div>
            ${resumeClearButton}
          </div>
        </article>
      `;
    }

    function scrollSwimlane(rowId, direction) {
      const track = document.getElementById(rowId);
      if (!track) return;
      const distance = Math.max(420, track.clientWidth * 0.82);
      track.scrollBy({ left: direction * distance, behavior: "smooth" });
    }

    // Prefer titles that already have artwork, then newest release first
    function byArtworkThenYear(a, b) {
      const pa = a.poster ? 1 : 0;
      const pb = b.poster ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return (b.year || 0) - (a.year || 0);
    }

    const FRANCHISE_KEYWORDS = [
      "john wick", "transformers", "twilight", "despicable me", "minions",
      "shrek", "spongebob", "ocean's", "fear street", "back to the future",
      "ant-man", "spider-man", "mummy", "ghostbusters", "halloween", "deadpool", "toy story", "hobbit"
    ];
    const GENERIC_NOTES = /^(tv special|full drive series folder|chapter|season|miniseries|tv miniseries|ova|anime|\d{4} miniseries)/i;

    const STOP_WORDS = new Set([
      "the", "and", "for", "with", "from", "into", "that", "this", "movie",
      "part", "vol", "volume", "edition", "extended", "directors", "cut", "eng", "dub"
    ]);

    function extractKeywords(text) {
      return normalizeCompareStr(text)
        .split(" ")
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
    }

    function getBaseFranchiseName(title) {
      return normalizeCompareStr(cleanTitleForSearch(title))
        .replace(/\b(?:part\s*)?(?:1|2|3|4|5|6|7|8|9|10|i|ii|iii|iv|v)\b$/g, "")
        .trim();
    }

    function getTop10Items() {
      return getVisibleLibrary()
        .filter((m) => m.type !== "show" && linkHealth[m.id] !== "flagged")
        .map((m) => {
          let score = 0;
          if (userState[m.id]?.watchlist) score += 25;
          if (m.status === "watched") score += 10;
          if (m.poster) score += 15;
          if (m.description) score += 10;
          if (m.quality === "4K" || m.quality === "1080p") score += 5;
          score += Math.min(20, Math.max(0, ((m.year || 2000) - 1990) * 0.5));
          return { item: m, score };
        })
        .sort((a, b) => b.score - a.score || (b.item.year || 0) - (a.item.year || 0))
        .slice(0, 10)
        .map((entry) => entry.item);
    }

    function getPersonalizedNextWatch() {
      const heroId = spotlightItem ? spotlightItem.id : null;
      const visible = getVisibleLibrary();
      const history = visible.filter(
        (m) =>
          m.status === "watched" ||
          m.status === "watching" ||
          Boolean(userState[m.id]?.watchlist)
      );

      const genreWeights = {};
      const keywordWeights = {};
      const watchedFranchises = new Set();
      let yearSum = 0;
      let yearCount = 0;

      for (const item of history) {
        const weight =
          item.status === "watched" ? 3 : item.status === "watching" ? 2.5 : 2;

        if (item.genre && item.genre !== "Uncategorized") {
          genreWeights[item.genre] = (genreWeights[item.genre] || 0) + weight;
        }

        const baseName = getBaseFranchiseName(item.title);
        if (baseName.length >= 4) watchedFranchises.add(baseName);

        const tokens = extractKeywords(`${item.title} ${item.notes || ""} ${item.description || ""}`);
        for (const tok of new Set(tokens)) {
          keywordWeights[tok] = (keywordWeights[tok] || 0) + weight * 0.4;
        }

        if (item.year) {
          yearSum += item.year * weight;
          yearCount += weight;
        }
      }

      const avgPreferredYear = yearCount ? yearSum / yearCount : null;

      return visible
        .filter(
          (m) =>
            m.status === "unwatched" &&
            m.id !== heroId &&
            linkHealth[m.id] !== "flagged"
        )
        .map((m) => {
          let score = 0;

          if (m.genre && genreWeights[m.genre]) {
            score += genreWeights[m.genre] * 4;
          }

          const candidateBase = getBaseFranchiseName(m.title);
          if (candidateBase && watchedFranchises.has(candidateBase)) {
            score += 35;
          }

          const candidateTokens = new Set(
            extractKeywords(`${m.title} ${m.notes || ""} ${m.description || ""}`)
          );
          for (const tok of candidateTokens) {
            if (keywordWeights[tok]) score += Math.min(8, keywordWeights[tok]);
          }

          if (avgPreferredYear && m.year) {
            const yearDiff = Math.abs(m.year - avgPreferredYear);
            score += Math.max(0, 6 - yearDiff * 0.3);
          }

          if (m.poster) score += 6;
          score += sessionRank(m.id) * 4;

          return { item: m, score };
        })
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.item);
    }

    function buildCuratedSwimlanes() {
      const lanes = [];
      const visible = getVisibleLibrary();

      // 1. Continue Watching — started but not finished, most recently played first
      const watchingList = visible
        .filter((m) => m.status === "watching")
        .sort((a, b) => getLastPlayed(b.id) - getLastPlayed(a.id));
      if (watchingList.length) {
        lanes.push({
          id: "lane-continue",
          title: "Continue Watching",
          subtitle: "Pick up right where you left off",
          variant: "resume",
          items: watchingList,
          limit: 24,
          caption: (m) => {
            const timeLabel = getProgressTimeLabel(m);
            if (timeLabel) return `Resume • left at ${timeLabel}`;
            const pct = getProgressPct(m);
            const played = getLastPlayed(m.id);
            if (pct !== null) return `Resume • ${pct}% watched`;
            return played ? `Resume • ${timeAgo(played)}` : "Resume • In progress";
          },
          onExplore: () => {
            document.getElementById("statusFilter").value = "watching";
            setViewMode("grid");
          }
        });
      }

      // 2. My List — titles the user has explicitly saved for later.
      const myListItems = visible
        .filter((m) => Boolean(userState[m.id]?.watchlist))
        .sort((a, b) => (userState[b.id]?.watchlistAt || 0) - (userState[a.id]?.watchlistAt || 0));
      if (myListItems.length) {
        lanes.push({
          id: "lane-my-list",
          title: "My List",
          subtitle: "Saved for a future movie night",
          items: myListItems,
          limit: 30
        });
      }

      // 3. Ready for Your Next Watch — personalized from watched, watching & watchlist history
      const hasHistory = visible.some(
        (m) => m.status === "watched" || m.status === "watching" || Boolean(userState[m.id]?.watchlist)
      );
      const unwatched = getPersonalizedNextWatch();
      if (unwatched.length) {
        lanes.push({
          id: "lane-next",
          title: "Ready for Your Next Watch",
          subtitle: hasHistory
            ? "Picked based on movies you've watched & saved"
            : "Unwatched picks waiting in your vault",
          items: unwatched,
          limit: 24,
          onExplore: () => {
            document.getElementById("statusFilter").value = "unwatched";
            setViewMode("grid");
          }
        });
      }

      // 4. Top 10 in Your Vault
      const top10Items = getTop10Items();
      if (top10Items.length) {
        lanes.push({
          id: "lane-top10",
          title: "Top 10 in Your Vault",
          subtitle: "The top picks across your vault",
          ranked: true,
          items: top10Items
        });
      }

      // 5. Recently Added — newest first (added date when known, otherwise vault order)
      const recentlyAdded = [...visible].sort((a, b) => {
        const ta = a.addedAt || 0;
        const tb = b.addedAt || 0;
        if (ta !== tb) return tb - ta;
        return idNumber(b.id) - idNumber(a.id);
      });
      if (recentlyAdded.length) {
        lanes.push({
          id: "lane-recent",
          title: "Recently Added",
          subtitle: "The newest arrivals in your vault",
          items: recentlyAdded,
          limit: 24,
          caption: (m) => (m.addedAt ? `Added ${timeAgo(m.addedAt)}` : `${m.year || ""}`.trim())
        });
      }

      // 5. Genre collections
      const genreShelf = (id, title, subtitle, genres, exploreGenre) => {
        const items = visible.filter((m) => genres.includes(m.genre)).sort(byArtworkThenYear);
        if (!items.length) return;
        lanes.push({ id, title, subtitle, items, limit: 30, onExplore: () => setGenre(exploreGenre) });
      };

      genreShelf("lane-action", "Action & Adventure", "Big stakes, bigger set pieces", ["Action", "Adventure"], "Action");
      genreShelf("lane-scifi", "Science Fiction & Fantasy", "Other worlds, impossible ideas", ["Sci-Fi", "Fantasy"], "Sci-Fi");
      genreShelf("lane-animation", "Animation", "Animated favorites for every age", ["Animation"], "Animation");
      genreShelf("lane-horror", "Horror & Thriller", "Best watched with the lights down", ["Horror", "Thriller"], "Horror");
      genreShelf("lane-comedy-drama", "Comedy & Drama", "Laughs, heart and everything between", ["Comedy", "Drama", "Romance", "Documentary"], "Comedy");

      // 6. Popular Franchises — keyword matches plus any collection with 2+ titles
      const notesCount = {};
      library.forEach((m) => {
        const n = (m.notes || "").trim();
        if (n) notesCount[n] = (notesCount[n] || 0) + 1;
      });
      const franchiseKey = (m) => {
        const hay = `${m.title} ${m.notes || ""}`.toLowerCase();
        const kw = FRANCHISE_KEYWORDS.find((k) => hay.includes(k));
        if (kw) return kw;
        const n = (m.notes || "").trim();
        if (n && notesCount[n] >= 2 && !GENERIC_NOTES.test(n)) return n.toLowerCase();
        return null;
      };
      const franchiseItems = library
        .map((m) => ({ m, key: franchiseKey(m) }))
        .filter((x) => x.key)
        .sort((a, b) => (a.key === b.key ? (a.m.year || 0) - (b.m.year || 0) : a.key.localeCompare(b.key)))
        .map((x) => x.m);
      if (franchiseItems.length) {
        lanes.push({
          id: "lane-franchises",
          title: "Popular Franchises",
          subtitle: "Sagas and series made for a marathon",
          items: franchiseItems,
          limit: 36
        });
      }

      // 7. TV Shows
      const showItems = visible.filter((m) => m.type === "show").sort(byArtworkThenYear);
      if (showItems.length) {
        lanes.push({
          id: "lane-shows",
          title: "TV Shows",
          subtitle: "Series, miniseries and specials",
          items: showItems,
          limit: 30,
          onExplore: () => {
            document.getElementById("typeFilter").value = "show";
            setViewMode("grid");
          }
        });
      }

      return lanes;
    }

    function updateShelfEdges(track) {
      const carousel = track.closest(".row-carousel");
      if (!carousel) return;
      const max = track.scrollWidth - track.clientWidth - 2;
      carousel.classList.toggle("at-start", track.scrollLeft <= 2);
      carousel.classList.toggle("at-end", track.scrollLeft >= max);
    }

    let shelfResizeBound = false;

    function renderSwimlanes() {
      const container = document.getElementById("swimlanesContainer");
      const lanes = buildCuratedSwimlanes();

      if (!lanes.length) {
        container.innerHTML = `<div style="text-align:center; padding:48px 16px; color:var(--text-secondary);">Your vault is empty. Tap <strong>+ Add</strong> to add your first movie or show.</div>`;
        return;
      }

      // Keep each shelf's horizontal position across re-renders
      const savedScroll = {};
      container.querySelectorAll(".row-track").forEach((t) => { savedScroll[t.id] = t.scrollLeft; });

      container.innerHTML = lanes
        .map((lane, idx) => {
          const visibleLaneItems = lane.items.slice(0, lane.limit || 30);
          const cardsHtml = visibleLaneItems
            .map((item, i) => {
              const card = buildPosterCardHtml(item, {
                variant: lane.variant,
                caption: lane.caption ? lane.caption(item) : undefined
              });
              if (!lane.ranked) return card;
              return `
                <div class="top10-item">
                  <svg class="top10-rank-svg" viewBox="0 0 110 175" aria-hidden="true">
                    <text x="${i === 9 ? "-6" : "8"}" y="152">${i + 1}</text>
                  </svg>
                  ${card}
                </div>
              `;
            })
            .join("");

          return `
            <section class="swimlane cv-lane ${lane.variant ? `cv-lane--${lane.variant}` : ""}" style="--i:${idx}" data-lane="${lane.id}">
              <div class="swimlane-header">
                <div class="cv-shelf-titles">
                  <h3 class="swimlane-title">${escapeHtml(lane.title)}</h3>
                  ${lane.subtitle ? `<p class="cv-shelf-sub">${escapeHtml(lane.subtitle)}</p>` : ""}
                </div>
                ${lane.onExplore ? `<button class="swimlane-explore" data-explore-lane="${lane.id}">See All ›</button>` : ""}
              </div>
              <div class="row-carousel at-start">
                <button class="row-paddle prev" onclick="scrollSwimlane('${lane.id}', -1)" aria-label="Scroll Left">‹</button>
                <div class="row-track" id="${lane.id}">
                  ${cardsHtml}
                </div>
                <button class="row-paddle next" onclick="scrollSwimlane('${lane.id}', 1)" aria-label="Scroll Right">›</button>
              </div>
            </section>
          `;
        })
        .join("");

      lanes.forEach((lane) => {
        if (lane.onExplore) {
          const btn = container.querySelector(`[data-explore-lane="${lane.id}"]`);
          if (btn) btn.onclick = lane.onExplore;
        }
      });

      container.querySelectorAll(".row-track").forEach((track) => {
        if (savedScroll[track.id]) track.scrollLeft = savedScroll[track.id];
        track.addEventListener("scroll", () => updateShelfEdges(track), { passive: true });
        updateShelfEdges(track);
      });

      if (!shelfResizeBound) {
        shelfResizeBound = true;
        let resizeTimer = null;
        window.addEventListener("resize", () => {
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => {
            document.querySelectorAll("#swimlanesContainer .row-track").forEach(updateShelfEdges);
          }, 120);
        });
      }
    }

    function normalizeSearchText(str) {
      return String(str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/&/g, " and ")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }

    function tokenizeSearch(str) {
      return normalizeSearchText(str).split(" ").filter((t) => t.length > 0);
    }

    function editDistance(a, b) {
      if (a === b) return 0;
      if (!a.length) return b.length;
      if (!b.length) return a.length;
      const cols = b.length + 1;
      const dp = new Array(cols);
      for (let j = 0; j < cols; j++) dp[j] = j;
      for (let i = 1; i <= a.length; i++) {
        let prev = dp[0];
        dp[0] = i;
        for (let j = 1; j < cols; j++) {
          const tmp = dp[j];
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
          prev = tmp;
        }
      }
      return dp[b.length];
    }

    function tokenMatchesHaystack(token, haystack, hayTokens) {
      if (!token) return true;
      if (haystack.includes(token)) return true;
      if (hayTokens.some((w) => w.startsWith(token))) return true;
      if (token.length >= 4) {
        const maxDist = token.length >= 7 ? 2 : 1;
        if (hayTokens.some((w) => Math.abs(w.length - token.length) <= maxDist && editDistance(token, w) <= maxDist)) return true;
      }
      return false;
    }

    function matchesSmartSearch(m, query) {
      const q = String(query || "").trim();
      if (!q) return true;
      const titleNorm = normalizeSearchText(m.title);
      const haystack = normalizeSearchText(`${m.title} ${m.description || ""} ${m.year} ${m.genre} ${m.notes || ""} ${m.quality || ""} ${m.id}`);
      const hayTokens = haystack.split(" ").filter(Boolean);
      const qNorm = normalizeSearchText(q);
      if (qNorm && haystack.includes(qNorm)) return true;
      const tokens = tokenizeSearch(q);
      if (!tokens.length) return true;
      return tokens.every((t) => tokenMatchesHaystack(t, haystack, hayTokens) || titleNorm.includes(t));
    }

    function getFilteredMovies() {
      const q = document.getElementById("searchInput").value.trim();
      const typeVal = document.getElementById("typeFilter").value;
      const statusVal = document.getElementById("statusFilter").value;
      const qualityVal = document.getElementById("qualityFilter").value;
      const posterVal = document.getElementById("posterFilter").value;
      const sortVal = document.getElementById("sortSelect").value;

      let list = getVisibleLibrary().filter((m) => {
        if (selectedGenre !== "All" && m.genre !== selectedGenre) return false;
        if (typeVal !== "all" && m.type !== typeVal) return false;
        if (statusVal === "flagged") {
          if (linkHealth[m.id] !== "flagged" && linkHealth[m.id] !== "partial") return false;
        } else if (statusVal !== "all" && m.status !== statusVal) {
          return false;
        }
        if (qualityVal !== "all" && m.quality !== qualityVal) return false;
        if (posterVal === "has-poster" && !m.poster) return false;
        if (posterVal === "missing-poster" && m.poster) return false;
        if (q && !matchesSmartSearch(m, q)) return false;
        return true;
      });

      if (sortVal === "title-asc") {
        list.sort((a, b) => a.title.localeCompare(b.title));
      } else if (sortVal === "title-desc") {
        list.sort((a, b) => b.title.localeCompare(a.title));
      } else if (sortVal === "year-desc") {
        list.sort((a, b) => b.year - a.year);
      } else if (sortVal === "year-asc") {
        list.sort((a, b) => a.year - b.year);
      }

      return list;
    }

    function renderGrid() {
      const filtered = getFilteredMovies();
      const grid = document.getElementById("movieGrid");
      document.getElementById("resultCount").textContent = `Showing ${filtered.length} of ${getVisibleLibrary().length} titles`;

      if (!filtered.length) {
        const emptyMessage = activeNavTab === "shows"
          ? `Your Shows tab is ready. Add TV shows here whenever you're ready.`
          : `No matching movies found. Try resetting filters or tap <strong>+ Add</strong>.`;
        grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:56px 16px; color:var(--text-secondary);">${emptyMessage}</div>`;
        return;
      }

      grid.innerHTML = filtered.map((m) => buildPosterCardHtml(m)).join("");
    }

    function renderList() {
      const filtered = getFilteredMovies();
      const listEl = document.getElementById("movieList");
      document.getElementById("resultCount").textContent = `Showing ${filtered.length} of ${getVisibleLibrary().length} titles`;

      if (!filtered.length) {
        listEl.innerHTML = `<div style="text-align:center; padding:48px 16px; color:var(--text-secondary);">No matching movies or shows found.</div>`;
        return;
      }

      listEl.innerHTML = filtered
        .map((m) => {
          const isWatched = m.status === "watched";
          const isFlagged = linkHealth[m.id] === "flagged";
          return `
            <div class="ios-list-row">
              ${
                m.poster
                  ? `<img class="ios-list-thumb" src="${m.poster}" alt="${escapeHtml(m.title)}" loading="lazy" onclick="watchInSite('${m.id}')" onerror="this.style.display='none'" />`
                  : `<div class="ios-list-thumb-fb" onclick="watchInSite('${m.id}')">${m.year}</div>`
              }
              <div class="ios-list-main" onclick="openModal('${m.id}')">
                <div class="ios-list-title">${escapeHtml(m.title)}</div>
                <div class="ios-list-meta">
                  <span>${m.year}</span>
                  <span>•</span>
                  <span>${m.genre}</span>
                  <span>•</span>
                  <span>${m.quality}</span>
                  ${m.notes ? `<span>• ${escapeHtml(m.notes)}</span>` : ""}
                  ${isFlagged ? `<span style="color:var(--ios-red); font-weight:700;">• ⚠ Broken Link</span>` : ""}
                </div>
              </div>
              <div class="ios-list-actions">
                <button class="btn ${isWatched ? "btn-ios-tinted" : ""}" style="padding:6px 11px; font-size:0.78rem;" onclick="quickToggleWatched('${m.id}', event)" title="Toggle Watched">
                  ${isWatched ? "✓ Watched" : "Watch"}
                </button>
                <button class="btn btn-ios-blue" style="padding:6px 13px; font-size:0.78rem;" onclick="watchInSite('${m.id}')">▶ Play</button>
                <button class="btn btn-circle-icon" style="width:30px; height:30px; font-size:0.82rem;" onclick="openModal('${m.id}')" title="Inspector">ⓘ</button>
              </div>
            </div>
          `;
        })
        .join("");
    }

    function renderCatalog() {
      updatePosterStatsUI();
      document.body.classList.toggle("home-mode", viewMode === "rows");
      document.getElementById("allTypesOption").textContent = `All Types (${library.length})`;
      const watchedTotal = library.filter((m) => m.status === "watched").length;
      document.getElementById("watchedCount").textContent = `${watchedTotal} watched`;

      const swimlanesEl = document.getElementById("swimlanesContainer");
      const gridEl = document.getElementById("movieGrid");
      const listEl = document.getElementById("movieList");

      if (viewMode === "rows") {
        swimlanesEl.style.display = "flex";
        gridEl.style.display = "none";
        if (listEl) listEl.style.display = "none";
        document.getElementById("resultCount").textContent = `${library.length} titles in vault`;
        renderSwimlanes();
      } else if (viewMode === "list") {
        swimlanesEl.style.display = "none";
        gridEl.style.display = "none";
        if (listEl) listEl.style.display = "block";
        renderList();
      } else {
        swimlanesEl.style.display = "none";
        gridEl.style.display = "grid";
        if (listEl) listEl.style.display = "none";
        renderGrid();
      }

      const resetBtn = document.getElementById("resetFiltersBtn");
      if (resetBtn) {
        resetBtn.style.display = hasActiveFilters() ? "inline-flex" : "none";
      }
      const kbdHint = document.getElementById("searchKbdHint");
      const searchVal = document.getElementById("searchInput").value.trim();
      if (kbdHint) {
        kbdHint.style.display = searchVal.length > 0 ? "none" : "inline-flex";
      }
    }

    function toggleWatchlist(id) {
      const item = library.find((entry) => entry.id === id);
      if (!item) return;
      const saved = { ...(userState[id] || {}) };
      const adding = !saved.watchlist;
      if (adding) {
        saved.watchlist = true;
        saved.watchlistAt = Date.now();
      } else {
        delete saved.watchlist;
        delete saved.watchlistAt;
      }
      userState[id] = saved;
      saveUserState();
      showToast(adding ? `Added ${item.title} to My List` : `Removed ${item.title} from My List`);
      if (viewMode === "rows") renderCatalog();
      const button = document.getElementById(`watchlistBtn-${id}`);
      if (button) {
        button.textContent = adding ? "✓ In My List" : "+ My List";
        button.classList.toggle("is-saved", adding);
      }
    }

    function openModal(id) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      if (!isAdmin && !isCompleteTitle(m)) {
        showToast("This title is incomplete (admin only)");
        return;
      }
      const backdrop = document.getElementById("modalBackdrop");
      const content = document.getElementById("modalContent");

      content.innerHTML = `
        <div class="clean-detail">
          <button class="close-btn clean-detail-close" onclick="closeModal()" aria-label="Close">&times;</button>
          <div class="clean-detail-art">
            ${
              m.poster
                ? `<img class="modal-poster" src="${m.poster}" alt="${escapeHtml(m.title)}" />`
                : `<div class="poster-fallback" style="position:relative; aspect-ratio:2/3; border-radius:16px;"><span>${escapeHtml(m.title)}</span><small>${m.year}</small></div>`
            }
          </div>
          <div class="clean-detail-info">
            <div class="clean-detail-kicker">${m.type === "show" ? "TV / SPECIAL" : "MOVIE"}</div>
            <h2 class="clean-detail-title">${escapeHtml(m.title)}</h2>
            <div class="clean-detail-meta">
              <span>${m.year}</span>
              <span>${escapeHtml(m.genre || "Uncategorized")}</span>
              ${m.quality ? `<span>${escapeHtml(m.quality)}</span>` : ""}
              ${m.status === "watched" ? `<span class="clean-watched">✓ Watched</span>` : ""}
            </div>
            ${m.description ? `<p class="clean-detail-desc">${escapeHtml(m.description)}</p>` : ""}
            <div class="clean-detail-actions">
              <button class="btn btn-ios-blue clean-play-btn" onclick="watchInSite('${m.id}')">▶ &nbsp;${m.status === "watching" ? "Resume" : "Play"}${m.type === "show" ? " first episode" : ""}</button>
              <button class="btn clean-watchlist-btn ${userState[m.id]?.watchlist ? "is-saved" : ""}" id="watchlistBtn-${m.id}" onclick="toggleWatchlist('${m.id}')">${userState[m.id]?.watchlist ? "✓ In My List" : "+ My List"}</button>
              <button class="btn clean-more-btn" onclick="toggleMovieOptions('${m.id}')">More options</button>
            </div>
            ${m.type === "show" ? buildEpisodePickerHtml(m) : ""}
            <div class="clean-detail-options" id="movieOptions-${m.id}">
              <div class="field-group">
                <label>Watch Status</label>
                <div class="status-buttons">
                  ${["unwatched", "watching", "watched"].map((st) => `
                    <button class="status-opt ${m.status === st ? "active" : ""}" onclick="updateStatus('${m.id}', '${st}')">
                      ${st.charAt(0).toUpperCase() + st.slice(1)}
                    </button>
                  `).join("")}
                </div>
              </div>
              <div class="field-group">
                <label>Synopsis / Notes</label>
                <textarea id="customDescriptionInput" rows="2" placeholder="Add a short synopsis..." onchange="updateCustomDescription('${m.id}', this.value)">${escapeHtml(m.description || "")}</textarea>
              </div>
              <div class="field-group">
                <label>Google Drive URL</label>
                <input type="text" id="modalDriveUrlInput" value="${escapeHtml(m.driveUrl)}" placeholder="Google Drive video URL" onchange="handleModalDriveChange('${m.id}', this.value)" />
              </div>
              <div class="field-group">
                <label>Poster Artwork URL</label>
                <input type="text" id="customPosterInput" value="${escapeHtml(m.poster)}" placeholder="https://..." onchange="updateCustomPoster('${m.id}', this.value)" />
              </div>
              <div class="clean-option-actions">
                <button class="btn" onclick="refreshSinglePoster('${m.id}')">↻ Re-fetch Poster</button>
                <button class="btn" onclick="recheckSingleLink('${m.id}')">Test Link</button>
                ${isAdmin ? `<button class="btn btn-danger" onclick="promptDelete('${m.id}', event)">Delete Title</button>` : ""}
              </div>
            </div>
          </div>
        </div>
      `;
      backdrop.classList.add("open");
    }

    function toggleMovieOptions(id) {
      const options = document.getElementById(`movieOptions-${id}`);
      const button = document.querySelector(`#movieOptions-${id}`)?.previousElementSibling?.querySelector(".clean-more-btn");
      if (!options) return;
      const isOpen = options.classList.toggle("open");
      if (button) button.textContent = isOpen ? "Hide options" : "More options";
    }

    async function handleModalDriveChange(id, rawVal) {
      if (!rawVal.trim()) return;
      const normalized = normalizeDriveUrl(rawVal);
      await updateItemDriveUrl(id, normalized);
      openModal(id);
      showToast("Saved updated Google Drive URL.");
    }

    async function recheckSingleLink(id) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      const result = await probeDriveFileThumbnail(m.driveUrl);
      linkHealth[id] = result;
      saveLinkHealth();
      updateFlaggedUI();
      renderCatalog();
      openModal(id);
      showToast(result === "flagged" ? "Link check failed (dead or restricted)." : "Link check passed!");
    }

    function closeModal() {
      document.getElementById("modalBackdrop").classList.remove("open");
    }

    function closeModalOnBackdrop(e) {
      if (e.target.id === "modalBackdrop") closeModal();
    }

    function updateStatus(id, newStatus) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      m.status = newStatus;
      userState[id] = { ...(userState[id] || {}), status: newStatus };
      if (newStatus === "watched") { clearProgressFields(userState[id]); }
      saveUserState();
      renderCatalog();
      openModal(id);
    }

    function updateCustomDescription(id, newDesc) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      const trimmed = newDesc.trim();
      m.description = trimmed;
      userState[id] = { ...(userState[id] || {}), customDescription: trimmed };
      saveUserState();

      const customRec = customItems.find((c) => c.id === id);
      if (customRec) {
        customRec.description = trimmed;
        saveCustomItems();
      }

      renderCatalog();
      if (spotlightItem && spotlightItem.id === id) renderSpotlight();
      showToast("Saved updated synopsis.");
    }

    function updateCustomPoster(id, newUrl) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      const trimmed = newUrl.trim();
      m.poster = trimmed;
      userState[id] = { ...(userState[id] || {}), customPoster: trimmed };
      saveUserState();
      renderCatalog();
      if (spotlightItem && spotlightItem.id === id) renderSpotlight();
      openModal(id);
    }

    async function refreshSinglePoster(id) {
      const m = library.find((item) => item.id === id);
      if (!m) return;
      const url = await fetchBestPoster(m);
      if (url) {
        m.poster = url;
        posterCache[id] = url;
        if (userState[id]) delete userState[id].customPoster;
        savePosterCache();
        saveUserState();
        renderCatalog();
        if (spotlightItem && spotlightItem.id === id) renderSpotlight();
        openModal(id);
      }
    }

    function exportUpdatedJson() {
      if (!requireAdmin("export JSON")) return;
      const blob = new Blob([JSON.stringify(library.map(dehydrateMovie))], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "cinevault_movies.json";
      a.click();
    }

    function downloadTextFile(filename, text, mime) {
      const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }

    function buildCleanTvShowsArray() {
      return library
        .filter((m) => m.type === "show")
        .map((m) => {
          const seasons = {};
          Object.keys(m.seasons || {}).forEach((sk) => {
            const eps = (m.seasons[sk] || [])
              .filter((ep) => ep && ep.driveLink)
              .map((ep) => ({
                episode: ep.episode != null ? ep.episode : null,
                fileName: ep.fileName || "",
                driveLink: ep.driveLink,
                fileId: ep.fileId || "",
                ...(ep.name ? { name: ep.name } : {})
              }));
            if (eps.length) seasons[sk] = eps;
          });
          const totalEpisodes = Object.keys(seasons).reduce((n, k) => n + seasons[k].length, 0);
          const posterFileId = m.posterFileId || extractDriveFileIdFromUrl(m.poster) || "";
          // Prefer dedicated poster file id; never export a poster tied only to a removed episode
          let poster = "";
          if (m.posterFileId) {
            poster = `https://drive.google.com/thumbnail?id=${m.posterFileId}&sz=w500`;
          } else {
            poster = drivePosterFromShow(m) || m.poster || "";
          }
          return {
            id: m.id,
            title: m.title,
            type: "show",
            year: m.year != null ? m.year : null,
            genre: m.genre || m.network || "TV",
            network: m.network || "",
            rating: m.rating || "",
            quality: m.quality || "",
            status: "unwatched",
            driveUrl: m.driveUrl || "",
            poster,
            notes: m.notes || "",
            description: m.description || "",
            seriesStatus: m.seriesStatus || "",
            totalEpisodes,
            seasons,
            ...(m.posterFileId ? { posterFileId: m.posterFileId } : {})
          };
        })
        .filter((m) => m.totalEpisodes > 0 || m.driveUrl);
    }

    function buildCleanMoviesArray() {
      return library
        .filter((m) => m.type !== "show")
        .filter((m) => linkHealth[m.id] !== "flagged")
        .map((m) => ({
          id: m.id,
          title: m.title,
          type: m.type || "movie",
          year: m.year,
          genre: m.genre || "Uncategorized",
          rating: m.rating || "",
          status: m.status || "unwatched",
          driveUrl: m.driveUrl || "",
          poster: m.poster || "",
          notes: m.notes || "",
          description: m.description || "",
          ...(m.quality ? { quality: m.quality } : {})
        }));
    }

    function exportCleanedDataFiles() {
      if (!requireAdmin("export cleaned data")) return;

      // If a scan already marked broken episodes, strip them first so the export is clean.
      const epBroken = getTotalFlaggedEpisodeCount();
      if (epBroken > 0) {
        removeFlaggedEpisodesFromLibrary();
      }

      const shows = buildCleanTvShowsArray();
      const movies = buildCleanMoviesArray();

      // Drop fully empty shows / fully flagged movies already filtered
      const tvJs =
        "const RAW_TV_SHOWS = " +
        JSON.stringify(shows, null, 2) +
        ";\n";
      const movieJs =
        "const RAW_MOVIES = " +
        JSON.stringify(movies, null, 2) +
        ";\n";

      downloadTextFile("tv-shows-data.js", tvJs, "text/javascript;charset=utf-8");
      setTimeout(() => {
        downloadTextFile("movie-data.js", movieJs, "text/javascript;charset=utf-8");
      }, 400);

      // Also a small report
      const report = {
        exportedAt: new Date().toISOString(),
        shows: shows.length,
        showEpisodes: shows.reduce((n, s) => n + (s.totalEpisodes || 0), 0),
        movies: movies.length,
        removedEpisodeIds: removedEpisodes,
        note: "Replace tv-shows-data.js and movie-data.js (or data.js) in your site with these files, then hard-refresh."
      };
      setTimeout(() => {
        downloadTextFile("cinevault-clean-report.json", JSON.stringify(report, null, 2), "application/json");
      }, 800);

      showToast(`Exported ${movies.length} movies + ${shows.length} shows (cleaned)`);
      renderCatalog();
      updateFlaggedUI();
    }


    async function exportSelfContainedHtml() {
      if (!requireAdmin("export HTML")) return;
      const bakedMovies = library.map((m) => ({
        id: m.id,
        title: m.title,
        type: m.type,
        year: m.year,
        genre: m.genre,
        quality: m.quality,
        status: m.status,
        driveUrl: m.driveUrl,
        poster: m.poster || "",
        notes: m.notes || "",
        description: m.description || "",
        ...(m.addedAt ? { addedAt: m.addedAt } : {})
      }));

      try {
        // Fetch the modular source files so the downloaded copy remains genuinely self-contained.
        const [cssText, appText, featuresText] = await Promise.all([
          fetch(new URL("styles.css", document.baseURI)).then((r) => { if (!r.ok) throw new Error("styles.css"); return r.text(); }),
          fetch(new URL("app.js", document.baseURI)).then((r) => { if (!r.ok) throw new Error("app.js"); return r.text(); }),
          fetch(new URL("features.js", document.baseURI)).then((r) => { if (!r.ok) throw new Error("features.js"); return r.text(); })
        ]);

        const clone = document.documentElement.cloneNode(true);
        ["spotlight", "swimlanesContainer", "movieGrid", "movieList", "genreBar", "modalContent"].forEach((elId) => {
          const el = clone.querySelector("#" + elId);
          if (el) el.innerHTML = "";
        });
        clone.querySelectorAll(".open").forEach((el) => el.classList.remove("open"));
        const dot = clone.querySelector("#statusDot");
        if (dot) dot.classList.remove("done");
        const st = clone.querySelector("#statusText");
        if (st) st.textContent = "Syncing posters...";

        clone.querySelectorAll('link[rel="stylesheet"][href="styles.css"]').forEach((el) => el.remove());
        clone.querySelectorAll("script[src]").forEach((el) => el.remove());
        const style = document.createElement("style");
        style.textContent = cssText;
        clone.querySelector("head").appendChild(style);

        const serialized = JSON.stringify(bakedMovies, null, 2).replace(/<\/script/gi, "<\\/script");
        const embeddedData = "const RAW_MOVIES = " + serialized + ";";
        const safeScripts = [embeddedData, appText, featuresText].map((code) => {
          const script = document.createElement("script");
          script.textContent = code.replace(/<\/script/gi, "<\\/script");
          return script;
        });
        safeScripts.forEach((script) => clone.querySelector("body").appendChild(script));

        const docHtml = "<!DOCTYPE html>\n" + clone.outerHTML;
        const blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "cinevault-self-contained.html";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);

        const posterCount = bakedMovies.filter((m) => Boolean(m.poster)).length;
        showToast(`Saved self-contained HTML with ${posterCount}/${bakedMovies.length} posters baked in!`);
      } catch (error) {
        console.error("Self-contained export failed:", error);
        showToast("For self-contained export, open CineVault through its website (not file://).");
      }
    }

    function handleImportJson(event) {
      if (!requireAdmin("import JSON")) {
        event.target.value = "";
        return;
      }
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          const importedList = Array.isArray(parsed) ? parsed : parsed.movies;
          if (!Array.isArray(importedList) || !importedList.length) {
            showToast("Invalid JSON format.");
            return;
          }

          const existingIds = new Set(library.map((m) => m.id));
          let addedCount = 0;

          for (const item of importedList) {
            if (!item.title || !item.driveUrl) continue;
            const id = item.id || generateNextId();
            if (existingIds.has(id)) continue;
            existingIds.add(id);

            const cleanItem = {
              id,
              title: String(item.title),
              type: item.type === "show" ? "show" : "movie",
              year: parseInt(item.year, 10) || 2024,
              genre: String(item.genre || "Action"),
              quality: String(item.quality || "HD"),
              status: ["unwatched", "watching", "watched"].includes(item.status) ? item.status : "unwatched",
              driveUrl: normalizeDriveUrl(String(item.driveUrl)),
              poster: String(item.poster || ""),
              notes: String(item.notes || ""),
              description: String(item.description || "")
            };

            customItems.push(cleanItem);
            library.push(cleanItem);
            addedCount++;
          }

          saveCustomItems();
          renderGenres();
          renderSpotlight();
          renderCatalog();
          showToast(`Imported ${addedCount} new title${addedCount === 1 ? "" : "s"}!`);
        } catch (err) {
          showToast("Could not parse JSON file.");
        }
        event.target.value = "";
      };
      reader.readAsText(file);
    }

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function isTypingTarget(el) {
      if (!el) return false;
      const tag = (el.tagName || "").toLowerCase();
      return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
    }

    function cyclePlayerWatchStatus() {
      if (!activePlayerItemId) return;
      const order = ["unwatched", "watching", "watched"];
      const m = library.find((item) => item.id === activePlayerItemId);
      if (!m) return;
      const next = order[(order.indexOf(m.status) + 1) % order.length];
      const select = document.getElementById("playerStatusSelect");
      if (select) select.value = next;
      updateStatusFromPlayer(next);
      showToast(`Status: ${next}`);
    }

    function togglePlayerFullscreen() {
      const shell = document.getElementById("playerShell") || document.getElementById("playerBackdrop");
      if (!shell) return;
      try {
        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
          const req = shell.requestFullscreen || shell.webkitRequestFullscreen;
          if (req) req.call(shell);
          else document.getElementById("playerShell")?.classList.add("expanded");
        } else {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit) exit.call(document);
          else document.getElementById("playerShell")?.classList.remove("expanded");
        }
      } catch (err) {
        document.getElementById("playerShell")?.classList.toggle("expanded");
      }
    }

    document.addEventListener("keydown", (e) => {
      const playerOpen = document.getElementById("playerBackdrop")?.classList.contains("open");
      const typing = isTypingTarget(document.activeElement);

      if (e.key === "/" && !typing) {
        e.preventDefault();
        document.getElementById("searchInput").focus();
        return;
      }

      if (e.key === "Escape") {
        closeToolsMenu();
        if (playerOpen) {
          e.preventDefault();
          closePlayer();
        } else if (document.getElementById("adminLoginBackdrop")?.classList.contains("open")) {
          closeAdminLogin();
        } else if (document.getElementById("deleteBackdrop").classList.contains("open")) {
          closeDeleteModal();
        } else if (document.getElementById("addBackdrop").classList.contains("open")) {
          closeAddModal();
        } else if (document.getElementById("modalBackdrop").classList.contains("open")) {
          closeModal();
        }
        return;
      }

      if (playerOpen && !typing) {
        const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (key === "f") {
          e.preventDefault();
          togglePlayerFullscreen();
        } else if (key === "s") {
          e.preventDefault();
          if (typeof showPlayerHeader === "function") showPlayerHeader();
          const input = document.getElementById("playerProgressInput");
          if (input) { input.focus(); input.select(); }
        } else if (key === "w") {
          e.preventDefault();
          cyclePlayerWatchStatus();
        }
      }
    });

    // --- iOS Appearance (Dark / Light) & Filter Reset Helpers ---
    const THEME_CACHE_KEY = "cinevault_ios_theme_v1";

    function applyTheme(theme) {
      const isLight = theme === "light";
      document.body.classList.toggle("light-theme", isLight);
      const btn = document.getElementById("themeToggleBtn");
      if (btn) {
        btn.textContent = isLight ? "☾" : "☀︎";
        btn.title = isLight ? "Switch to iOS Dark Mode" : "Switch to iOS Light Mode";
      }
      try { localStorage.setItem(THEME_CACHE_KEY, theme); } catch (e) {}
    }

    function toggleTheme() {
      const isCurrentlyLight = document.body.classList.contains("light-theme");
      applyTheme(isCurrentlyLight ? "dark" : "light");
    }

    function toggleCompactContainer() {
      document.body.classList.toggle("compact-stage");
      const isCompact = document.body.classList.contains("compact-stage");
      showToast(isCompact ? "Reading Width: Compact" : "Reading Width: Full");
    }

    function resetAllFilters() {
      document.getElementById("searchInput").value = "";
      document.getElementById("searchClearBtn").classList.remove("visible");
      selectedGenre = "All";
      document.getElementById("typeFilter").value = "all";
      document.getElementById("statusFilter").value = "all";
      document.getElementById("qualityFilter").value = "all";
      document.getElementById("posterFilter").value = "all";
      document.getElementById("sortSelect").value = "default";
      setActiveTabUI("home");
      renderGenres();
      setViewMode("rows");
      showToast("All filters reset");
    }

    try {
      const savedTheme = localStorage.getItem(THEME_CACHE_KEY) || localStorage.getItem("cinevault_apple_theme_v1");
      if (savedTheme === "light" || savedTheme === "dark") {
        applyTheme(savedTheme);
      }
    } catch (e) {}


    // --- TV shows (from tv-shows-data.js → RAW_TV_SHOWS) ---
    function firstEpisodeDriveLink(series) {
      if (series && series.driveUrl) return String(series.driveUrl);
      const seasons = series && series.seasons ? series.seasons : {};
      const keys = Object.keys(seasons).sort((a, b) => {
        const na = /^\d+$/.test(a) ? parseInt(a, 10) : 9999;
        const nb = /^\d+$/.test(b) ? parseInt(b, 10) : 9999;
        return na - nb || String(a).localeCompare(String(b));
      });
      for (const key of keys) {
        const episodes = seasons[key] || [];
        for (const ep of episodes) {
          if (ep && ep.driveLink) return String(ep.driveLink);
        }
      }
      return "";
    }

    function normalizeTvShow(series) {
      // tv-shows-data.js is pre-enriched (clean title, year, poster, seasons).
      // Still tolerate older raw shapes.
      const driveUrl = firstEpisodeDriveLink(series);
      const seasons = series.seasons || {};
      const episodeCount = typeof series.totalEpisodes === "number"
        ? series.totalEpisodes
        : Object.keys(seasons).reduce((n, k) => n + (Array.isArray(seasons[k]) ? seasons[k].length : 0), 0);
      const network = series.network || series.genre || "";
      return {
        id: series.id || ("show-" + String(series.title || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-")),
        title: series.title || "Untitled Series",
        type: "show",
        year: series.year != null ? series.year : null,
        genre: series.genre || network || "TV",
        rating: series.rating || "",
        quality: series.quality || "",
        status: series.status && ["unwatched","watching","watched"].includes(series.status) ? series.status : "unwatched",
        driveUrl: driveUrl,
        poster: series.poster || "",
        notes: series.notes || "",
        description: series.description || "",
        network: network,
        seriesStatus: series.seriesStatus || "",
        totalEpisodes: episodeCount,
        seasons: seasons
      };
    }

    function mergeTvShowsIntoLibrary() {
      const source = (typeof RAW_TV_SHOWS !== "undefined" && Array.isArray(RAW_TV_SHOWS)) ? RAW_TV_SHOWS : [];
      if (!source.length) {
        console.warn("RAW_TV_SHOWS is missing or empty — include tv-shows-data.js before app.js");
        return 0;
      }
      const existingIds = new Set(library.map((m) => m.id));
      let added = 0;
      for (const series of source) {
        const item = normalizeTvShow(series);
        applyRemovedEpisodesToShow(item);
        if (!item.driveUrl || !(item.totalEpisodes > 0 || item.driveUrl)) continue;
        if (!item.driveUrl) continue;
        if (existingIds.has(item.id) || deletedSet.has(item.id)) continue;
        // Skip shows whose episodes were all removed
        if (item.type === "show" && item.seasons && item.totalEpisodes === 0) continue;
        existingIds.add(item.id);
        library.push(applyUserOverlays(item));
        added++;
      }
      return added;
    }

    function getShowSeasonKeys(item) {
      if (!item || !item.seasons) return [];
      return Object.keys(item.seasons).sort((a, b) => {
        const na = /^\d+$/.test(a) ? parseInt(a, 10) : 9999;
        const nb = /^\d+$/.test(b) ? parseInt(b, 10) : 9999;
        return na - nb || String(a).localeCompare(String(b));
      });
    }

    function episodeLabel(seasonKey, ep, index) {
      const num = ep && ep.episode != null && ep.episode !== "" ? ep.episode : (index + 1);
      const isSpecial = !/^\d+$/.test(String(seasonKey));
      if (isSpecial) {
        return num != null ? `Special ${num}` : "Special";
      }
      return `S${String(seasonKey).padStart(2, "0")}E${String(num).padStart(2, "0")}`;
    }

    function buildEpisodePickerHtml(item) {
      const keys = getShowSeasonKeys(item);
      if (!keys.length) return "";
      const firstKey = keys[0];
      const seasonOptions = keys.map((k, i) => {
        const label = /^\d+$/.test(k) ? `Season ${k}` : k;
        const count = (item.seasons[k] || []).length;
        return `<option value="${escapeHtml(k)}" ${i === 0 ? "selected" : ""}>${escapeHtml(label)} (${count})</option>`;
      }).join("");

      const renderEps = (key) => {
        const eps = item.seasons[key] || [];
        return eps.map((ep, idx) => {
          const label = episodeLabel(key, ep, idx);
          const link = ep.driveLink || "";
          if (!link) return "";
          const safe = escapeHtml(label);
          const dead = linkHealth[episodeHealthKey(item.id, key, idx)] === "flagged";
          return `<button type="button" class="ep-item ep-item-codeonly${dead ? " ep-dead" : ""}" data-show-id="${escapeHtml(item.id)}" data-drive-url="${escapeHtml(link)}" data-ep-label="${safe}" title="${dead ? "Broken Drive link" : safe}">
            <span class="ep-code">${safe}${dead ? " ⚠" : ""}</span>
          </button>`;
        }).join("");
      };

      return `
        <div class="episode-picker" id="episodePicker-${item.id}">
          <div class="episode-picker-header">
            <label for="seasonSelect-${item.id}">Episodes</label>
            <select id="seasonSelect-${item.id}" onchange="onSeasonChange('${item.id}', this.value)">
              ${seasonOptions}
            </select>
          </div>
          <div class="episode-list" id="episodeList-${item.id}">
            ${renderEps(firstKey)}
          </div>
        </div>
      `;
    }

    function onSeasonChange(showId, seasonKey) {
      const item = library.find((x) => x.id === showId);
      if (!item) return;
      const list = document.getElementById(`episodeList-${showId}`);
      if (!list) return;
      const eps = (item.seasons && item.seasons[seasonKey]) || [];
      list.innerHTML = eps.map((ep, idx) => {
        const label = episodeLabel(seasonKey, ep, idx);
        const link = ep.driveLink || "";
        if (!link) return "";
        const safe = escapeHtml(label);
        const dead = linkHealth[episodeHealthKey(item.id, seasonKey, idx)] === "flagged";
        return `<button type="button" class="ep-item ep-item-codeonly${dead ? " ep-dead" : ""}" data-show-id="${escapeHtml(item.id)}" data-drive-url="${escapeHtml(link)}" data-ep-label="${safe}" title="${dead ? "Broken Drive link" : safe}">
          <span class="ep-code">${safe}${dead ? " ⚠" : ""}</span>
        </button>`;
      }).join("");
    }

    function playShowEpisode(showId, driveUrl, label) {
      const m = library.find((x) => x.id === showId);
      if (!m) return;
      // Temporarily point this show at the chosen episode for the player
      m.driveUrl = driveUrl;
      userState[showId] = { ...(userState[showId] || {}), lastEpisodeUrl: driveUrl, lastEpisodeLabel: label || "" };
      saveUserState();
      watchInSite(showId);
      // After open, refine player subtitle with episode label
      if (label) {
        const sub = document.getElementById("playerSub");
        if (sub) {
          const base = [m.year, m.genre, m.quality].filter(Boolean).join(" • ");
          sub.textContent = label + (base ? " • " + base : "");
        }
        const titleEl = document.getElementById("playerTitle");
        if (titleEl) titleEl.textContent = m.title + (label ? " — " + label : "");
      }
    }


    // Episode list clicks (data-attribute based — safe for arbitrary Drive URLs)
    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".ep-item");
      if (!btn) return;
      const showId = btn.getAttribute("data-show-id");
      const driveUrl = btn.getAttribute("data-drive-url");
      const label = btn.getAttribute("data-ep-label") || "";
      if (showId && driveUrl) {
        e.preventDefault();
        playShowEpisode(showId, driveUrl, label);
      }
    });

    // Run once after helpers exist and library is initialized
    (function mergeShowsNow() {
      try {
        const n = mergeTvShowsIntoLibrary();
        if (n > 0) console.info("CineVault: merged " + n + " TV series from RAW_TV_SHOWS");
        else if (typeof RAW_TV_SHOWS === "undefined") console.warn("CineVault: tv-shows-data.js did not load");
      } catch (e) {
        console.warn("TV show merge failed:", e);
      }
    })();

    // Initialize CineVault iOS Edition
    setTimeout(() => document.body.classList.remove("cv-booting"), 1800);
    updateFlaggedUI();
    renderGenres();
    renderSpotlight();
    renderCatalog();
    startFeaturedAutoShuffle();
    hydrateAllPosters(false);
    hydrateMissingDescriptions();
  
