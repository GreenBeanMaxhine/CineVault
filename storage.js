(() => {
  "use strict";
const API = "https://cinevault-storage-api.theandrewellis12.workers.dev/api/storage";  const labels = {
    overview: ["Overview", "Monitor connected storage and manage your media uploads."],
    accounts: ["Accounts", "Authorize and monitor the Google accounts you control."],
    uploads: ["Upload center", "Send authorized media files to a connected Google Drive."],
    history: ["Upload history", "Review completed, pending, and failed transfers."],
    settings: ["Settings", "Configure upload behavior and storage preferences."]
  };
  let selectedFiles = [];
  let backendReady = false;
  const $ = (id) => document.getElementById(id);
  function showView(name) {
    if (!labels[name]) return;
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${name}`));
    document.querySelectorAll(".side-link").forEach(b => b.classList.toggle("active", b.dataset.view === name));
    $("page-title").textContent = labels[name][0];
    $("page-description").textContent = labels[name][1];
    history.replaceState(null, "", `#${name}`);
  }
  async function api(path, options={}) {
    const response = await fetch(`${API}${path}`, { credentials: "include", ...options });
    if (!response.ok) throw new Error(`Storage service returned ${response.status}`);
    return response.status === 204 ? null : response.json();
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
    ["connect-account-top","connect-account","connect-empty","connect-empty-accounts"].forEach(id => { const el=$(id); if(el) el.disabled=!ready; });
    $("start-upload").disabled = !ready || selectedFiles.length === 0;
    $("upload-status").textContent = ready ? "Storage service connected. Select files to begin." : "Uploads are unavailable until the secure backend is configured.";
  }
  function renderAccounts(accounts=[]) {
    const targets = [$("overview-accounts"), $("accounts-list")];
    if (!accounts.length) return;
    targets.forEach((target, idx) => {
      target.className = idx === 0 ? "account-list compact" : "account-list";
      target.innerHTML = accounts.map(a => {
        const used=Number(a.storageUsedBytes)||0, total=Number(a.storageQuotaBytes)||0;
        const pct=total ? Math.min(100, used/total*100) : 0;
        const email=escapeHtml(a.email||"Google account");
        return `<article class="account-row"><div class="account-top"><div><strong>${email}</strong><small>${escapeHtml(a.displayName||"Connected Google Drive")}</small></div><span class="account-state">Connected</span></div><div class="meter"><span style="width:${pct.toFixed(1)}%"></span></div><div class="account-meta"><span>${humanBytes(used)} used</span><span>${total?humanBytes(total):"Quota unavailable"}</span></div></article>`;
      }).join("");
    });
    $("stat-accounts").textContent=accounts.length;
    $("stat-used").textContent=humanBytes(accounts.reduce((s,a)=>s+(Number(a.storageUsedBytes)||0),0));
    $("stat-free").textContent=humanBytes(accounts.reduce((s,a)=>s+Math.max(0,(Number(a.storageQuotaBytes)||0)-(Number(a.storageUsedBytes)||0)),0));
  }
  function renderHistory(items=[]) {
    if (!items.length) return;
    const html=items.slice(0,8).map(item=>`<div class="activity-row"><strong>${escapeHtml(item.fileName||"Media upload")}</strong><span>${escapeHtml(item.status||"Unknown")}</span></div>`).join("");
    $("overview-activity").innerHTML=html;
    $("history-list").innerHTML=html;
    $("history-list").className="activity-list";
  }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  async function loadDashboard() {
    try {
      const data=await api("/overview");
      setBackendState(true);
      renderAccounts(data.accounts||[]);
      renderHistory(data.recentUploads||[]);
      $("stat-uploads").textContent=Number(data.uploadsThisMonth)||0;
    } catch (_) { setBackendState(false); }
  }
  async function connectAccount() {
    if (!backendReady) return;
    try { const result=await api("/google/connect"); if(result && result.authorizationUrl) location.href=result.authorizationUrl; else throw new Error("Authorization URL missing"); }
    catch(e) { alert(`Could not start Google authorization. ${e.message}`); }
  }
  function renderFileSelection() {
    const list=$("selected-files");
    if (!selectedFiles.length) { list.innerHTML="<span>No files selected</span>"; }
    else { list.innerHTML=selectedFiles.map(f=>`<div class="file-row"><strong>${escapeHtml(f.name)}</strong><span>${humanBytes(f.size)}</span></div>`).join(""); }
    $("clear-files").disabled=!selectedFiles.length;
    $("start-upload").disabled=!backendReady||!selectedFiles.length;
  }
  async function startUploads() {
    if (!backendReady || !selectedFiles.length) return;
    const status=$("upload-status");
    status.textContent="Preparing upload…";
    try {
      for (const file of selectedFiles) {
        const form=new FormData(); form.append("file",file,file.name);
        const result=await api("/uploads",{method:"POST",body:form});
        status.textContent=`Uploaded ${file.name}. ${result && result.status ? result.status : ""}`;
      }
      selectedFiles=[]; renderFileSelection(); await loadDashboard();
    } catch(e) { status.textContent=`Upload could not be completed: ${e.message}`; }
  }
  document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.go)));
  ["connect-account-top","connect-account","connect-empty","connect-empty-accounts"].forEach(id=>$(id).addEventListener("click",connectAccount));
  const dropZone=document.querySelector(".drop-zone");
  $("media-files").addEventListener("change",e=>{selectedFiles=Array.from(e.target.files||[]);renderFileSelection();});
  ["dragenter","dragover"].forEach(type=>dropZone.addEventListener(type,e=>{e.preventDefault();dropZone.classList.add("drag-over");}));
  ["dragleave","drop"].forEach(type=>dropZone.addEventListener(type,e=>{e.preventDefault();dropZone.classList.remove("drag-over");}));
  dropZone.addEventListener("drop",e=>{selectedFiles=Array.from(e.dataTransfer?.files||[]).filter(f=>f.type.startsWith("video/")||/\.(mkv|mp4|mov|avi|m4v|webm)$/i.test(f.name));renderFileSelection();});
  $("clear-files").addEventListener("click",()=>{selectedFiles=[];$("media-files").value="";renderFileSelection();});
  $("start-upload").addEventListener("click",startUploads);
  const initial=location.hash.slice(1); showView(labels[initial]?initial:"overview");
  loadDashboard();
})();
