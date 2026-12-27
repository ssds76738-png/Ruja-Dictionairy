let words = [];
let activeCategory = "All";
let adminPasscode = "";
const $ = id => document.getElementById(id);
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function api(url, options={}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (adminPasscode) headers["x-ruja-admin-passcode"] = adminPasscode;
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
async function loadWords() {
  $("wordGrid").innerHTML = '<div class="empty">Loading the shared Ruja dictionary…</div>';
  try {
    words = await api("/api/words");
    renderFilters(); renderWords();
  } catch (error) {
    $("wordGrid").innerHTML = `<div class="empty">${esc(error.message)} Please refresh the page.</div>`;
  }
}
function renderFilters(){
  const cats=["All",...new Set(words.map(w=>w.category||"Custom"))].sort((a,b)=>a==="All"?-1:a.localeCompare(b));
  $("filters").innerHTML=cats.map(c=>`<button class="chip ${c===activeCategory?"active":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  $("filters").querySelectorAll("button").forEach(b=>b.onclick=()=>{activeCategory=b.dataset.cat;renderFilters();renderWords()});
}
function renderWords(){
  const q=$("search").value.trim().toLowerCase();
  const list=words.filter(w=>(activeCategory==="All"||w.category===activeCategory)&&(`${w.ruja} ${w.english} ${w.part} ${w.category}`).toLowerCase().includes(q));
  $("resultCount").textContent=`${list.length} ${list.length===1?"entry":"entries"}`;
  $("wordGrid").innerHTML=list.length?list.map(w=>`<article class="word-card"><div class="word-top"><h3>${esc(w.ruja)}</h3><span class="part">${esc(w.part||"word")}</span></div><div class="meaning">${esc(w.english)}</div><div class="category">${esc(w.category||"Custom")}</div></article>`).join(""):`<div class="empty">No matching words. Try another search.</div>`;
  $("wordCount").textContent=words.length;
}
function renderStatic(){
  $("sentenceCount").textContent=window.RUJA_SENTENCES.length;
  $("sentenceGrid").innerHTML=window.RUJA_SENTENCES.map(s=>`<article class="sentence"><strong>${esc(s.ruja)}</strong><p>${esc(s.english)}</p></article>`).join("");
  $("alphabetGrid").innerHTML=window.RUJA_ALPHABET.map(([letter,sound])=>`<div class="letter"><b>${esc(letter)}</b><span>${esc(sound)}</span></div>`).join("");
}
function render(){renderFilters();renderWords();renderStatic()}
$("search").addEventListener("input",renderWords);
$("clearSearch").onclick=()=>{$("search").value="";renderWords();$("search").focus()};
function openAdmin(){
  $("adminModal").classList.remove("hidden");$("loginView").classList.remove("hidden");
  $("editorView").classList.add("hidden");$("passcode").value="";
  $("loginError").textContent="";$("saveMessage").textContent="";
  adminPasscode="";setTimeout(()=>$("passcode").focus(),50);
}
function closeAdmin(){$("adminModal").classList.add("hidden");adminPasscode=""}
$("adminOpen").onclick=openAdmin;$("closeAdmin").onclick=closeAdmin;
$("adminModal").addEventListener("click",e=>{if(e.target===$("adminModal"))closeAdmin()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeAdmin()});
$("loginForm").onsubmit=async e=>{
  e.preventDefault();const candidate=$("passcode").value;
  try{await api("/api/admin/login",{method:"POST",body:JSON.stringify({passcode:candidate})});
    adminPasscode=candidate;$("loginView").classList.add("hidden");$("editorView").classList.remove("hidden");
  }catch(error){$("loginError").textContent=error.message;$("passcode").select()}
};
$("wordForm").onsubmit=async e=>{
  e.preventDefault();const entry={ruja:$("newRuja").value.trim(),english:$("newEnglish").value.trim(),part:$("newPart").value,category:$("newCategory").value.trim()||"Custom"};
  try{
    const saved=await api("/api/words",{method:"POST",body:JSON.stringify(entry)});
    words.push(saved);words.sort((a,b)=>a.ruja.localeCompare(b.ruja));activeCategory="All";render();
    $("wordForm").reset();$("newCategory").value="Custom";$("saveMessage").textContent=`“${saved.ruja}” was saved for everyone.`;
  }catch(error){$("saveMessage").textContent=error.message}
};
$("lockBtn").onclick=closeAdmin;
$("exportBtn").onclick=()=>{
  const blob=new Blob([JSON.stringify({words},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");
  a.href=url;a.download="ruja-dictionary-backup.json";a.click();URL.revokeObjectURL(url);
};
$("importFile").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const data=JSON.parse(await file.text());const imported=Array.isArray(data)?data:data.words;
    await api("/api/words/import",{method:"POST",body:JSON.stringify({words:imported})});
    await loadWords();$("saveMessage").textContent="Backup imported and shared with everyone.";
  }catch(error){$("saveMessage").textContent=error.message||"Could not import that backup."}
  e.target.value="";
};
$("resetBtn").onclick=async()=>{
  if(!confirm("Reset the shared dictionary to the original starter words? This removes all custom entries for everyone."))return;
  try{await api("/api/words",{method:"DELETE"});await loadWords();$("saveMessage").textContent="Shared starter dictionary restored."}
  catch(error){$("saveMessage").textContent=error.message}
};
renderStatic();loadWords();
