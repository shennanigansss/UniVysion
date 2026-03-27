// ============================================================
// TOAST NOTIFICATIONS
// ============================================================
function showToast(message, type = 'info', duration = 3500) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(30px)';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ============================================================
// CART MANAGER (localStorage cache + Supabase sync)
// ============================================================
const Cart = {
  _cache: [],

  async load(userId) {
    if (!userId) { this._cache = JSON.parse(localStorage.getItem('uv_cart') || '[]'); return this._cache; }
    try {
      const { data } = await sb.from('cart')
        .select('*, uniform:uniforms(*)')
        .eq('buyer_id', userId);
      this._cache = data || [];
      return this._cache;
    } catch { return []; }
  },

  async add(userId, uniform) {
    if (!userId) {
      const existing = this._cache.find(i => i.uniform_id === uniform.id);
      if (existing) existing.quantity++;
      else this._cache.push({ uniform_id: uniform.id, quantity: 1, uniform });
      localStorage.setItem('uv_cart', JSON.stringify(this._cache));
      this._updateCount();
      showToast(`${uniform.title} added to cart`, 'success');
      return;
    }
    const { error } = await sb.from('cart').upsert(
      { buyer_id: userId, uniform_id: uniform.id, quantity: 1 },
      { onConflict: 'buyer_id,uniform_id', ignoreDuplicates: false }
    );
    if (error) { showToast('Failed to add to cart', 'error'); return; }
    await this.load(userId);
    this._updateCount();
    showToast(`${uniform.title} added to cart`, 'success');
  },

  async remove(userId, uniformId) {
    if (!userId) {
      this._cache = this._cache.filter(i => i.uniform_id !== uniformId);
      localStorage.setItem('uv_cart', JSON.stringify(this._cache));
      this._updateCount();
      return;
    }
    await sb.from('cart').delete().eq('buyer_id', userId).eq('uniform_id', uniformId);
    await this.load(userId);
    this._updateCount();
  },

  async updateQty(userId, uniformId, qty) {
    if (qty < 1) { await this.remove(userId, uniformId); return; }
    if (!userId) {
      const item = this._cache.find(i => i.uniform_id === uniformId);
      if (item) item.quantity = qty;
      localStorage.setItem('uv_cart', JSON.stringify(this._cache));
      return;
    }
    await sb.from('cart').update({ quantity: qty }).eq('buyer_id', userId).eq('uniform_id', uniformId);
    await this.load(userId);
  },

  getItems() { return this._cache; },

  getTotal() {
    return this._cache.reduce((sum, item) => {
      const price = item.uniform?.price || 0;
      return sum + price * (item.quantity || 1);
    }, 0);
  },

  getCount() {
    return this._cache.reduce((sum, item) => sum + (item.quantity || 1), 0);
  },

  _updateCount() {
    const el = document.getElementById('cart-count');
    if (el) { const n = this.getCount(); el.textContent = n; el.style.display = n > 0 ? 'grid' : 'none'; }
  },

  async clear(userId) {
    if (!userId) { this._cache = []; localStorage.removeItem('uv_cart'); return; }
    await sb.from('cart').delete().eq('buyer_id', userId);
    this._cache = [];
    this._updateCount();
  }
};

// ============================================================
// MODAL HELPERS
// ============================================================
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) e.target.classList.remove('open');
});

// ============================================================
// FORMAT HELPERS
// ============================================================
const fmt = {
  price: (v) => `₱${Number(v).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`,
  date:  (v) => new Date(v).toLocaleDateString('en-PH', { year:'numeric', month:'short', day:'numeric' }),
  condition: (v) => ({ new:'New', like_new:'Like New', good:'Good', fair:'Fair' })[v] || v,
  status: (v) => v?.charAt(0).toUpperCase() + v?.slice(1).replace('_',' '),
};

// ============================================================
// NAVBAR RENDERER
// ============================================================
function renderNavbar(activePage = '', user = null) {
  const nav = document.getElementById('navbar');
  if (!nav) return;
  nav.innerHTML = `
    <a href="shop.html" class="navbar-brand">
      <div class="logo-icon">⚡</div>
      Uni<span>Vysion</span>
    </a>
    <nav class="navbar-nav">
      <a href="shop.html" class="nav-link ${activePage==='shop'?'active':''}">Shop</a>
      <a href="orders.html" class="nav-link ${activePage==='orders'?'active':''}">My Orders</a>
      ${user ? `<a href="buyer-profile.html" class="nav-link ${activePage==='profile'?'active':''}">👤 Profile</a>` : ''}
    </nav>
    <div class="navbar-actions">
      <button class="btn btn-ghost btn-sm cart-btn" onclick="toggleCart()">
        🛒 Cart
        <span class="cart-count" id="cart-count" style="display:none">0</span>
      </button>
      ${user ? `
        <button class="btn btn-outline btn-sm" onclick="signOut()">Sign Out</button>
      ` : `
        <a href="index.html" class="btn btn-primary btn-sm">Login</a>
      `}
    </div>
  `;
}

