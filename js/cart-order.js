/* ========== إضافة السلة والطلب المباشر إلى المنيو دون تعديل الملفات الأصلية ========== */
(() => {
  const html = document.documentElement;
  const CART_KEY = "demo-active-cart";
  let cart = [];
  let menuCache = null;

  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); } catch (_) {}

  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (_) {}
    renderCartBar();
  }

  function loadMenuSource() {
    try {
      const live = JSON.parse(localStorage.getItem("demo-menu-live") || "null");
      if (live?.items) menuCache = live;
    } catch (_) {}
    if (!menuCache) {
      fetch("data/menu.json?v=" + Date.now()).then(r => r.json()).then(d => { menuCache = d; }).catch(() => {});
    }
  }
  loadMenuSource();
  window.addEventListener("demo-cloud-menu", (e) => { if (e.detail) menuCache = e.detail; });

  function getOrderedItems() {
    if (!menuCache?.items || !menuCache?.categories) return [];
    const visibleCats = menuCache.categories.filter(c => c.visible !== false);
    const list = [];
    visibleCats.forEach(c => {
      menuCache.items
        .filter(i => i.category === c.id && i.available !== false)
        .sort((x, y) => Number(!!y.featured) - Number(!!x.featured))
        .forEach(i => list.push(i));
    });
    return list;
  }

  // حقن التنسيقات بنفس هوية الشيدر
  const st = document.createElement("style");
  st.textContent = `
    .modal-add-cart-btn {
      width: 100%;
      margin-top: 0.9rem;
      height: 46px;
      border: 0;
      border-radius: 99px;
      background: linear-gradient(145deg, var(--cheddar-light), var(--cheddar-deep));
      color: var(--ink);
      font: 800 0.98rem var(--font-body);
      box-shadow: 0 8px 20px rgba(238, 122, 26, 0.35);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .modal-add-cart-btn:active { transform: scale(0.96); }

    .cart-float-bar {
      position: fixed;
      bottom: 1.25rem;
      left: 50%;
      transform: translateX(-50%) translateY(120%);
      z-index: 64;
      width: min(420px, calc(100% - 144px));
      height: 52px;
      padding: 0 0.55rem 0 1rem;
      border-radius: 99px;
      background: var(--ink);
      color: var(--cream);
      border: 2px solid var(--cheddar);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .cart-float-bar.is-shown {
      transform: translateX(-50%) translateY(0);
    }
    .cart-float-bar__go {
      height: 38px;
      padding: 0 1rem;
      border: 0;
      border-radius: 99px;
      background: var(--cheddar);
      color: var(--ink);
      font: 800 0.85rem var(--font-body);
      cursor: pointer;
      white-space: nowrap;
    }
    .cart-float-bar__clear {
      width: 28px; height: 28px; border-radius: 50%; border: 0;
      background: rgba(255,255,255,0.12); color: #fff; font-size: 0.75rem; cursor: pointer;
    }
  `;
  document.head.appendChild(st);

  // إضافة زر "أضف إلى السلة" داخل نافذة الطبق (#dishModal)
  function injectModalOrderBtn() {
    const footer = document.querySelector("#dishModal .modal__footer");
    if (!footer || document.getElementById("modalAddToCartBtn")) return;

    const btn = document.createElement("button");
    btn.id = "modalAddToCartBtn";
    btn.type = "button";
    btn.className = "modal-add-cart-btn";
    footer.insertAdjacentElement("afterend", btn);

    const updateBtnLabel = () => {
      const isEn = html.lang === "en";
      btn.innerHTML = isEn ? `🛒 Add to Order` : `🛒 أضف إلى الطلب`;
    };
    updateBtnLabel();
    new MutationObserver(updateBtnLabel).observe(html, { attributes: true, attributeFilter: ["lang"] });

    btn.addEventListener("click", () => {
      const counterTxt = document.getElementById("modalCounter")?.textContent || "1 / 1";
      const idx = (parseInt(counterTxt.split("/")[0], 10) || 1) - 1;
      const list = getOrderedItems();
      const dish = list[idx];
      if (!dish) return;

      const existing = cart.find(x => x.id === dish.id);
      if (existing) existing.qty += 1;
      else cart.push({ id: dish.id, name: dish.name, name_en: dish.name_en || dish.name, price: Number(dish.price), qty: 1 });

      saveCart();
      const isEn = html.lang === "en";
      btn.innerHTML = isEn ? `✓ Added!` : `✓ تمت الإضافة للسلة!`;
      setTimeout(updateBtnLabel, 900);
    });
  }

  // شريط السلة العائم أسفل الشاشة
  function renderCartBar() {
    let bar = document.getElementById("cartFloatBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "cartFloatBar";
      bar.className = "cart-float-bar";
      document.body.appendChild(bar);
    }

    const totalQty = cart.reduce((s, i) => s + i.qty, 0);
    if (totalQty === 0) {
      bar.classList.remove("is-shown");
      return;
    }

    const isEn = html.lang === "en";
    const totalAmount = cart.reduce((s, i) => s + (i.price * i.qty), 0);
    const cur = isEn ? (menuCache?.restaurant?.currency_en || "SYP") : (menuCache?.restaurant?.currency || "ل.س");

    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:0.45rem;min-width:0;">
        <button type="button" class="cart-float-bar__clear" id="clearCartBtn" title="Clear">✕</button>
        <div style="font-size:0.82rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          <span>${totalQty} ${isEn ? "items" : "أصناف"}</span> • 
          <span style="color:var(--cheddar-light)">${totalAmount.toLocaleString("en-US")} ${cur}</span>
        </div>
      </div>
      <button type="button" class="cart-float-bar__go" id="proceedCheckoutBtn">
        ${isEn ? "Checkout ←" : "إتمام الطلب ←"}
      </button>
    `;
    bar.classList.add("is-shown");

    document.getElementById("clearCartBtn").onclick = () => { cart = []; saveCart(); };
    document.getElementById("proceedCheckoutBtn").onclick = () => {
      const payload = {
        storeName: menuCache?.restaurant?.name || "YOUR BRAND",
        storeNameEn: menuCache?.restaurant?.name_en || "YOUR BRAND",
        returnUrl: window.location.href,
        orderType: "pickup",
        items: cart.map(({ name, name_en, qty, price }) => ({ name, name_en, qty, price }))
      };
      const jsonStr = JSON.stringify(payload);
      const encoded = btoa(encodeURIComponent(jsonStr).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
      window.location.href = `checkout.html?data=${encodeURIComponent(encoded)}`;
    };
  }

  injectModalOrderBtn();
  renderCartBar();
  new MutationObserver(renderCartBar).observe(html, { attributes: true, attributeFilter: ["lang"] });
})();
