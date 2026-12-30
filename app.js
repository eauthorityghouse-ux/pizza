    const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbwlMX4cR0NoWSvFgRprr7ewbmlKxPVDnshL-Mp9S-tGoVmKy2QutjlmeJyC7sRBjZyk/exec';
    const API_VERSION = 2;
    const CATEGORIES = ['الكل', 'مشروبات ساخنة', 'مشروبات باردة', 'مأكولات', 'حلويات'];

    // State
    let state = {
      rawMaterials: [],
      menuItems: [],
      sales: [],
      audits: [],
      cart: [],
      activeCategory: 'الكل',
      paymentMethod: 'كاش',
      isAdminLoggedIn: false,
      gasUrl: DEFAULT_GAS_URL,
      connectionStatus: 'connecting'
    };
    let salesChartInstance = null;

    // Initialize App
    async function init() {
      document.getElementById('gasUrlInput').value = state.gasUrl;
      state.rawMaterials = [];
      state.menuItems = [];
      state.sales = [];
      state.audits = [];
      updateConnectionBadge();
      renderCategoryPills();
      renderPosProducts();
      renderCart();
      lucide.createIcons();
      try {
        const response = await fetch(state.gasUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const result = await response.json();
        if (result.apiVersion !== API_VERSION) {
          throw new Error('نسخة Apps Script المنشورة قديمة. حدّث Code.gs وأعد نشر إصدار جديد.');
        }
        if (result.ok === false || !result.data) throw new Error('استجابة Apps Script غير صالحة');

        const data = result.data;
        state.rawMaterials = Array.isArray(data.rawMaterials) ? data.rawMaterials : [];
        state.menuItems = Array.isArray(data.menuItems) ? data.menuItems : [];
        state.sales = (Array.isArray(data.sales) ? data.sales : []).map(normalizeSale).reverse();
        state.audits = Array.isArray(data.audits) ? data.audits : [];
        state.connectionStatus = 'connected';
      } catch (error) {
        state.connectionStatus = 'error';
        console.error('تعذر تحميل بيانات النظام من Apps Script:', error);
        const message = error.message.includes('نسخة Apps Script المنشورة قديمة')
          ? error.message
          : 'تعذر الاتصال بـ Apps Script. تحقق من نشره وإتاحة الوصول إليه.';
        showToast(message, 'error');
      }
      updateConnectionBadge();
      renderPosProducts();
      renderMaterialsTable();
      renderMenuTable();
      renderReports();
      renderAuditTable();
    }

    function updateConnectionBadge() {
      const dot = document.getElementById('connectionDot');
      const text = document.getElementById('connectionText');
      if (state.connectionStatus === 'connected') {
        dot.className = 'w-2 h-2 rounded-full bg-emerald-500 inline-block';
        text.textContent = 'متصل بـ Google Sheets';
      } else if (state.connectionStatus === 'connecting') {
        dot.className = 'w-2 h-2 rounded-full bg-amber-500 inline-block';
        text.textContent = 'جارٍ الاتصال بـ Google Sheets';
      } else {
        dot.className = 'w-2 h-2 rounded-full bg-rose-500 inline-block';
        text.textContent = 'فشل الاتصال بـ Google Sheets';
      }
    }

    function normalizeSale(sale) {
      let items = sale.items;
      if (typeof items === 'string') {
        try {
          items = JSON.parse(items);
        } catch (error) {
          console.error('تعذر قراءة أصناف الفاتورة:', error);
          items = [];
        }
      }
      return {
        ...sale,
        items: Array.isArray(items) ? items : [],
        subtotal: Number(sale.subtotal) || 0,
        discount: Number(sale.discount) || 0,
        tax: Number(sale.tax) || 0,
        total: Number(sale.total) || 0
      };
    }

    async function sendToAppsScript(payload) {
      try {
        const response = await fetch(state.gasUrl, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!response.ok || !result || result.apiVersion !== API_VERSION || result.action !== payload.action) {
          throw new Error('نسخة Apps Script المنشورة لا تدعم هذه العملية. حدّث Code.gs وأعد نشر إصدار جديد.');
        }
        if (result.ok === false && payload.action !== 'login') {
          throw new Error(result.error || `HTTP ${response.status}`);
        }
        state.connectionStatus = 'connected';
        updateConnectionBadge();
        return result;
      } catch (error) {
        state.connectionStatus = 'error';
        updateConnectionBadge();
        throw error;
      }
    }

    // Toast Helper
    function showToast(message, type = 'success') {
      const container = document.getElementById('toastContainer');
      const toast = document.createElement('div');
      const colors = {
        success: 'bg-slate-900 text-white border-emerald-500',
        error: 'bg-rose-600 text-white border-rose-700',
        info: 'bg-indigo-600 text-white border-indigo-700'
      };
      toast.className = `toast-enter pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border-r-4 text-sm font-bold ${colors[type] || colors.success}`;
      toast.innerHTML = `<span>${message}</span>`;
      container.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.2s ease';
        setTimeout(() => toast.remove(), 200);
      }, 3000);
    }

    // Modal Helpers
    function openModal(id) {
      const el = document.getElementById(id);
      el.classList.remove('hidden');
      el.classList.add('flex');
      lucide.createIcons();
    }
    function closeModal(id) {
      const el = document.getElementById(id);
      el.classList.add('hidden');
      el.classList.remove('flex');
    }

    // View Switching
    function switchView(view) {
      const posView = document.getElementById('posView');
      const adminView = document.getElementById('adminView');
      const navPos = document.getElementById('navPosBtn');
      const navAdmin = document.getElementById('navAdminBtn');
      const navPosM = document.getElementById('navPosBtnMobile');
      const navAdminM = document.getElementById('navAdminBtnMobile');

      if (view === 'pos') {
        posView.classList.remove('hidden');
        adminView.classList.add('hidden');
        navPos.className = 'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all bg-white text-slate-900 shadow-sm';
        navAdmin.className = 'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all text-slate-600 hover:text-slate-900';
        navPosM.className = 'flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white shadow-sm';
        navAdminM.className = 'flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200';
        renderPosProducts();
      } else {
        posView.classList.add('hidden');
        adminView.classList.remove('hidden');
        navAdmin.className = 'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all bg-white text-slate-900 shadow-sm';
        navPos.className = 'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all text-slate-600 hover:text-slate-900';
        navAdminM.className = 'flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white shadow-sm';
        navPosM.className = 'flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200';
        renderMaterialsTable();
        renderMenuTable();
        renderReports();
        renderAuditTable();
      }
      lucide.createIcons();
    }

    function requestAdminView() {
      if (state.isAdminLoggedIn) {
        switchView('admin');
      } else {
        document.getElementById('loginError').classList.add('hidden');
        openModal('loginModal');
      }
    }

    function togglePasswordVisibility() {
      const inp = document.getElementById('loginPassword');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    }

    async function handleAdminLogin(e) {
      e.preventDefault();
      const user = document.getElementById('loginUsername').value.trim();
      const pass = document.getElementById('loginPassword').value.trim();
      const err = document.getElementById('loginError');

      if (!user || !pass) {
        err.textContent = 'يرجى إدخال اسم المستخدم وكلمة المرور';
        err.classList.remove('hidden');
        return;
      }

      try {
        const result = await sendToAppsScript({ action: 'login', username: user, password: pass });
        if (!result.ok) {
          err.textContent = 'اسم المستخدم أو كلمة المرور غير صحيحة';
          err.classList.remove('hidden');
          return;
        }
      } catch (error) {
        console.error('تعذر التحقق من بيانات المدير:', error);
        err.textContent = 'تعذر الاتصال بالخادم للتحقق من بيانات الدخول';
        err.classList.remove('hidden');
        return;
      }

      state.isAdminLoggedIn = true;
      document.getElementById('logoutBtn').classList.remove('hidden');
      document.getElementById('logoutBtn').classList.add('flex');
      closeModal('loginModal');
      switchView('admin');
      showToast('تم تسجيل الدخول إلى لوحة التحكم بنجاح');
    }

    function logoutAdmin() {
      state.isAdminLoggedIn = false;
      document.getElementById('logoutBtn').classList.add('hidden');
      document.getElementById('logoutBtn').classList.remove('flex');
      switchView('pos');
      showToast('تم تسجيل الخروج', 'info');
    }

    // ==================== POS LOGIC ====================
    function renderCategoryPills() {
      const container = document.getElementById('posCategoryPills');
      container.innerHTML = CATEGORIES.map(cat => {
        const active = cat === state.activeCategory;
        return `<button onclick="selectCategory('${cat}')" class="shrink-0 px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-all border ${active ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">${cat}</button>`;
      }).join('');
    }

    function selectCategory(cat) {
      state.activeCategory = cat;
      renderCategoryPills();
      renderPosProducts();
    }

    function renderPosProducts() {
      const grid = document.getElementById('posProductsGrid');
      const empty = document.getElementById('posEmptyState');
      const search = document.getElementById('posSearchInput').value.trim().toLowerCase();

      const filtered = state.menuItems.filter(item => {
        const matchCat = state.activeCategory === 'الكل' || item.category === state.activeCategory;
        const matchSearch = item.name.toLowerCase().includes(search);
        return matchCat && matchSearch;
      });

      if (filtered.length === 0) {
        grid.innerHTML = '';
        empty.classList.remove('hidden');
        return;
      }
      empty.classList.add('hidden');

      grid.innerHTML = filtered.map(item => `
        <button onclick="${item.available ? `addToCart('${item.id}')` : ''}" ${!item.available ? 'disabled' : ''} class="group text-right bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 transition-all shadow-sm ${item.available ? 'hover:border-indigo-500 hover:shadow-md active:scale-[0.98] cursor-pointer' : 'opacity-60 cursor-not-allowed'}">
          <div class="w-full flex items-start justify-between gap-2">
            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${item.available ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">
              ${item.available ? 'متاح' : 'غير متاح'}
            </span>
            <span class="text-[10px] font-semibold text-slate-400 truncate">${item.category}</span>
          </div>
          <div>
            <h3 class="font-extrabold text-slate-900 text-sm sm:text-base leading-snug group-hover:text-indigo-700 transition-colors">${item.name}</h3>
          </div>
          <div class="w-full flex items-center justify-between pt-2 border-t border-slate-100">
            <span class="font-extrabold text-indigo-700 text-base">${Number(item.price).toFixed(2)} <span class="text-xs font-bold text-slate-500">ج.م</span></span>
            <span class="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-indigo-600 group-hover:text-white text-slate-600 flex items-center justify-center transition-colors">
              <i data-lucide="plus" class="w-4 h-4"></i>
            </span>
          </div>
        </button>
      `).join('');
      lucide.createIcons();
    }

    function addToCart(itemId) {
      const item = state.menuItems.find(i => i.id === itemId);
      if (!item) return;
      const existing = state.cart.find(c => c.id === itemId);
      if (existing) {
        existing.qty += 1;
      } else {
        state.cart.push({ id: item.id, name: item.name, price: Number(item.price), qty: 1 });
      }
      renderCart();
    }

    function changeCartQty(itemId, delta) {
      const idx = state.cart.findIndex(c => c.id === itemId);
      if (idx === -1) return;
      state.cart[idx].qty += delta;
      if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
      renderCart();
    }

    function removeFromCart(itemId) {
      state.cart = state.cart.filter(c => c.id !== itemId);
      renderCart();
    }

    function clearCart() {
      state.cart = [];
      document.getElementById('cartDiscountInput').value = 0;
      document.getElementById('cartTaxInput').value = 0;
      document.getElementById('cartNoteInput').value = '';
      renderCart();
    }

    function setPaymentMethod(method) {
      state.paymentMethod = method;
      const cashBtn = document.getElementById('payCashBtn');
      const cardBtn = document.getElementById('payCardBtn');
      if (method === 'كاش') {
        cashBtn.className = 'flex items-center justify-center gap-2 py-2 rounded-xl border-2 border-indigo-600 bg-indigo-50 text-indigo-700 font-bold text-sm transition-all';
        cardBtn.className = 'flex items-center justify-center gap-2 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-sm hover:bg-slate-50 transition-all';
      } else {
        cardBtn.className = 'flex items-center justify-center gap-2 py-2 rounded-xl border-2 border-indigo-600 bg-indigo-50 text-indigo-700 font-bold text-sm transition-all';
        cashBtn.className = 'flex items-center justify-center gap-2 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold text-sm hover:bg-slate-50 transition-all';
      }
    }

    function renderCart() {
      const container = document.getElementById('cartItemsContainer');
      const badge = document.getElementById('cartCountBadge');
      const totalItems = state.cart.reduce((s, i) => s + i.qty, 0);
      badge.textContent = totalItems;

      if (state.cart.length === 0) {
        container.innerHTML = `
          <div class="h-full flex flex-col items-center justify-center text-center py-8 text-slate-400">
            <i data-lucide="shopping-cart" class="w-10 h-10 mb-2 opacity-40"></i>
            <p class="text-sm font-bold text-slate-500">السلة فارغة</p>
            <p class="text-xs mt-1">اضغط على أي صنف لإضافته للفاتورة</p>
          </div>
        `;
      } else {
        container.innerHTML = state.cart.map(c => `
          <div class="flex items-center justify-between gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
            <div class="min-w-0 flex-1">
              <p class="text-sm font-bold text-slate-900 truncate">${c.name}</p>
              <p class="text-xs text-slate-500 font-semibold">${(c.price * c.qty).toFixed(2)} ج.م</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button onclick="changeCartQty('${c.id}', -1)" class="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold">-</button>
              <span class="w-6 text-center text-sm font-extrabold">${c.qty}</span>
              <button onclick="changeCartQty('${c.id}', 1)" class="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 font-bold">+</button>
              <button onclick="removeFromCart('${c.id}')" class="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 flex items-center justify-center mr-1">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        `).join('');
      }
      updateCartTotals();
      lucide.createIcons();
    }

    function updateCartTotals() {
      const subtotal = state.cart.reduce((s, i) => s + (i.price * i.qty), 0);
      const discount = Math.max(0, parseFloat(document.getElementById('cartDiscountInput').value) || 0);
      const taxPct = Math.max(0, parseFloat(document.getElementById('cartTaxInput').value) || 0);
      const afterDiscount = Math.max(0, subtotal - discount);
      const taxAmt = afterDiscount * (taxPct / 100);
      const grandTotal = afterDiscount + taxAmt;

      document.getElementById('cartSubtotalText').textContent = `${subtotal.toFixed(2)} ج.م`;
      document.getElementById('cartDiscountText').textContent = `- ${discount.toFixed(2)} ج.م`;
      document.getElementById('cartTaxText').textContent = `${taxAmt.toFixed(2)} ج.م`;
      document.getElementById('cartTotalText').textContent = `${grandTotal.toFixed(2)} ج.م`;
      return { subtotal, discount, taxAmt, grandTotal };
    }

    async function completeSale() {
      if (state.cart.length === 0) {
        showToast('لا يمكن إتمام البيع، السلة فارغة!', 'error');
        return;
      }
      const { subtotal, discount, taxAmt, grandTotal } = updateCartTotals();
      const note = document.getElementById('cartNoteInput').value.trim();

      const sale = {
        id: 'INV-' + Date.now(),
        date: new Date().toISOString(),
        items: JSON.parse(JSON.stringify(state.cart)),
        subtotal, discount, tax: taxAmt, total: grandTotal,
        paymentMethod: state.paymentMethod,
        note
      };

      const stockById = new Map();
      // Deduct linked raw material stock automatically
      state.cart.forEach(cartItem => {
        const menuObj = state.menuItems.find(m => m.id === cartItem.id);
        if (menuObj && menuObj.recipeMatId && menuObj.recipeQty > 0) {
          const mat = state.rawMaterials.find(r => r.id === menuObj.recipeMatId);
          if (mat) {
            const current = stockById.get(mat.id) || mat;
            stockById.set(mat.id, {
              ...mat,
              qty: Math.max(0, Number((current.qty - (menuObj.recipeQty * cartItem.qty)).toFixed(2)))
            });
          }
        }
      });
      const stockUpdates = Array.from(stockById.values());

      try {
        await sendToAppsScript({ action: 'completeSale', sale, materials: stockUpdates });
      } catch (error) {
        console.error('تعذر حفظ الفاتورة في Apps Script:', error);
        showToast('تعذر حفظ البيع على الخادم؛ لم يتم إتمام الفاتورة.', 'error');
        return;
      }

      stockUpdates.forEach(updated => {
        const index = state.rawMaterials.findIndex(material => material.id === updated.id);
        if (index !== -1) state.rawMaterials[index] = updated;
      });
      state.sales.unshift(sale);

      clearCart();
      openReceiptModal(sale);
      showToast(`تم تسجيل الفاتورة ${sale.id} بنجاح`);
    }

    function openReceiptModal(sale) {
      const area = document.getElementById('receiptPrintArea');
      const d = new Date(sale.date);
      const dateStr = d.toLocaleDateString('ar-EG') + ' ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

      area.innerHTML = `
        <div class="text-center border-b border-dashed border-slate-400 pb-3 mb-3">
          <h2 class="text-base font-extrabold text-slate-900">كاشير برو | POS</h2>
          <p class="text-[11px] text-slate-500">فاتورة ضريبية مبسطة</p>
          <p class="text-[11px] mt-1 font-bold">رقم الطلب: ${sale.id}</p>
          <p class="text-[10px] text-slate-500">${dateStr}</p>
        </div>
        <table class="w-full text-[11px] mb-3">
          <thead class="border-b border-slate-300">
            <tr>
              <th class="text-right pb-1">الصنف</th>
              <th class="text-center pb-1">الكمية</th>
              <th class="text-left pb-1">السعر</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-dotted divide-slate-200">
            ${sale.items.map(i => `
              <tr>
                <td class="py-1 font-semibold">${i.name}</td>
                <td class="py-1 text-center">${i.qty}</td>
                <td class="py-1 text-left">${(i.price * i.qty).toFixed(2)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="border-t border-dashed border-slate-400 pt-2 space-y-1 text-[11px]">
          <div class="flex justify-between"><span>المجموع الفرعي:</span><span>${sale.subtotal.toFixed(2)} ج.م</span></div>
          ${sale.discount > 0 ? `<div class="flex justify-between"><span>الخصم:</span><span>-${sale.discount.toFixed(2)} ج.م</span></div>` : ''}
          ${sale.tax > 0 ? `<div class="flex justify-between"><span>الضريبة:</span><span>${sale.tax.toFixed(2)} ج.م</span></div>` : ''}
          <div class="flex justify-between text-sm font-extrabold pt-1 border-t border-slate-300"><span>الإجمالي:</span><span>${sale.total.toFixed(2)} ج.م</span></div>
          <div class="flex justify-between pt-1"><span>طريقة الدفع:</span><span class="font-bold">${sale.paymentMethod}</span></div>
          ${sale.note ? `<div class="pt-1 text-slate-600">ملاحظة: ${sale.note}</div>` : ''}
        </div>
        <div class="text-center mt-4 pt-2 border-t border-dashed border-slate-300 text-[10px] text-slate-500">
          شكراً لزيارتكم! نتمنى لكم يوماً سعيداً
        </div>
      `;
      openModal('receiptModal');
    }

    // ==================== ADMIN TABS ====================
    function switchAdminTab(tabName) {
      document.querySelectorAll('.admin-tab-panel').forEach(p => p.classList.add('hidden'));
      document.getElementById(`tab-${tabName}`).classList.remove('hidden');

      document.querySelectorAll('.admin-tab-btn').forEach(btn => {
        if (btn.dataset.tab === tabName) {
          btn.className = 'admin-tab-btn shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all bg-white text-slate-900 shadow-sm';
        } else {
          btn.className = 'admin-tab-btn shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all text-slate-600 hover:text-slate-900';
        }
      });

      if (tabName === 'reports') renderReports();
      if (tabName === 'audit') renderAuditTable();
      lucide.createIcons();
    }

    // TAB 1: RAW MATERIALS
    function getStockBadge(qty, minQty) {
      if (qty <= 0) return '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">نفذ</span>';
      if (qty <= minQty) return '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">قارب على النفاد</span>';
      return '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">متوفر</span>';
    }

    function renderMaterialsTable() {
      const body = document.getElementById('materialsTableBody');
      const search = document.getElementById('materialsSearch').value.trim().toLowerCase();
      const filtered = state.rawMaterials.filter(m => m.name.toLowerCase().includes(search));

      body.innerHTML = filtered.map(m => `
        <tr class="hover:bg-slate-50/70">
          <td class="px-4 py-3 font-bold text-slate-900">${m.name}</td>
          <td class="px-4 py-3 font-extrabold text-slate-800">${m.qty}</td>
          <td class="px-4 py-3 text-slate-600">${m.unit}</td>
          <td class="px-4 py-3 text-slate-600">${m.minQty}</td>
          <td class="px-4 py-3 text-slate-600">${Number(m.cost).toFixed(2)} ج.م</td>
          <td class="px-4 py-3">${getStockBadge(m.qty, m.minQty)}</td>
          <td class="px-4 py-3 text-center">
            <div class="flex items-center justify-center gap-1">
              <button onclick="openMaterialModal('${m.id}')" class="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"><i data-lucide="edit-2" class="w-4 h-4"></i></button>
              <button onclick="deleteMaterial('${m.id}')" class="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </div>
          </td>
        </tr>
      `).join('') || '<tr><td colspan="7" class="text-center py-8 text-slate-400 font-semibold">لا توجد مواد خام</td></tr>';
      lucide.createIcons();
    }

    function openMaterialModal(id = null) {
      document.getElementById('matError').classList.add('hidden');
      if (id) {
        const m = state.rawMaterials.find(x => x.id === id);
        document.getElementById('materialModalTitle').textContent = 'تعديل مادة خام';
        document.getElementById('matId').value = m.id;
        document.getElementById('matName').value = m.name;
        document.getElementById('matQty').value = m.qty;
        document.getElementById('matUnit').value = m.unit;
        document.getElementById('matMin').value = m.minQty;
        document.getElementById('matCost').value = m.cost;
      } else {
        document.getElementById('materialModalTitle').textContent = 'إضافة مادة خام';
        document.getElementById('matId').value = '';
        document.getElementById('matName').value = '';
        document.getElementById('matQty').value = '';
        document.getElementById('matUnit').value = 'كجم';
        document.getElementById('matMin').value = '';
        document.getElementById('matCost').value = '';
      }
      openModal('materialModal');
    }

    async function saveMaterial(e) {
      e.preventDefault();
      const id = document.getElementById('matId').value;
      const name = document.getElementById('matName').value.trim();
      const qty = parseFloat(document.getElementById('matQty').value);
      const unit = document.getElementById('matUnit').value;
      const minQty = parseFloat(document.getElementById('matMin').value);
      const cost = parseFloat(document.getElementById('matCost').value);
      const err = document.getElementById('matError');

      if (!name || isNaN(qty) || qty < 0 || isNaN(minQty) || minQty < 0 || isNaN(cost) || cost < 0) {
        err.textContent = 'يرجى التأكد من ملء جميع الحقول وعدم إدخال أرقام سالبة.';
        err.classList.remove('hidden');
        return;
      }

      const material = { id: id || 'mat-' + Date.now(), name, qty, unit, minQty, cost };
      try {
        await sendToAppsScript({ action: 'saveMaterial', material });
      } catch (error) {
        console.error('تعذر حفظ المادة الخام:', error);
        err.textContent = 'تعذر حفظ المادة على الخادم. حاول مرة أخرى.';
        err.classList.remove('hidden');
        return;
      }
      const idx = state.rawMaterials.findIndex(item => item.id === material.id);
      if (idx === -1) state.rawMaterials.push(material);
      else state.rawMaterials[idx] = material;
      closeModal('materialModal');
      renderMaterialsTable();
      renderAuditTable();
      renderPosProducts();
      showToast(id ? 'تم تحديث المادة الخام' : 'تمت إضافة المادة الخام');
    }

    async function deleteMaterial(id) {
      try {
        await sendToAppsScript({ action: 'deleteMaterial', id });
      } catch (error) {
        console.error('تعذر حذف المادة الخام:', error);
        showToast('تعذر حذف المادة من الخادم.', 'error');
        return;
      }
      state.rawMaterials = state.rawMaterials.filter(x => x.id !== id);
      renderMaterialsTable();
      renderAuditTable();
      showToast('تم حذف المادة الخام', 'info');
    }

    // TAB 2: MENU ITEMS
    function renderMenuTable() {
      const body = document.getElementById('menuTableBody');
      const search = document.getElementById('menuSearch').value.trim().toLowerCase();
      const filtered = state.menuItems.filter(i => i.name.toLowerCase().includes(search));

      body.innerHTML = filtered.map(i => {
        const mat = state.rawMaterials.find(m => m.id === i.recipeMatId);
        const recipeText = mat ? `${mat.name} (${i.recipeQty} ${mat.unit})` : '<span class="text-slate-400">غير مرتبط</span>';
        return `
          <tr class="hover:bg-slate-50/70">
            <td class="px-4 py-3 font-bold text-slate-900">${i.name}</td>
            <td class="px-4 py-3 text-slate-600">${i.category}</td>
            <td class="px-4 py-3 font-extrabold text-indigo-700">${Number(i.price).toFixed(2)} ج.م</td>
            <td class="px-4 py-3 text-xs font-semibold text-slate-600">${recipeText}</td>
            <td class="px-4 py-3">
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${i.available ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">
                ${i.available ? 'متاح' : 'غير متاح'}
              </span>
            </td>
            <td class="px-4 py-3 text-center">
              <div class="flex items-center justify-center gap-1">
                <button onclick="openMenuModal('${i.id}')" class="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"><i data-lucide="edit-2" class="w-4 h-4"></i></button>
                <button onclick="deleteMenuItem('${i.id}')" class="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
              </div>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="6" class="text-center py-8 text-slate-400 font-semibold">لا توجد أصناف</td></tr>';
      lucide.createIcons();
    }

    function openMenuModal(id = null) {
      document.getElementById('menuError').classList.add('hidden');
      const matSelect = document.getElementById('menuRecipeMat');
      matSelect.innerHTML = '<option value="">بدون ربط</option>' + state.rawMaterials.map(m => `<option value="${m.id}">${m.name} (${m.unit})</option>`).join('');

      if (id) {
        const i = state.menuItems.find(x => x.id === id);
        document.getElementById('menuModalTitle').textContent = 'تعديل صنف';
        document.getElementById('menuId').value = i.id;
        document.getElementById('menuName').value = i.name;
        document.getElementById('menuCategory').value = i.category;
        document.getElementById('menuPrice').value = i.price;
        document.getElementById('menuAvailable').checked = i.available;
        document.getElementById('menuRecipeMat').value = i.recipeMatId || '';
        document.getElementById('menuRecipeQty').value = i.recipeQty || '';
      } else {
        document.getElementById('menuModalTitle').textContent = 'إضافة صنف للمنيو';
        document.getElementById('menuId').value = '';
        document.getElementById('menuName').value = '';
        document.getElementById('menuCategory').value = 'مشروبات ساخنة';
        document.getElementById('menuPrice').value = '';
        document.getElementById('menuAvailable').checked = true;
        document.getElementById('menuRecipeMat').value = '';
        document.getElementById('menuRecipeQty').value = '';
      }
      openModal('menuModal');
    }

    async function saveMenuItem(e) {
      e.preventDefault();
      const id = document.getElementById('menuId').value;
      const name = document.getElementById('menuName').value.trim();
      const category = document.getElementById('menuCategory').value;
      const price = parseFloat(document.getElementById('menuPrice').value);
      const available = document.getElementById('menuAvailable').checked;
      const recipeMatId = document.getElementById('menuRecipeMat').value;
      const recipeQty = parseFloat(document.getElementById('menuRecipeQty').value) || 0;

      if (!name || isNaN(price) || price <= 0) {
        const err = document.getElementById('menuError');
        err.textContent = 'يرجى إدخال اسم الصنف وسعر بيع صحيح أكبر من صفر.';
        err.classList.remove('hidden');
        return;
      }

      const menuItem = {
        id: id || 'item-' + Date.now(),
        name, category, price, available, recipeMatId, recipeQty
      };
      const err = document.getElementById('menuError');
      try {
        await sendToAppsScript({ action: 'saveMenuItem', menuItem });
      } catch (error) {
        console.error('تعذر حفظ صنف المنيو:', error);
        err.textContent = 'تعذر حفظ الصنف على الخادم. حاول مرة أخرى.';
        err.classList.remove('hidden');
        return;
      }
      const idx = state.menuItems.findIndex(item => item.id === menuItem.id);
      if (idx === -1) state.menuItems.push(menuItem);
      else state.menuItems[idx] = menuItem;
      closeModal('menuModal');
      renderMenuTable();
      renderPosProducts();
      showToast(id ? 'تم تحديث الصنف' : 'تمت إضافة الصنف للمنيو');
    }

    async function deleteMenuItem(id) {
      try {
        await sendToAppsScript({ action: 'deleteMenuItem', id });
      } catch (error) {
        console.error('تعذر حذف صنف المنيو:', error);
        showToast('تعذر حذف الصنف من الخادم.', 'error');
        return;
      }
      state.menuItems = state.menuItems.filter(x => x.id !== id);
      renderMenuTable();
      renderPosProducts();
      showToast('تم حذف الصنف', 'info');
    }

    // TAB 3: REPORTS
    function renderReports() {
      const dateFilter = document.getElementById('reportDateFilter').value;
      const search = document.getElementById('salesSearchInput').value.trim().toLowerCase();

      const filtered = state.sales.filter(s => {
        const matchDate = !dateFilter || s.date.startsWith(dateFilter);
        const matchSearch = s.id.toLowerCase().includes(search) || s.paymentMethod.toLowerCase().includes(search);
        return matchDate && matchSearch;
      });

      const totalSales = filtered.reduce((s, x) => s + x.total, 0);
      const count = filtered.length;
      const avg = count ? totalSales / count : 0;
      const todayStr = new Date().toISOString().slice(0, 10);
      const todaySales = state.sales.filter(s => s.date.startsWith(todayStr)).reduce((s, x) => s + x.total, 0);

      document.getElementById('kpiTotalSales').textContent = `${totalSales.toFixed(2)} ج.م`;
      document.getElementById('kpiOrderCount').textContent = count;
      document.getElementById('kpiAvgOrder').textContent = `${avg.toFixed(2)} ج.م`;
      document.getElementById('kpiTodaySales').textContent = `${todaySales.toFixed(2)} ج.م`;

      const body = document.getElementById('salesHistoryBody');
      body.innerHTML = filtered.map(s => {
        const d = new Date(s.date).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
        const itemsSummary = s.items.map(i => `${i.name} ×${i.qty}`).join('، ');
        return `
          <tr class="hover:bg-slate-50/70">
            <td class="px-4 py-3 font-extrabold text-slate-900">${s.id}</td>
            <td class="px-4 py-3 text-xs text-slate-600">${d}</td>
            <td class="px-4 py-3 text-xs text-slate-700 max-w-xs truncate">${itemsSummary}</td>
            <td class="px-4 py-3"><span class="px-2 py-0.5 rounded-md bg-slate-100 text-xs font-bold">${s.paymentMethod}</span></td>
            <td class="px-4 py-3 font-extrabold text-emerald-700">${s.total.toFixed(2)} ج.م</td>
            <td class="px-4 py-3 text-center">
              <button onclick='openReceiptModal(${JSON.stringify(s).replace(/'/g, "&#39;")})' class="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50" title="طباعة الفاتورة">
                <i data-lucide="printer" class="w-4 h-4"></i>
              </button>
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="6" class="text-center py-8 text-slate-400 font-semibold">لا توجد مبيعات مطابقة</td></tr>';

      // Render Chart.js
      const ctx = document.getElementById('salesChart').getContext('2d');
      if (salesChartInstance) salesChartInstance.destroy();
      const chartData = [...filtered].slice(0, 10).reverse();
      salesChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: chartData.map(s => s.id),
          datasets: [{
            label: 'إجمالي الفاتورة (ج.م)',
            data: chartData.map(s => s.total),
            backgroundColor: '#4f46e5',
            borderRadius: 8,
            maxBarThickness: 42
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true } }
        }
      });
      lucide.createIcons();
    }

    // TAB 4: INVENTORY AUDIT
    function renderAuditTable() {
      const body = document.getElementById('auditTableBody');
      body.innerHTML = state.rawMaterials.map(m => `
        <tr data-mat-id="${m.id}">
          <td class="px-4 py-3 font-bold text-slate-900">${m.name} <span class="text-xs text-slate-400">(${m.unit})</span></td>
          <td class="px-4 py-3 font-extrabold text-slate-700">${m.qty}</td>
          <td class="px-4 py-3">
            <input type="number" step="0.01" min="0" value="${m.qty}" oninput="updateAuditVariance('${m.id}', ${m.qty}, this.value)" class="audit-actual-input w-28 px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </td>
          <td id="variance-${m.id}" class="px-4 py-3 font-extrabold text-slate-500">0</td>
          <td class="px-4 py-3">
            <input type="text" placeholder="مثال: تالف، هدر، خطأ إدخال..." class="audit-reason-input w-full min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </td>
        </tr>
      `).join('');

      const histBody = document.getElementById('auditHistoryBody');
      histBody.innerHTML = state.audits.map(a => `
        <tr>
          <td class="px-4 py-2.5 text-xs text-slate-600">${new Date(a.date).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}</td>
          <td class="px-4 py-2.5 font-bold text-slate-800">${a.materialName}</td>
          <td class="px-4 py-2.5">${a.systemQty}</td>
          <td class="px-4 py-2.5 font-bold">${a.actualQty}</td>
          <td class="px-4 py-2.5 font-extrabold ${a.variance < 0 ? 'text-rose-600' : a.variance > 0 ? 'text-emerald-600' : 'text-slate-500'}">${a.variance > 0 ? '+' : ''}${a.variance}</td>
          <td class="px-4 py-2.5 text-xs text-slate-600">${a.reason}</td>
        </tr>
      `).join('') || '<tr><td colspan="6" class="text-center py-6 text-slate-400 text-xs font-semibold">لا يوجد سجل جرد سابق</td></tr>';
    }

    function updateAuditVariance(matId, sysQty, actualVal) {
      const actual = parseFloat(actualVal);
      const cell = document.getElementById(`variance-${matId}`);
      if (isNaN(actual) || actual < 0) {
        cell.textContent = 'قيمة غير صالحة';
        cell.className = 'px-4 py-3 font-bold text-rose-600 text-xs';
        return;
      }
      const diff = Number((actual - sysQty).toFixed(2));
      cell.textContent = diff > 0 ? `+${diff}` : `${diff}`;
      cell.className = `px-4 py-3 font-extrabold ${diff < 0 ? 'text-rose-600' : diff > 0 ? 'text-emerald-600' : 'text-slate-500'}`;
    }

    async function commitInventoryAudit() {
      const rows = document.querySelectorAll('#auditTableBody tr');
      const logs = [];
      const stockUpdates = [];
      let hasInvalid = false;

      rows.forEach(row => {
        const matId = row.dataset.matId;
        const mat = state.rawMaterials.find(m => m.id === matId);
        const actual = parseFloat(row.querySelector('.audit-actual-input').value);
        const reason = row.querySelector('.audit-reason-input').value.trim();

        if (isNaN(actual) || actual < 0) {
          hasInvalid = true;
          return;
        }
        const variance = Number((actual - mat.qty).toFixed(2));
        if (variance !== 0) {
          logs.push({
            date: new Date().toISOString(),
            materialName: mat.name,
            systemQty: mat.qty,
            actualQty: actual,
            variance,
            reason: reason || 'تسوية جرد'
          });
          stockUpdates.push({ ...mat, qty: actual });
        }
      });

      if (hasInvalid) {
        showToast('يرجى التأكد من عدم وجود كميات سالبة في الجرد', 'error');
        return;
      }
      if (logs.length === 0) {
        showToast('لا توجد فروقات لتحديثها', 'info');
        return;
      }

      try {
        await sendToAppsScript({ action: 'commitAudit', logs, materials: stockUpdates });
      } catch (error) {
        console.error('تعذر حفظ الجرد في Apps Script:', error);
        showToast('تعذر حفظ الجرد على الخادم. لم يتم اعتماد التعديلات.', 'error');
        return;
      }
      stockUpdates.forEach(updated => {
        const index = state.rawMaterials.findIndex(material => material.id === updated.id);
        if (index !== -1) state.rawMaterials[index] = updated;
      });
      state.audits.unshift(...logs);
      renderAuditTable();
      renderMaterialsTable();
      showToast(`تم اعتماد الجرد وتحديث ${logs.length} مادة خام`);
    }

    // Settings & Utilities
    async function saveGasUrl() {
      const url = document.getElementById('gasUrlInput').value.trim();
      if (!url) {
        showToast('رابط Apps Script مطلوب للاتصال بالنظام.', 'error');
        return;
      }
      state.gasUrl = url;
      state.connectionStatus = 'connecting';
      updateConnectionBadge();
      closeModal('settingsModal');
      await init();
    }

    function copyGasCode() {
      const text = document.getElementById('gasCodeSnippet').innerText;
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('تم نسخ كود Apps Script بنجاح');
    }

    window.addEventListener('DOMContentLoaded', init);
