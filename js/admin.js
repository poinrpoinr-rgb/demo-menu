/* ========== لوحة إدارة Demo Menu (Firebase Auth + Firestore مقسّم + الطلبات والبيجر) ========== */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const STORAGE_KEY = "demo-menu-live";
  const FEEDBACK_KEY = "demo-feedbacks";
  const CYCLE_KEY = "demo-rev-cycle";

  const bc = "BroadcastChannel" in window ? new BroadcastChannel("demo-sync") : null;
  let menuData = null;

  function toast(msg) {
    const t = $("#adminToast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove("is-on"), 2600);
  }

  function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  /* ---------- تسجيل الدخول بحساب Google (مغلق افتراضياً) ---------- */
  const ALLOWED_ADMINS = [
    "mpoinr12@gmail.com",
    // "owner@gmail.com",
  ];

  const lockScreen = $("#lockScreen");
  const pinErr = $("#pinErr");

  function handleAuthUser(user) {
    if (!user) {
      lockScreen.hidden = false;
      return;
    }
    const email = (user.email || "").trim().toLowerCase();
    const allowedSet = new Set(ALLOWED_ADMINS.map((e) => e.trim().toLowerCase()).filter(Boolean));
    if (allowedSet.size === 0 || !allowedSet.has(email)) {
      pinErr.textContent = `الحساب (${email}) غير مصرح له بالدخول!`;
      window.DemoCloud?.logout();
      lockScreen.hidden = false;
      return;
    }
    pinErr.textContent = "";
    lockScreen.hidden = true;
    toast(`أهلاً بك يا ${user.displayName || email} 👋`);
    loadOrderSettingsUI();
  }

  window.addEventListener("demo-auth-change", (e) => handleAuthUser(e.detail));
  if (window.DemoCloud?.currentUser) handleAuthUser(window.DemoCloud.currentUser);

  $("#googleLoginBtn")?.addEventListener("click", async () => {
    pinErr.textContent = "";
    try {
      if (!window.DemoCloud?.loginWithGoogle) {
        pinErr.textContent = "جاري تحميل Firebase... حاول بعد ثانية";
        return;
      }
      await window.DemoCloud.loginWithGoogle();
    } catch (err) {
      pinErr.textContent = "تعذّر تسجيل الدخول: " + (err.code || err.message);
    }
  });

  $("#logoutBtn")?.addEventListener("click", async () => {
    await window.DemoCloud?.logout();
    lockScreen.hidden = false;
    toast("تم تسجيل الخروج 👋");
  });

  $("#themeBtn")?.addEventListener("click", () => {
    const html = document.documentElement;
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    html.dataset.theme = next;
    try { localStorage.setItem("demo-theme", next); } catch (_) {}
  });

  function syncLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(menuData));
      localStorage.setItem("demo-sync-ping", String(Date.now()));
    } catch (_) {}
    if (bc) bc.postMessage({ type: "menu-updated" });
  }

  function syncReviews(msg) {
    window.dispatchEvent(new CustomEvent("demo-cloud-reviews"));
    if (bc) bc.postMessage({ type: "reviews-updated" });
    if (msg) toast(msg);
  }

  /* ---------- زر سحب الأقسام والأطباق من data/menu.json ورفعها للـ Firebase ---------- */
  $("#syncFromFileBtn")?.addEventListener("click", async () => {
    if (!confirm("هل تريد تحميل جميع الأقسام والأطباق من ملف data/menu.json ورفعها للـ Firebase؟")) return;
    try {
      const res = await fetch("data/menu.json?v=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      menuData = await res.json();
      fillCatSelects(); renderItems(); renderCats();
      syncLocal();
      const ok = await window.DemoCloud?.syncAllMenu(menuData);
      toast(ok
        ? `تم رفع ${menuData.categories.length} قسم و ${menuData.items.length} طبق بنجاح 🔥`
        : "فشل الرفع السحابي! تحقق من قواعد Firestore");
    } catch (err) {
      toast("تعذّر قراءة data/menu.json! تأكد من تنسيق الملف");
    }
  });

  /* ---------- التبويبات ---------- */
  $("#adminTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab[data-tab]");
    if (!btn) return;
    const name = btn.dataset.tab;
    $("#adminTabs").querySelectorAll(".tab").forEach((b) => b.classList.toggle("is-active", b === btn));
    document.querySelectorAll(".panel").forEach((p) => (p.hidden = p.id !== `panel-${name}`));
  });

  /* ---------- 1) عرض وإدارة الأطباق ---------- */
  function fillCatSelects() {
    const curFilter = $("#filterCat").value || "all";
    $("#filterCat").innerHTML = `<option value="all">كل الأطباق (${menuData.items.length})</option>` +
      menuData.categories.map((c) => `<option value="${esc(c.id)}">${esc(c.icon || "🍽️")} ${esc(c.name)}</option>`).join("");
    $("#filterCat").value = menuData.categories.some((c) => c.id === curFilter) ? curFilter : "all";

    $("#itCat").innerHTML = menuData.categories
      .map((c) => `<option value="${esc(c.id)}">${esc(c.icon || "🍽️")} ${esc(c.name)}</option>`).join("");
  }

  function renderItems() {
    $("#cntItems").textContent = menuData.items.length;
    const fCat = $("#filterCat").value || "all";
    const list = fCat === "all" ? menuData.items : menuData.items.filter((i) => i.category === fCat);

    $("#itemsGrid").innerHTML = list.map((it) => {
      const cat = menuData.categories.find((c) => c.id === it.category);
      const isAvail = it.available !== false;
      return `
        <article class="card${isAvail ? "" : " is-hidden"}">
          ${it.image ? `<img class="card-thumb" src="${esc(it.image)}" alt="">` : ""}
          <div class="card-top">
            <h3 class="card-title">${esc(cat?.icon || "🍽️")} ${esc(it.name)}</h3>
            <span class="pill">${Number(it.price).toLocaleString("en-US")} ل.س</span>
          </div>
          <p class="card-sub">${esc(it.description || "بدون وصف")}</p>
          <div class="card-meta">
            <span class="pill">⚡ ${esc(it.calories ?? 350)} سعرة</span>
            ${it.featured ? `<span class="pill">🔥 الأكثر طلباً</span>` : ""}
            ${(it.tags || []).includes("spicy") ? `<span class="pill">🌶️ حار</span>` : ""}
            ${(it.tags || []).includes("vegetarian") ? `<span class="pill">🌱 نباتي</span>` : ""}
          </div>
          <div class="card-foot">
            <label class="switch">
              <input type="checkbox" data-toggle-item="${it.id}" ${isAvail ? "checked" : ""}>
              <span class="switch-track"></span>
              <span>${isAvail ? "ظاهر" : "مخفي"}</span>
            </label>
            <div style="display:flex;gap:0.35rem">
              <button class="btn btn--sm" type="button" data-edit-item="${it.id}">✏️ تعديل</button>
              <button class="btn btn--sm btn--danger" type="button" data-del-item="${it.id}">🗑️</button>
            </div>
          </div>
        </article>`;
    }).join("");
  }

  $("#filterCat").addEventListener("change", renderItems);

  $("#itemsGrid").addEventListener("change", async (e) => {
    const inp = e.target.closest("input[data-toggle-item]");
    if (!inp) return;
    const item = menuData.items.find((x) => x.id === Number(inp.dataset.toggleItem));
    if (!item) return;
    item.available = inp.checked;
    renderItems();
    syncLocal();
    const ok = await window.DemoCloud?.saveItem(item);
    toast(ok
      ? (item.available ? `تم إظهار "${item.name}" ✅` : `تم إخفاء "${item.name}" 👁️‍🗨️`)
      : "فشل الحفظ السحابي!");
  });

  $("#itemsGrid").addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-item]");
    if (editBtn) {
      const item = menuData.items.find((x) => x.id === Number(editBtn.dataset.editItem));
      if (item) openItemDialog(item);
      return;
    }
    const delBtn = e.target.closest("[data-del-item]");
    if (delBtn) {
      const id = Number(delBtn.dataset.delItem);
      const item = menuData.items.find((x) => x.id === id);
      if (item && confirm(`هل تريد حذف "${item.name}" نهائياً؟`)) {
        menuData.items = menuData.items.filter((x) => x.id !== id);
        fillCatSelects(); renderItems();
        syncLocal();
        const ok = await window.DemoCloud?.deleteItem(id);
        toast(ok ? "تم حذف الطبق سحابياً 🗑️" : "فشل الحذف من السحابة!");
      }
    }
  });

  /* ---------- ضغط الصور الذكي (حجم خفيف جداً ~35KB لكل طبق) ---------- */
  const imgDropZone = $("#imgDropZone");
  const imgFileInp = $("#itImgFile");
  const imgPreview = $("#imgPreview");
  const imgDropHint = $("#imgDropHint");
  const imgRemoveBtn = $("#imgRemoveBtn");

  function setImgPreview(src) {
    $("#itImg").value = src || "";
    if (src) {
      imgPreview.src = src;
      imgPreview.hidden = false;
      imgDropHint.hidden = true;
      imgRemoveBtn.hidden = false;
    } else {
      imgPreview.removeAttribute("src");
      imgPreview.hidden = true;
      imgDropHint.hidden = false;
      imgRemoveBtn.hidden = true;
      if (imgFileInp) imgFileInp.value = "";
    }
  }

  function compressAndLoadImage(file) {
    if (!file || !file.type.startsWith("image/")) {
      toast("الرجاء اختيار ملف صورة صالح 📸");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 520;
        let w = img.width, h = img.height;
        if (w > MAX_DIM || h > MAX_DIM) {
          if (w >= h) { h = Math.round((h * MAX_DIM) / w); w = MAX_DIM; }
          else { w = Math.round((w * MAX_DIM) / h); h = MAX_DIM; }
        }
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        const webpUrl = c.toDataURL("image/webp", 0.72);
        const finalUrl = webpUrl.startsWith("data:image/webp") ? webpUrl : c.toDataURL("image/jpeg", 0.72);
        setImgPreview(finalUrl);
        toast("تم ضغط وتجهيز الصورة بنجاح 📸✨");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  if (imgDropZone && imgFileInp) {
    imgDropZone.addEventListener("click", (e) => {
      if (e.target.closest("#imgRemoveBtn")) return;
      imgFileInp.click();
    });
    imgFileInp.addEventListener("change", () => {
      if (imgFileInp.files[0]) compressAndLoadImage(imgFileInp.files[0]);
    });
    imgRemoveBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setImgPreview("");
    });
    ["dragenter", "dragover"].forEach((ev) =>
      imgDropZone.addEventListener(ev, (e) => { e.preventDefault(); imgDropZone.classList.add("is-drag"); })
    );
    ["dragleave", "drop"].forEach((ev) =>
      imgDropZone.addEventListener(ev, (e) => { e.preventDefault(); imgDropZone.classList.remove("is-drag"); })
    );
    imgDropZone.addEventListener("drop", (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) compressAndLoadImage(f);
    });
  }

  /* ---------- نافذة إضافة / تعديل طبق ---------- */
  const itemDlg = $("#itemDlg");
  function openItemDialog(item = null) {
    $("#itemDlgTitle").textContent = item ? "تعديل الطبق" : "إضافة طبق جديد";
    $("#itId").value = item ? item.id : "";
    $("#itNameAr").value = item ? item.name : "";
    $("#itNameEn").value = item ? (item.name_en || "") : "";
    $("#itCat").value = item ? item.category : (menuData.categories[0]?.id || "");
    $("#itPrice").value = item ? item.price : "";
    $("#itCal").value = item ? (item.calories ?? 400) : 400;
    setImgPreview(item ? (item.image || "") : "");
    $("#itDescAr").value = item ? (item.description || "") : "";
    $("#itDescEn").value = item ? (item.description_en || "") : "";
    $("#itAvail").checked = item ? item.available !== false : true;
    $("#itFeat").checked = item ? !!item.featured : false;
    $("#itSpicy").checked = item ? (item.tags || []).includes("spicy") : false;
    $("#itVeg").checked = item ? (item.tags || []).includes("vegetarian") : false;

    const alSet = new Set(item ? (item.allergens || []) : []);
    $("#itAllergens").querySelectorAll("input").forEach((c) => (c.checked = alSet.has(c.value)));
    itemDlg.hidden = false;
  }

  $("#addItemBtn").addEventListener("click", () => openItemDialog(null));
  $("#closeItemDlg").addEventListener("click", () => (itemDlg.hidden = true));
  $("#cancelItemDlg").addEventListener("click", () => (itemDlg.hidden = true));

  $("#itemForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const idVal = $("#itId").value;
    const tags = [];
    if ($("#itSpicy").checked) tags.push("spicy");
    if ($("#itVeg").checked) tags.push("vegetarian");
    const allergens = [...$("#itAllergens").querySelectorAll("input:checked")].map((c) => c.value);

    const payload = {
      id: idVal ? Number(idVal) : (Math.max(0, ...menuData.items.map((x) => x.id)) + 1),
      category: $("#itCat").value,
      name: $("#itNameAr").value.trim(),
      name_en: $("#itNameEn").value.trim(),
      description: $("#itDescAr").value.trim(),
      description_en: $("#itDescEn").value.trim(),
      price: Number($("#itPrice").value) || 0,
      calories: Number($("#itCal").value) || 0,
      image: $("#itImg").value.trim(),
      available: $("#itAvail").checked,
      featured: $("#itFeat").checked,
      tags,
      allergens,
    };

    if (idVal) {
      const idx = menuData.items.findIndex((x) => x.id === payload.id);
      if (idx >= 0) menuData.items[idx] = payload;
    } else {
      menuData.items.push(payload);
    }

    itemDlg.hidden = true;
    fillCatSelects(); renderItems();
    syncLocal();
    const ok = await window.DemoCloud?.saveItem(payload);
    toast(ok
      ? (idVal ? "تم تعديل الطبق ومزامنته ⚡" : "تمت إضافة الطبق الجديد ⚡")
      : "فشل الحفظ السحابي! تحقق من قواعد Firestore");
  });

  /* ---------- 2) الأقسام (إظهار وإخفاء فقط) ---------- */
  function renderCats() {
    $("#cntCats").textContent = menuData.categories.length;
    $("#catsGrid").innerHTML = menuData.categories.map((c) => {
      const isVis = c.visible !== false;
      const count = menuData.items.filter((i) => i.category === c.id).length;
      return `
        <article class="card${isVis ? "" : " is-hidden"}">
          <div class="card-top">
            <h3 class="card-title">${esc(c.icon || "🍽️")} ${esc(c.name)}</h3>
            <span class="pill">${count} أطباق</span>
          </div>
          <p class="card-sub" dir="ltr">${esc(c.name_en)}</p>
          <div class="card-foot">
            <label class="switch">
              <input type="checkbox" data-toggle-cat="${esc(c.id)}" ${isVis ? "checked" : ""}>
              <span class="switch-track"></span>
              <span>${isVis ? "القسم ظاهر بالمنيو" : "القسم مخفي"}</span>
            </label>
          </div>
        </article>`;
    }).join("");
  }

  $("#catsGrid").addEventListener("change", async (e) => {
    const inp = e.target.closest("input[data-toggle-cat]");
    if (!inp) return;
    const cat = menuData.categories.find((c) => c.id === inp.dataset.toggleCat);
    if (!cat) return;
    cat.visible = inp.checked;
    renderCats();
    syncLocal();
    const ok = await window.DemoCloud?.saveCategory(cat);
    toast(ok
      ? (cat.visible ? `تم إظهار قسم "${cat.name}" ✅` : `تم إخفاء قسم "${cat.name}" 👁️‍🗨️`)
      : "فشل الحفظ السحابي!");
  });

  /* ---------- 3) تقييمات الزبائن ---------- */
  const revCycleSel = $("#revCycle");
  revCycleSel.value = localStorage.getItem(CYCLE_KEY) || "forever";
  revCycleSel.addEventListener("change", () => {
    localStorage.setItem(CYCLE_KEY, revCycleSel.value);
    window.DemoCloud?.saveRevCycle(revCycleSel.value);
    syncReviews("تم تحديث مدة التجديد التلقائي للتعليقات ⚡");
  });

  function getReviews() {
    try { return JSON.parse(localStorage.getItem(FEEDBACK_KEY) || "[]"); }
    catch (_) { return []; }
  }

  function renderReviews() {
    const list = getReviews();
    $("#cntRevs").textContent = list.length;
    if (!list.length) {
      $("#revsGrid").innerHTML = `<p class="card-sub">لا توجد تقييمات مرسلة من الزبائن بعد.</p>`;
      return;
    }
    $("#revsGrid").innerHTML = list.map((r) => {
      const approved = r.status === "approved";
      const stars = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
      const dt = new Date(r.createdAt || r.createdAtMs || Date.now()).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" });
      return `
        <article class="card${approved ? "" : " is-hidden"}">
          <div class="card-top">
            <h3 class="card-title">👤 ${esc(r.name || "ضيف")}</h3>
            <span class="pill" style="color:var(--cheddar)">${stars}</span>
          </div>
          <p class="card-sub">"${esc(r.note || "بدون تعليق نصي")}"</p>
          <div class="card-meta">
            <span class="pill">${approved ? "✅ منشور بالمنيو" : "⏳ بانتظار الموافقة"}</span>
            <span class="pill">🕒 ${esc(dt)}</span>
            ${(r.tags || []).map((tg) => `<span class="pill">${esc(tg)}</span>`).join("")}
          </div>
          <div class="card-foot">
            <button class="btn btn--sm ${approved ? "" : "btn--ok"}" type="button" data-approve-rev="${esc(r.id)}">
              ${approved ? "إخفاء من المنيو" : "✅ إظهار بالمنيو"}
            </button>
            <button class="btn btn--sm btn--danger" type="button" data-del-rev="${esc(r.id)}">🗑️ حذف</button>
          </div>
        </article>`;
    }).join("");
  }

  $("#revsGrid").addEventListener("click", (e) => {
    const appBtn = e.target.closest("[data-approve-rev]");
    if (appBtn) {
      const id = String(appBtn.dataset.approveRev);
      const list = getReviews();
      const rev = list.find((x) => String(x.id) === id);
      if (rev) {
        rev.status = rev.status === "approved" ? "pending" : "approved";
        localStorage.setItem(FEEDBACK_KEY, JSON.stringify(list));
        if (rev.docId) window.DemoCloud?.setReviewStatus(rev.docId, rev.status);
        renderReviews();
        syncReviews(rev.status === "approved" ? "تم نشر التقييم في المنيو ✅" : "تم إخفاء التقييم");
      }
      return;
    }
    const delBtn = e.target.closest("[data-del-rev]");
    if (delBtn) {
      const id = String(delBtn.dataset.delRev);
      const list = getReviews();
      const target = list.find((x) => String(x.id) === id);
      if (target?.docId) window.DemoCloud?.deleteReview(target.docId);
      localStorage.setItem(FEEDBACK_KEY, JSON.stringify(list.filter((x) => String(x.id) !== id)));
      renderReviews();
      syncReviews("تم حذف التقييم 🗑️");
    }
  });

  $("#exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(menuData, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "menu.json";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("تم تنزيل menu.json المحدّث 💾");
  });

  window.addEventListener("demo-cloud-menu", (e) => {
    if (!e.detail) return;
    menuData = e.detail;
    fillCatSelects(); renderItems(); renderCats();
  });
  window.addEventListener("demo-cloud-reviews", () => {
    revCycleSel.value = localStorage.getItem(CYCLE_KEY) || "forever";
    renderReviews();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === FEEDBACK_KEY) renderReviews();
  });

  /* ---------- 4) إدارة الطلبات والبيجر + الكوبونات + إعدادات الطلبات ---------- */
  let liveOrders = [];
  let orderFilter = "PENDING_VERIFICATION";

  $("#orderStatusFilters")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-ofilter]");
    if (!b) return;
    orderFilter = b.dataset.ofilter;
    $("#orderStatusFilters").querySelectorAll("button").forEach((btn) => btn.classList.toggle("btn--pri", btn === b));
    renderAdminOrders();
  });

  function renderAdminOrders() {
    const grid = $("#ordersAdminGrid");
    if (!grid) return;
    const cntEl = $("#cntOrders");
    if (cntEl) cntEl.textContent = liveOrders.filter((o) => o.status === "PENDING_VERIFICATION").length;

    const list = liveOrders.filter((o) => {
      if (orderFilter === "ACTIVE") return ["CONFIRMED", "PREPARING", "READY"].includes(o.status);
      return o.status === orderFilter;
    });

    if (!list.length) {
      grid.innerHTML = `<p class="card-sub">لا توجد طلبات في هذا القسم حالياً.</p>`;
      return;
    }

    grid.innerHTML = list.map((o) => {
      const isCOD = o.payment?.method === "COD";
      const itemsTxt = (o.items || []).map((i) => `${esc(i.name)} ×${i.qty}`).join(" • ");
      let btns = "";
      if (o.status === "PENDING_VERIFICATION") {
        btns = `
          <button class="btn btn--sm btn--ok" type="button" data-ostatus="${o.id}:CONFIRMED">✓ قبول وتأكيد</button>
          <button class="btn btn--sm btn--danger" type="button" data-oreject="${o.id}">✕ رفض</button>
        `;
      } else if (o.status === "CONFIRMED") {
        btns = `<button class="btn btn--sm btn--pri" type="button" data-ostatus="${o.id}:PREPARING">🔥 بدء التحضير</button>`;
      } else if (o.status === "PREPARING") {
        btns = `<button class="btn btn--sm btn--ok" type="button" data-ostatus="${o.id}:READY">🔔 جاهز (تنبيه البيجر)</button>`;
      } else if (o.status === "READY") {
        btns = `<button class="btn btn--sm" type="button" data-ostatus="${o.id}:COMPLETED">✓ تم التسليم</button>`;
      }

      return `
        <article class="card">
          <div class="card-top">
            <h3 class="card-title" dir="ltr">${esc(o.orderNumber)}</h3>
            <span class="pill">${Number(o.pricing?.totalDue || 0).toLocaleString("en-US")} ل.س</span>
          </div>
          <p class="card-sub">👤 ${esc(o.customer?.name)} — ${esc(o.customer?.phone)} (${o.orderType === "delivery" ? "توصيل" : "استلام"})</p>
          <p class="card-sub">${itemsTxt}</p>
          ${o.kitchenNotes ? `<p class="card-sub" style="color:var(--cheddar-light)">📝 ${esc(o.kitchenNotes)}</p>` : ""}
          ${o.deliveryInfo?.addressText ? `<p class="card-sub">📍 ${esc(o.deliveryInfo.addressText)} ${o.deliveryInfo.mapsUrl ? `<a href="${esc(o.deliveryInfo.mapsUrl)}" target="_blank" style="color:var(--cheddar)">[الخريطة ↗]</a>` : ""}</p>` : ""}
          <div class="card-meta">
            <span class="pill">${isCOD ? "💵 عند الاستلام" : "💳 شام كاش"}</span>
            ${o.coupon ? `<span class="pill">🎟️ ${esc(o.coupon.code)}</span>` : ""}
            ${o.payment?.receiptData ? `<button class="btn btn--sm" type="button" data-view-rcpt="${o.id}">📄 معاينة الإيصال</button>` : ""}
          </div>
          <div class="card-foot">
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap">${btns}</div>
            <a class="btn btn--sm" href="track.html?order=${encodeURIComponent(o.orderNumber)}" target="_blank">البيجر ↗</a>
          </div>
        </article>
      `;
    }).join("");
  }

  $("#ordersAdminGrid")?.addEventListener("click", async (e) => {
    const stBtn = e.target.closest("[data-ostatus]");
    if (stBtn) {
      const [id, status] = stBtn.dataset.ostatus.split(":");
      const payload = { status };
      if (status === "CONFIRMED") {
        payload.verification = { verifiedBy: window.DemoCloud?.currentUser?.email || "Admin", verifiedAt: Date.now(), rejectionReason: null };
      }
      await window.DemoCloud?.updateOrder(id, payload);
      toast("تم تحديث حالة الطلب والبيجر ⚡");
      return;
    }
    const rejBtn = e.target.closest("[data-oreject]");
    if (rejBtn) {
      const reason = prompt("اكتب سبب الرفض (سيظهر للزبون):", "المبلغ غير مطابق أو الإيصال غير واضح");
      if (!reason) return;
      await window.DemoCloud?.updateOrder(rejBtn.dataset.oreject, {
        status: "REJECTED",
        verification: { verifiedBy: window.DemoCloud?.currentUser?.email || "Admin", verifiedAt: Date.now(), rejectionReason: reason }
      });
      toast("تم رفض الطلب");
      return;
    }
    const rcptBtn = e.target.closest("[data-view-rcpt]");
    if (rcptBtn) {
      const ord = liveOrders.find((x) => x.id === rcptBtn.dataset.viewRcpt);
      if (!ord?.payment?.receiptData) return;
      $("#receiptDlgBody").innerHTML = ord.payment.receiptType === "pdf"
        ? `<iframe src="${ord.payment.receiptData}" style="width:100%;height:65vh;border:0;border-radius:14px;background:#fff"></iframe>`
        : `<img src="${ord.payment.receiptData}" style="max-height:65vh;max-width:100%;border-radius:14px">`;
      $("#receiptDlg").hidden = false;
    }
  });
  $("#closeReceiptDlg")?.addEventListener("click", () => ($("#receiptDlg").hidden = true));

  async function runAdminAutoCleanup() {
    const hours = Number($("#osAutoDelete")?.value || 0);
    if (hours <= 0 || !liveOrders.length) return;
    const now = Date.now();
    const maxAgeMs = hours * 3600 * 1000;
    for (const o of liveOrders) {
      const createdMs = o.createdAt?.toMillis ? o.createdAt.toMillis() : null;
      if ((o.expiresAtMs && now >= o.expiresAtMs) || (createdMs && (now - createdMs) >= maxAgeMs)) {
        await window.DemoCloud?.deleteOrder(o.id);
      }
    }
  }

  window.addEventListener("demo-cloud-orders", async (e) => {
    liveOrders = e.detail || [];
    renderAdminOrders();
    await runAdminAutoCleanup();
  });
  setInterval(runAdminAutoCleanup, 60000);

  // الكوبونات
  $("#admCpTarget")?.addEventListener("change", (e) => {
    $("#admCpPhoneWrap").hidden = e.target.value !== "phone";
  });

  $("#newCouponForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const targetType = $("#admCpTarget").value;
    const ok = await window.DemoCloud?.addCoupon({
      code: $("#admCpCode").value.trim().toUpperCase(),
      discountType: $("#admCpType").value,
      discountValue: Number($("#admCpVal").value),
      targetType,
      targetPhone: targetType === "phone" ? $("#admCpPhone").value.trim() : null,
      maxUses: Number($("#admCpMax").value || 0),
      usedCount: 0,
      minSubtotal: Number($("#admCpMin").value || 0),
      active: true
    });
    if (ok) {
      e.target.reset();
      $("#admCpPhoneWrap").hidden = true;
      toast("تم إنشاء الكوبون بنجاح 🎟️");
    } else {
      toast("فشل إنشاء الكوبون! تحقق من قواعد Firestore");
    }
  });

  window.addEventListener("demo-cloud-coupons", (e) => {
    const list = e.detail || [];
    const grid = $("#couponsAdminGrid");
    if (!grid) return;
    const cntEl = $("#cntCoupons");
    if (cntEl) cntEl.textContent = list.length;
    grid.innerHTML = list.map((c) => `
      <article class="card${c.active ? "" : " is-hidden"}">
        <div class="card-top">
          <h3 class="card-title" dir="ltr">${esc(c.code)}</h3>
          <span class="pill">${c.discountType === "percent" ? c.discountValue + "%" : Number(c.discountValue).toLocaleString("en-US") + " ل.س"}</span>
        </div>
        <p class="card-sub">الاستخدام: ${c.usedCount || 0} / ${c.maxUses || "∞"}</p>
        <div class="card-foot">
          <button class="btn btn--sm" type="button" data-tog-cp="${c.id}:${!c.active}">${c.active ? "إيقاف" : "تفعيل"}</button>
          <button class="btn btn--sm btn--danger" type="button" data-del-cp="${c.id}">🗑️</button>
        </div>
      </article>
    `).join("");
  });

  $("#couponsAdminGrid")?.addEventListener("click", async (e) => {
    const tog = e.target.closest("[data-tog-cp]");
    if (tog) {
      const [id, next] = tog.dataset.togCp.split(":");
      await window.DemoCloud?.updateCoupon(id, { active: next === "true" });
    }
    const del = e.target.closest("[data-del-cp]");
    if (del && confirm("حذف الكوبون؟")) await window.DemoCloud?.deleteCoupon(del.dataset.delCp);
  });

  // إعدادات الطلبات
  async function loadOrderSettingsUI() {
    if (!window.DemoCloud?.fetchOrderSettings) return;
    const s = await window.DemoCloud.fetchOrderSettings();
    if (!s) return;
    if (s.whatsappPhone && $("#osWhatsapp")) $("#osWhatsapp").value = s.whatsappPhone;
    if (s.shamCashHolder && $("#osScHolder")) $("#osScHolder").value = s.shamCashHolder;
    if (s.shamCashAccount && $("#osScAccount")) $("#osScAccount").value = s.shamCashAccount;
    if ($("#osDeliveryFee")) $("#osDeliveryFee").value = s.deliveryFee ?? 0;
    if ($("#osServiceFee")) $("#osServiceFee").value = s.serviceFee ?? 0;
    if (s.feeBearer && $("#osFeeBearer")) $("#osFeeBearer").value = s.feeBearer;
    if ($("#osAutoDelete")) $("#osAutoDelete").value = String(s.autoDeleteHours ?? 0);
    if ($("#osEnableSc")) $("#osEnableSc").checked = s.enableShamCash !== false;
    if ($("#osEnableCod")) $("#osEnableCod").checked = s.enableCOD !== false;
  }

  $("#orderSettingsForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = await window.DemoCloud?.saveOrderSettings({
      whatsappPhone: $("#osWhatsapp").value.trim(),
      shamCashHolder: $("#osScHolder").value.trim(),
      shamCashAccount: $("#osScAccount").value.trim(),
      deliveryFee: Number($("#osDeliveryFee").value || 0),
      serviceFee: Number($("#osServiceFee").value || 0),
      feeBearer: $("#osFeeBearer").value,
      autoDeleteHours: Number($("#osAutoDelete").value || 0),
      enableShamCash: $("#osEnableSc").checked,
      enableCOD: $("#osEnableCod").checked
    });
    if (ok) {
      await runAdminAutoCleanup();
      toast("تم حفظ إعدادات الطلبات بنجاح ✅");
    } else {
      toast("فشل الحفظ! تحقق من قواعد Firestore");
    }
  });

  /* ---------- تشغيل لوحة الإدارة ---------- */
  async function boot() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { menuData = JSON.parse(saved); } catch (_) {}
    }
    if (!menuData) {
      try {
        const res = await fetch("data/menu.json?v=" + Date.now(), { cache: "no-store" });
        menuData = await res.json();
      } catch (_) {
        toast("تعذّر تحميل data/menu.json");
        return;
      }
    }
    fillCatSelects();
    renderItems();
    renderCats();
    renderReviews();
    loadOrderSettingsUI();
  }

  boot();
})();
