/* PikminWish Rebuild v0.3 - anonymous identity + LINE display name */
(() => {
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL?.includes("supabase.co") &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
    cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const sb = configured && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

  let user = null, profile = null, flowers = [], wishes = [], shares = [], previewRows = [], publishedMonth = null;
  let sourceFilter = "ALL", openFilter = "all", pendingFilter = "all", dexStatus = "all", dexColor = "";
  let identityReady = false;
  const $ = id => document.getElementById(id);
  const toast = msg => {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2600);
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

  const timeOptions = (id, max) => {
    const el = $(id); el.innerHTML = "";
    for (let i=0;i<max;i++) {
      const o=document.createElement("option");
      o.value=String(i).padStart(2,"0");
      o.textContent=String(i).padStart(2,"0");
      el.append(o);
    }
  };
  timeOptions("startHour",24); timeOptions("endHour",24);
  timeOptions("startMinute",60); timeOptions("endMinute",60);
  $("endHour").value="23"; $("startMinute").value="00"; $("endMinute").value="59";

  function showTab(tab) {
    document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
    document.querySelectorAll(".tab-panel").forEach(p=>p.classList.toggle("hidden",p.id!==`panel-${tab}`));
  }
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
  document.querySelectorAll("[data-collapse]").forEach(b=>b.addEventListener("click",()=>{
    const el=$(b.dataset.collapse); el.classList.toggle("hidden");
    b.textContent=el.classList.contains("hidden")?"展開 ▸":"收合 ▾";
  }));
  document.querySelectorAll("[data-source]").forEach(b=>b.addEventListener("click",()=>{
    sourceFilter=b.dataset.source;
    document.querySelectorAll("[data-source]").forEach(x=>x.classList.toggle("active",x===b));
    renderWishes();
  }));
  document.querySelectorAll("[data-open-filter]").forEach(b=>b.addEventListener("click",()=>{
    openFilter=b.dataset.openFilter;
    document.querySelectorAll("[data-open-filter]").forEach(x=>x.classList.toggle("active",x===b));
    renderWishes();
  }));
  document.querySelectorAll("[data-pending-filter]").forEach(b=>b.addEventListener("click",()=>{
    pendingFilter=b.dataset.pendingFilter;
    document.querySelectorAll("[data-pending-filter]").forEach(x=>x.classList.toggle("active",x===b));
    renderWishes();
  }));
  $("dexSearch").addEventListener("input",renderDex);
  document.querySelectorAll("[data-dex-status]").forEach(b=>b.addEventListener("click",()=>{
    dexStatus=b.dataset.dexStatus;
    document.querySelectorAll("[data-dex-status]").forEach(x=>x.classList.toggle("active",x===b));
    renderDex();
  }));
  document.querySelectorAll("[data-color]").forEach(b=>b.addEventListener("click",()=>{
    dexColor=dexColor===b.dataset.color?"":b.dataset.color;
    document.querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("active",x.dataset.color===dexColor));
    renderDex();
  }));
  $("newFlowerBtn").addEventListener("click",()=>{dexStatus="new";renderDex();});
  $("subFlowerBtn").addEventListener("click",()=>{dexStatus="sub";renderDex();});
  $("flowerSearch").addEventListener("input",filterFlowerOptions);

  function filterFlowerOptions() {
    const q=$("flowerSearch").value.trim().toLowerCase(), sel=$("flowerSelect"), old=sel.value;
    sel.innerHTML='<option value="">請選擇花種</option>';
    flowers.filter(f=>(f.name+" "+(f.color||"")).toLowerCase().includes(q)).forEach(f=>{
      const o=document.createElement("option"); o.value=f.id;
      o.textContent=`${f.name}｜${f.color||"未分類"}`; sel.append(o);
    });
    if ([...sel.options].some(o=>o.value===old)) sel.value=old;
  }
  function renderDex() {
    const q=$("dexSearch").value.trim().toLowerCase();
    let list=flowers.filter(f=>(f.name+" "+(f.color||"")).toLowerCase().includes(q));
    if (dexColor) list=list.filter(f=>f.color===dexColor);
    list=list.filter(f=>{
      const n=Number(f.nectar||0),p=Number(f.petals||0);
      if(dexStatus==="missing")return n<Number($("nectarCap").value)||p<Number($("petalCap").value);
      if(dexStatus==="full")return n>=Number($("nectarCap").value)&&p>=Number($("petalCap").value);
      if(dexStatus==="no-nectar")return n<Number($("nectarCap").value);
      if(dexStatus==="no-petal")return p<Number($("petalCap").value);
      if(dexStatus==="none")return n===0&&p===0;
      if(dexStatus==="new")return f.is_month_new;
      if(dexStatus==="sub")return f.is_month_sub;
      return true;
    });
    $("flowerDex").innerHTML=list.length?list.map(f=>`<div class="dex-card"><b>${esc(f.name)}　${esc(f.color||"")}</b><small>精華 ${Number(f.nectar||0)}　｜　花瓣 ${Number(f.petals||0)}</small><div class="meta"><button class="chip" data-wish-flower="${esc(f.id)}">缺｜快速許願</button></div></div>`).join(""):'<div class="empty">沒有符合條件的花種</div>';
    document.querySelectorAll("[data-wish-flower]").forEach(b=>b.addEventListener("click",()=>{
      showTab("wishes");$("flowerSelect").value=b.dataset.wishFlower;
      $("wishForm").scrollIntoView({behavior:"smooth"});
    }));
  }
  function renderWishes() {
    const open=wishes.filter(w=>w.status==="open")
      .filter(w=>sourceFilter==="ALL"||w.source===sourceFilter)
      .filter(w=>openFilter==="mine"?w.requester_id===user?.id:true);
    const pending=wishes.filter(w=>w.status==="accepted")
      .filter(w=>pendingFilter==="mine"?w.farmer_id===user?.id:true);
    $("openWishList").innerHTML=open.length?open.map(w=>wishCard(w,true)).join(""):'<div class="empty">目前沒有符合條件的願望</div>';
    $("pendingWishList").innerHTML=pending.length?pending.map(w=>wishCard(w,false)).join(""):'<div class="empty">目前沒有待完成訂單</div>';
    document.querySelectorAll("[data-accept]").forEach(b=>b.addEventListener("click",()=>{
      if(!user)return toast("使用者身分尚未建立");
      $("acceptWishId").value=b.dataset.accept;$("acceptDialog").showModal();
    }));
    document.querySelectorAll("[data-share]").forEach(b=>b.addEventListener("click",()=>{
      if(!user)return toast("使用者身分尚未建立");
      $("shareForm").dataset.wishId=b.dataset.share;$("shareDialog").showModal();
    }));
    document.querySelectorAll("[data-cancel]").forEach(b=>b.addEventListener("click",()=>cancelWish(b.dataset.cancel)));
  }
  function wishCard(w,canAccept) {
    return `<article class="wish-card"><div class="wish-top"><div><div class="wish-title">🌸 ${esc(w.flower?.name||"花種")} ${esc(w.flower?.color||"")}</div><div class="meta">許願者：${esc(w.requester?.nickname||"玩家")}　｜　${esc(w.source||"")}<br>可收花：${esc(w.start_time||"--:--")} ～ ${esc(w.end_time||"--:--")}<br>建立：${new Date(w.created_at).toLocaleString("zh-TW")}</div></div><span class="badge">${canAccept?"待接單":"待完成"}</span></div>${w.note?`<div class="note">${esc(w.note)}</div>`:""}<div class="button-row">${canAccept?`<button class="btn btn-primary" data-accept="${w.id}">接單</button>`:(w.farmer_id===user?.id?`<button class="btn btn-primary" data-share="${w.id}">完成分享</button>`:"")} ${w.requester_id===user?.id?`<button class="btn btn-ghost" data-cancel="${w.id}">取消願望</button>`:""}</div></article>`;
  }
  async function loadData() {
    if(!sb) {
      $("openWishList").innerHTML='<div class="empty">尚未設定 Supabase。請檢查 js/config.js。</div>';
      flowers=[];wishes=[];renderDex();return;
    }
    const [fr,wr,sr,pr]=await Promise.all([
      sb.from("flowers").select("*").eq("is_active",true).order("sort_order").order("name"),
      sb.from("wishes").select("*, flower:flowers(id,name,color), requester:profiles!wishes_requester_id_fkey(nickname), farmer:profiles!wishes_farmer_id_fkey(nickname)").in("status",["open","accepted"]).order("created_at",{ascending:false}),
      sb.from("harvest_shares").select("*, wish:wishes(flower:flowers(name,color)), farmer:profiles!harvest_shares_farmer_id_fkey(nickname)").order("created_at",{ascending:false}),
      sb.from("flower_month_publication").select("published_month").eq("singleton",true).maybeSingle()
    ]);
    if(fr.error)console.error("flowers",fr.error);
    if(wr.error)console.error("wishes",wr.error);
    if(sr.error)console.error("shares",sr.error);
    publishedMonth=pr.data?.published_month||null;
    flowers=(fr.data||[]).filter(f=>!f.month_key||f.month_key===publishedMonth);wishes=wr.data||[];shares=sr.data||[];
    filterFlowerOptions();renderDex();renderWishes();renderShares();renderHistory();
  }
  function renderShares() {
    $("completedList").innerHTML=shares.length?shares.map(s=>`<div class="share-card"><b>✨ ${esc(s.wish?.flower?.name||"花朵")} ${esc(s.wish?.flower?.color||"")}</b><div class="meta">花農：${esc(s.farmer?.nickname||"花農")}｜${new Date(s.created_at).toLocaleString("zh-TW")}</div><p class="note">${esc(s.harvest_note||"")}</p><pre class="note">${esc(s.coordinates||"")}</pre></div>`).join(""):'<div class="empty">目前沒有完成分享</div>';
  }
  async function renderHistory() {
    if(!sb)return;
    const {data,error}=await sb.from("wish_history").select("*, flower:flowers(name,color), requester:profiles!wish_history_requester_id_fkey(nickname), farmer:profiles!wish_history_farmer_id_fkey(nickname)").order("created_at",{ascending:false}).limit(200);
    if(error){console.error(error);return;}
    $("historyList").innerHTML=data?.length?data.map(h=>`<div class="history-card"><b>${esc(h.flower?.name||"花朵")} ${esc(h.flower?.color||"")}</b><div class="meta">${esc(h.farmer?.nickname||"未接單")} → ${esc(h.requester?.nickname||"玩家")}｜${h.final_status==="completed"?"已完成":h.final_status==="expired"?"已過期":"已取消"}｜${new Date(h.created_at).toLocaleString("zh-TW")}</div></div>`).join(""):'<div class="empty">目前還沒有歷史許願紀錄</div>';
  }

  async function requireLogin() {
    if(!identityReady||!user){toast("使用者身分建立中，請稍候");return false;}
    if(!profile?.nickname){$("nicknameDialog").showModal();return false;}
    return true;
  }
  $("editNicknameBtn").addEventListener("click",()=>{
    if(!user)return toast("使用者身分尚未建立");
    $("nicknameInput").value=profile?.nickname||"";
    $("nicknameDialog").showModal();
  });
  $("nicknameForm").addEventListener("submit",async e=>{
    e.preventDefault();
    if(!user)return toast("使用者身分尚未建立");
    const nickname=$("nicknameInput").value.trim();
    if(!nickname)return toast("請輸入 LINE 顯示名稱");
    const payload={id:user.id,nickname,platform:"LINE",updated_at:new Date().toISOString()};
    const {data,error}=await sb.from("profiles").upsert(payload).select().single();
    if(error){console.error(error);return toast("名稱儲存失敗："+error.message);}
    profile=data;$("nicknameDialog").close();updateAccount();adminVisible();toast("LINE 顯示名稱已儲存");
  });
  function updateAccount() {
    $("nicknameText").textContent=`LINE 顯示名稱：${profile?.nickname||"尚未設定"}`;
    $("authText").textContent=user?"匿名使用者身分已建立":"正在建立使用者身分…";
    $("editNicknameBtn").disabled=!user;
  }
  $("wishForm").addEventListener("submit",async e=>{
    e.preventDefault();
    if(!await requireLogin())return;
    const flowerId=$("flowerSelect").value;
    if(!flowerId)return toast("請從圖鑑選擇花種");
    const payload={flower_id:flowerId,requester_id:user.id,source:"LINE",
      start_time:$("startHour").value+":"+$("startMinute").value,
      end_time:$("endHour").value+":"+$("endMinute").value,note:$("wishNote").value.trim()};
    const {error}=await sb.from("wishes").insert(payload);
    if(error)return toast(error.message);
    $("wishForm").reset();filterFlowerOptions();await loadData();toast("願望卡已新增");
  });
  $("confirmAcceptBtn").addEventListener("click",async e=>{
    e.preventDefault();if(!await requireLogin())return;
    const {error}=await sb.rpc("accept_wish",{p_wish_id:$("acceptWishId").value});
    if(error)return toast(error.message);
    $("acceptDialog").close();await loadData();toast("接單成功");
  });
  async function cancelWish(id) {
    if(!confirm("確定取消這張願望卡？"))return;
    const {error}=await sb.rpc("cancel_wish",{p_wish_id:id});
    if(error)return toast(error.message);
    await loadData();toast("已取消");
  }
  $("submitShareBtn").addEventListener("click",async e=>{
    e.preventDefault();if(!await requireLogin())return;
    const id=$("shareForm").dataset.wishId;
    const harvestNote=$("harvestNote").value.trim(),coordinates=$("coordinates").value.trim();
    if(!harvestNote&&!coordinates)return toast("請至少填寫採收資訊或分享地點");
    const {error}=await sb.rpc("complete_wish",{p_wish_id:id,p_harvest_note:harvestNote,p_coordinates:coordinates});
    if(error)return toast(error.message);
    $("shareDialog").close();$("shareForm").reset();await loadData();toast("完成分享已發布");
  });
  $("harvestQuickTags").addEventListener("click",e=>{
    if(e.target.id==="clearHarvest"){$("harvestNote").value="";return;}
    if(e.target.classList.contains("chip"))$("harvestNote").value+=($("harvestNote").value?"、":"")+e.target.textContent;
  });
  $("formatCoordinates").addEventListener("click",()=>{
    $("coordinates").value=$("coordinates").value.split(/\n+/).map(x=>x.trim()).filter(Boolean).join("\n");
    toast("已整理空白行");
  });
  $("previewJsonBtn").addEventListener("click",()=>{
    try {
      const x=JSON.parse($("aiJson").value);
      if(!Array.isArray(x))throw new Error("JSON 最外層必須是陣列");
      if(x.some(r=>!r.name||!r.color))throw new Error("每筆資料至少需要 name、color");
      previewRows=x;$("jsonPreview").textContent=JSON.stringify(x,null,2);
      $("applyJsonBtn").disabled=false;toast(`解析成功：${x.length} 筆`);
    } catch(err) {
      previewRows=[];$("applyJsonBtn").disabled=true;$("jsonPreview").textContent=err.message;toast("JSON 格式有誤");
    }
  });
  $("applyJsonBtn").addEventListener("click",async()=>{
    if(!await requireLogin())return;
    const rows=previewRows.map((r,i)=>({name:r.name,color:r.color,nectar:Number(r.nectar||0),petals:Number(r.petals||0),is_active:true,sort_order:i}));
    const {error}=await sb.rpc("admin_import_flowers",{p_rows:rows});
    if(error)return toast(error.message);
    $("aiJson").value="";$("jsonPreview").textContent="";$("applyJsonBtn").disabled=true;
    await loadData();toast("圖鑑匯入完成");
  });

  function adminVisible() {
    const yes=!!profile?.is_admin;
    $("adminTab").classList.toggle("hidden",!yes);
    if(yes){$("adminUidText").textContent=user?.id||"";loadAdminFlowers();loadPublishedMonth();}
  }
  async function loadPublishedMonth(){
    const {data,error}=await sb.from("flower_month_publication").select("published_month,published_at").eq("singleton",true).maybeSingle();
    if(error){console.error(error);return;}
    publishedMonth=data?.published_month||null;
    $("publishedMonthLabel").textContent=publishedMonth||"尚未發布";
  }
  async function loadAdminFlowers(){
    if(!profile?.is_admin)return;
    const {data,error}=await sb.from("flowers").select("*").order("month_key",{ascending:false}).order("name");
    if(error){$("adminFlowerList").textContent=error.message;return;}
    $("adminFlowerList").innerHTML=(data||[]).length?(data||[]).map(f=>`<article class="wish-card"><b>${esc(f.name)}｜${esc(f.color||"")}</b><div class="meta">${f.month_key?`${esc(f.month_key)}｜${f.month_category==="new"?"本月新花":"本月副花"}`:"一般花種"}｜精華 ${f.nectar}｜花瓣 ${f.petals}｜${f.is_active?"啟用":"停用"}</div><div class="button-row"><button class="btn btn-light" data-edit-flower="${f.id}">編輯</button><button class="btn btn-ghost" data-delete-flower="${f.id}">刪除</button></div></article>`).join(""):'<div class="empty">尚無花種資料</div>';
    document.querySelectorAll("[data-edit-flower]").forEach(b=>b.addEventListener("click",()=>{
      const f=data.find(x=>x.id===b.dataset.editFlower);if(!f)return;
      $("adminFlowerId").value=f.id;$("adminFlowerName").value=f.name;$("adminFlowerColor").value=f.color||"混色";
      $("adminNectar").value=f.nectar||0;$("adminPetals").value=f.petals||0;$("adminFlowerCategory").value=f.month_category||"regular";
      $("adminFlowerMonth").value=f.month_key||"";$("adminFlowerActive").checked=!!f.is_active;$("flowerEditorTitle").textContent="修改花種";
      $("adminFlowerForm").scrollIntoView({behavior:"smooth"});
    }));
    document.querySelectorAll("[data-delete-flower]").forEach(b=>b.addEventListener("click",async()=>{
      if(!confirm("確定刪除此花種？若已有訂單，系統會改為停用而非實際刪除。"))return;
      const {error}=await sb.rpc("admin_delete_flower",{p_id:b.dataset.deleteFlower});
      if(error)return toast(error.message);await loadAdminFlowers();await loadData();toast("花種已刪除／停用");
    }));
  }
  $("adminFlowerForm").addEventListener("submit",async e=>{
    e.preventDefault();if(!profile?.is_admin)return toast("沒有管理員權限");
    const category=$("adminFlowerCategory").value,month=$("adminFlowerMonth").value||null;
    if(category!=="regular"&&!month)return toast("新花／副花必須設定所屬月份");
    const args={p_id:$("adminFlowerId").value||null,p_name:$("adminFlowerName").value.trim(),p_color:$("adminFlowerColor").value,
      p_nectar:Number($("adminNectar").value||0),p_petals:Number($("adminPetals").value||0),p_month_key:month,p_month_category:category,
      p_is_active:$("adminFlowerActive").checked,p_sort_order:0};
    const {error}=await sb.rpc("admin_save_flower",args);if(error)return toast(error.message);
    $("adminFlowerForm").reset();$("adminFlowerId").value="";$("adminFlowerActive").checked=true;$("flowerEditorTitle").textContent="新增花種";
    await loadAdminFlowers();await loadData();toast("花種已儲存；月份花種尚未發布");
  });
  $("resetFlowerFormBtn").addEventListener("click",()=>{$("adminFlowerForm").reset();$("adminFlowerId").value="";$("flowerEditorTitle").textContent="新增花種";});
  $("reloadAdminFlowersBtn").addEventListener("click",()=>{loadAdminFlowers();loadPublishedMonth();});
  $("publishMonthBtn").addEventListener("click",async()=>{
    if(!profile?.is_admin)return toast("沒有管理員權限");const month=$("adminMonth").value;
    if(!month)return toast("請先選擇要發布的月份");
    if(!confirm(`確定發布 ${month} 的新花／副花？前台將立即切換。`))return;
    const {error}=await sb.rpc("admin_publish_flower_month",{p_month_key:month});if(error)return toast(error.message);
    await loadPublishedMonth();await loadAdminFlowers();await loadData();toast(`${month} 已發布`);
  });

  async function ensureAnonymousIdentity() {
    const {data:{session},error:sessionError}=await sb.auth.getSession();
    if(sessionError)throw sessionError;
    if(session?.user)return session.user;
    const {data,error}=await sb.auth.signInAnonymously();
    if(error)throw error;
    if(!data?.user)throw new Error("匿名使用者建立失敗，請稍後重新整理");
    return data.user;
  }
  async function loadProfile() {
    if(!user)return null;
    const {data,error}=await sb.from("profiles").select("*").eq("id",user.id).maybeSingle();
    if(error)throw error;
    return data;
  }
  async function init() {
    if(!sb) {
      updateAccount();
      $("openWishList").innerHTML='<div class="empty">尚未設定 Supabase。請檢查 js/config.js。</div>';
      return;
    }
    try {
      user=await ensureAnonymousIdentity();
      profile=await loadProfile();
      identityReady=true;
      updateAccount();adminVisible();
      if(!profile?.nickname) {
        $("nicknameInput").value="";
        $("nicknameDialog").showModal();
      }
      sb.auth.onAuthStateChange((event,session)=>{
        if(event==="SIGNED_OUT") {
          identityReady=false;user=null;profile=null;updateAccount();
          toast("使用者身分已清除，請重新整理以建立新身分");
        }
      });
      await loadData();
    } catch(err) {
      console.error("匿名登入失敗",err);
      updateAccount();
      toast("匿名登入失敗。請到 Supabase 開啟 Anonymous Sign-Ins：" + (err.message||""));
      $("openWishList").innerHTML='<div class="empty">尚未啟用匿名登入。請先到 Supabase Authentication 設定開啟 Anonymous Sign-Ins。</div>';
    }
  }
  init().catch(err=>{console.error(err);toast("初始化失敗，請重新整理");});
})();
