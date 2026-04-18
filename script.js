document.addEventListener('DOMContentLoaded', () => {
    initAuth(); // Initialize Auth State first
    initCart();
    initGlobalInteractions();

    // Page specific initializations
    if (window.location.pathname.includes('cart.html')) renderCartPage();
    if (window.location.pathname.includes('checkout.html')) {
        if (!auth.user) {
            window.location.href = 'login.html?redirect=checkout.html';
            return;
        }
        renderCheckoutPage();
    }
    if (window.location.pathname.includes('login.html')) initLogin();
    if (window.location.pathname.includes('register.html')) initRegister();
    if (window.location.pathname.includes('profile.html')) renderProfilePage();
    if (window.location.pathname.includes('products.html')) initProductFilter();
});

/* --- Shopping Cart Logic --- */
const cart = {
    items: JSON.parse(localStorage.getItem('nebula_cart')) || [],

    add(product) {
        // Check if item exists
        const existing = this.items.find(item => item.name === product.name);
        if (existing) {
            existing.quantity = (existing.quantity || 1) + 1;
        } else {
            product.quantity = 1;
            // Clean price string to number for calculation
            product.priceValue = parseInt(product.price.replace(/[^\d]/g, ''));
            this.items.push(product);
        }
        this.save();
        this.updateUI();
        showToast(`已添加: ${product.name}`);
    },

    remove(index) {
        this.items.splice(index, 1);
        this.save();
        this.updateUI();
        if (window.location.pathname.includes('cart.html')) renderCartPage();
    },

    updateQuantity(index, change) {
        const item = this.items[index];
        item.quantity += change;
        if (item.quantity <= 0) {
            this.remove(index);
        } else {
            this.save();
            this.updateUI();
            if (window.location.pathname.includes('cart.html')) renderCartPage();
        }
    },

    save() {
        localStorage.setItem('nebula_cart', JSON.stringify(this.items));
    },

    updateUI() {
        const cartBtns = document.querySelectorAll('.cart-btn, .icon-btn');
        const totalCount = this.items.reduce((sum, item) => sum + (item.quantity || 1), 0);

        cartBtns.forEach(btn => {
            if (btn.textContent.includes('购物车') || btn.textContent.includes('Cart')) {
                btn.textContent = `购物车 (${totalCount})`;
            }
        });
    },

    addItems(items) {
        if (!items || !Array.isArray(items) || items.length === 0) {
            return { added: 0, merged: 0, items: [] };
        }

        const addedItems = [];
        let addedCount = 0;
        let mergedCount = 0;

        items.forEach(item => {
            const existing = this.items.find(i => i.name === item.name);
            if (existing) {
                existing.quantity = (existing.quantity || 0) + (item.quantity || 1);
                mergedCount++;
                addedItems.push({ name: item.name, quantity: item.quantity || 1, isNew: false });
            } else {
                const newItem = {
                    name: item.name,
                    price: item.price,
                    priceValue: item.priceValue || parseInt(item.price.replace(/[^\d]/g, '')),
                    quantity: item.quantity || 1
                };
                this.items.push(newItem);
                addedCount++;
                addedItems.push({ name: item.name, quantity: item.quantity || 1, isNew: true });
            }
        });

        this.save();
        this.updateUI();

        return {
            added: addedCount,
            merged: mergedCount,
            items: addedItems
        };
    }
};

function initCart() {
    cart.updateUI();
}

/* --- Cart Page Logic --- */
function updateCheckoutButtonState() {
    const checkoutBtn = document.getElementById('checkout-btn');
    if (!checkoutBtn) return;

    const isCartEmpty = cart.items.length === 0;
    checkoutBtn.disabled = isCartEmpty;
    checkoutBtn.title = isCartEmpty ? '购物车为空，无法结算' : '';
}

function renderCartPage() {
    const container = document.getElementById('cart-content');
    if (!container) return;

    updateCheckoutButtonState();

    if (cart.items.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding: 50px; color: var(--text-dim);">购物车为空，系统待机中...</div>';
        return;
    }

    let html = `
        <table class="cart-table">
            <thead>
                <tr>
                    <th>装备名称</th>
                    <th>单价</th>
                    <th>数量</th>
                    <th>小计</th>
                    <th>操作</th>
                </tr>
            </thead>
            <tbody>
    `;

    let total = 0;

    cart.items.forEach((item, index) => {
        const subtotal = item.priceValue * item.quantity;
        total += subtotal;

        html += `
            <tr>
                <td>${item.name}</td>
                <td>${item.price}</td>
                <td>
                    <div class="qty-controls">
                        <button class="qty-btn" onclick="cart.updateQuantity(${index}, -1)">-</button>
                        <span>${item.quantity}</span>
                        <button class="qty-btn" onclick="cart.updateQuantity(${index}, 1)">+</button>
                    </div>
                </td>
                <td style="color: var(--primary);">¥ ${subtotal.toLocaleString()}</td>
                <td>
                    <button class="icon-btn" onclick="cart.remove(${index})" style="padding: 5px 10px; border-color: var(--accent); color: var(--accent);">×</button>
                </td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
        
        <div class="summary-panel">
            <h3 style="color: var(--text-dim);">系统总计</h3>
            <div class="total-price">¥ ${total.toLocaleString()}</div>
        </div>
    `;

    container.innerHTML = html;
}

/* --- Checkout Page Logic --- */
function getSavedAddress() {
    try {
        const raw = localStorage.getItem('nebula_address');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

function syncCheckoutAddress(form) {
    if (!form) return;
    const savedAddress = getSavedAddress();
    if (!savedAddress) return;

    const nameInput = form.querySelector('#checkout-name');
    const addressInput = form.querySelector('#checkout-address');
    const cityInput = form.querySelector('#checkout-city');

    if (nameInput && savedAddress.name) nameInput.value = savedAddress.name;
    if (addressInput && (savedAddress.detail || savedAddress.address)) {
        addressInput.value = savedAddress.detail || savedAddress.address;
    }
    if (cityInput && savedAddress.city) cityInput.value = savedAddress.city;
}

function renderCheckoutPage() {
    const summaryContainer = document.getElementById('checkout-summary');
    if (!summaryContainer) return;
    const form = document.getElementById('checkout-form');
    if (!form) return;

    let total = 0;
    let html = '';

    cart.items.forEach(item => {
        const subtotal = item.priceValue * item.quantity;
        total += subtotal;
        html += `
            <div class="summary-row">
                <span>${item.name} x${item.quantity}</span>
                <span>¥ ${subtotal.toLocaleString()}</span>
            </div>
        `;
    });

    html += `
        <div class="order-summary">
            <div class="summary-row total-row">
                <span>支付总额</span>
                <span>¥ ${total.toLocaleString()}</span>
            </div>
        </div>
    `;

    summaryContainer.innerHTML = html;

    // Sync latest address for first load and browser back-forward cache restore.
    syncCheckoutAddress(form);
    if (!form.dataset.addressSyncBound) {
        window.addEventListener('pageshow', () => syncCheckoutAddress(form));
        window.addEventListener('storage', (event) => {
            if (event.key === 'nebula_address') {
                syncCheckoutAddress(form);
            }
        });
        form.dataset.addressSyncBound = '1';
    }

    // Handle Form Submit
    form.addEventListener('submit', (e) => {
        e.preventDefault();

        // Validation for Checkout Fields
        const inputs = form.querySelectorAll('input[type="text"]');
        let isValid = true;
        // Map labels to inputs for error messages (Simple heuristic or hardcode)
        // Order: Name, Address, City (based on HTML)
        const fieldNames = ['全名', '收货地址', '城市/区域'];

        for (let i = 0; i < inputs.length; i++) {
            if (!validateField(inputs[i].value, 'text', fieldNames[i] || '此项')) {
                isValid = false;
                break; // Stop on first error
            }
        }
        if (!isValid) return;

        // Simulate Processing
        const btn = form.querySelector('button[type="submit"]');
        const originalText = btn.innerText;
        btn.innerText = '正在加密传输...';
        btn.disabled = true;

        setTimeout(() => {
            const orderId = 'NBL-' + Math.floor(Math.random() * 10000000);

            // Save Order to History
            const orders = JSON.parse(localStorage.getItem('nebula_orders')) || [];
            const total = cart.items.reduce((sum, item) => sum + (item.priceValue * item.quantity), 0);
            const newOrder = {
                id: orderId,
                date: new Date().toLocaleDateString(),
                items: cart.items,
                total: total
            };
            orders.unshift(newOrder); // Add to beginning
            localStorage.setItem('nebula_orders', JSON.stringify(orders));

            window.location.href = `order-confirmation.html?id=${orderId}`;
        }, 1500);
    });
}

/* --- Global Interactions --- */
function initGlobalInteractions() {
    // We use a delegate listener on body primarily, but also need to handle specific onclicks carefully
    document.body.addEventListener('click', (e) => {
        // Skip if default prevented (like in our cart onclick handlers)
        if (e.defaultPrevented) return;

        const target = e.target.closest('a, button');
        if (!target) return;

        // 1. Handle "Add to Cart"
        if (isAddToCartButton(target)) {
            e.preventDefault();
            const product = extractProductData(target);
            cart.add(product);
            return;
        }

        // 2. Handle Navigation/Links
        const href = target.getAttribute('href');

        // Fix for "System Demo" or other # links
        if (href && href.startsWith('#')) {
            // Allow anchor jumps if they exist, otherwise show Alert
            // For the specific user request: "System Demo" (href="#demo")
            if (href === '#' || href === '#demo') {
                e.preventDefault();
                showNoticeDialog('功能开发中，敬请期待。');
            }
            return;
        }

        // 3. Handle Header/Utility Buttons
        if (target.tagName === 'BUTTON') {
            if (isFavoriteButton(target)) {
                e.preventDefault();
                showNoticeDialog('收藏功能开发中，敬请期待。');
                return;
            }

            // Explicit check for Cart Button
            if (target.classList.contains('cart-btn') || target.textContent.includes('购物车') || target.textContent.includes('Cart')) {
                window.location.href = 'cart.html';
                return;
            }

            // Explicit check for Search Button
            if (target.classList.contains('search-btn') || target.textContent.includes('搜索') || target.textContent.includes('Search')) {
                showToast('搜索模块离线', 'warning');
                return;
            }

            // Fallback for other buttons
            // showToast('功能开发中...', 'warning');
        }
    });
}

function isFavoriteButton(element) {
    const text = element.textContent.trim();
    return text === '♡' || text === '❤';
}

function isAddToCartButton(element) {
    const text = element.textContent.trim();
    return text === '加入购物车' ||
        text === 'Add to Cart' ||
        text === '添加到系统' ||
        text === 'ADD TO SYSTEM';
}

function extractProductData(element) {
    const card = element.closest('.product-card');
    if (card) {
        return {
            name: card.querySelector('h3').textContent,
            price: card.querySelector('.price').textContent
        };
    }

    const detail = element.closest('.product-info');
    if (detail) {
        return {
            name: detail.querySelector('.product-title').textContent,
            price: detail.querySelector('.product-price').textContent
        };
    }

    return { name: '未知商品', price: '¥ 0' };
}

/* --- Form Validation System --- */
const validators = {
    phone: (value) => /^1[3-9]\d{9}$/.test(value),
    email: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    required: (value) => value.trim().length > 0,
    password: (value) => value.length >= 6
};

function validateField(value, type, fieldName) {
    if (!validators.required(value)) {
        showToast(`请输入${fieldName}`, 'warning');
        return false;
    }

    if (type === 'phone' && !validators.phone(value)) {
        showToast(`${fieldName}格式不正确 (请输入11位手机号)`, 'warning');
        return false;
    }

    if (type === 'email' && !validators.email(value)) {
        showToast(`${fieldName}格式不正确`, 'warning');
        return false;
    }

    if (type === 'password' && !validators.password(value)) {
        showToast(`${fieldName}至少需要6个字符`, 'warning');
        return false;
    }

    return true;
}

/* --- Toast Notification System --- */
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    document.body.appendChild(toast);

    Object.assign(toast.style, {
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        background: type === 'warning' ? 'rgba(255, 165, 0, 0.8)' : 'rgba(0, 240, 255, 0.8)',
        color: 'black',
        padding: '15px 25px',
        borderRadius: '5px',
        fontFamily: "'Orbitron', sans-serif",
        zIndex: '1000',
        backdropFilter: 'blur(5px)',
        boxShadow: '0 0 15px rgba(0,240,255,0.3)',
        transform: 'translateY(100px)',
        transition: 'transform 0.3s ease-out'
    });

    requestAnimationFrame(() => {
        toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
        toast.style.transform = 'translateY(100px)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function showNoticeDialog(message) {
    const existing = document.querySelector('.notice-dialog-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'notice-dialog-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'notice-dialog';

    const text = document.createElement('p');
    text.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-primary';
    closeBtn.textContent = '我知道了';

    Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        background: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: '2000'
    });

    Object.assign(dialog.style, {
        width: 'min(420px, calc(100vw - 32px))',
        background: 'rgba(10, 18, 28, 0.96)',
        border: '1px solid rgba(0, 240, 255, 0.45)',
        boxShadow: '0 0 28px rgba(0, 240, 255, 0.35)',
        borderRadius: '10px',
        padding: '18px 18px 16px',
        color: '#e8f6ff',
        fontFamily: "'Rajdhani', sans-serif",
        textAlign: 'center'
    });

    Object.assign(text.style, {
        margin: '0 0 14px',
        fontSize: '1.1rem',
        letterSpacing: '0.5px'
    });

    closeBtn.addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (event) => {
        if (event.target === overlay) overlay.remove();
    });

    dialog.appendChild(text);
    dialog.appendChild(closeBtn);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
}

/* --- Auth & User Logic --- */
const auth = {
    user: null,

    safeReadJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed ?? fallback;
        } catch {
            localStorage.removeItem(key);
            return fallback;
        }
    },

    normalizeUsername(username) {
        return String(username || '').trim();
    },

    getUsersDB() {
        const db = this.safeReadJSON('nebula_users_db', []);
        return Array.isArray(db) ? db : [];
    },

    findUserByUsername(username) {
        const normalized = this.normalizeUsername(username).toLowerCase();
        if (!normalized) return null;
        const db = this.getUsersDB();
        return db.find(u => this.normalizeUsername(u.username).toLowerCase() === normalized) || null;
    },

    saveUserToDB(user) {
        const db = this.getUsersDB();
        db.push(user);
        localStorage.setItem('nebula_users_db', JSON.stringify(db));
    },

    clearSession() {
        this.user = null;
        localStorage.removeItem('nebula_user');
    },

    buildSessionUser(user) {
        return {
            username: user.username,
            name: user.username,
            avatar: user.avatar,
            email: user.email
        };
    },

    restoreSession() {
        const storedUser = this.safeReadJSON('nebula_user', null);
        if (!storedUser) {
            this.user = null;
            return;
        }

        const username = this.normalizeUsername(storedUser.username || storedUser.name);
        const dbUser = this.findUserByUsername(username);

        // Session must map to an existing user in DB, otherwise clear it.
        if (!dbUser) {
            this.clearSession();
            return;
        }

        this.user = this.buildSessionUser(dbUser);
        localStorage.setItem('nebula_user', JSON.stringify(this.user));
    },

    register(username, email, password) {
        const cleanUsername = this.normalizeUsername(username);
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanPassword = String(password || '');

        if (this.findUserByUsername(cleanUsername)) {
            return { success: false, message: '该用户名已被注册' };
        }

        const newUser = {
            username: cleanUsername,
            email: cleanEmail,
            password: cleanPassword,
            avatar: cleanUsername.charAt(0).toUpperCase() || 'U',
            joinDate: new Date().toLocaleDateString()
        };

        this.saveUserToDB(newUser);
        return this.login(cleanUsername, cleanPassword);
    },

    login(username, password) {
        const cleanUsername = this.normalizeUsername(username);
        const cleanPassword = String(password || '');
        const user = this.findUserByUsername(cleanUsername);

        if (!user) {
            return { success: false, message: '用户不存在，请先注册' };
        }

        if (user.password !== cleanPassword) {
            return { success: false, message: '访问密钥(密码)错误' };
        }

        this.user = this.buildSessionUser(user);
        localStorage.setItem('nebula_user', JSON.stringify(this.user));
        this.updateHeader();
        return { success: true, message: '接入成功' };
    },

    logout() {
        this.clearSession();
        window.location.href = 'index.html';
    },

    updateHeader() {
        const headerActions = document.querySelector('.header-actions');
        if (!headerActions) return;

        // Remove existing Profile/Login buttons to avoid dupes
        const existingAuthBtn = headerActions.querySelector('.auth-btn');
        if (existingAuthBtn) existingAuthBtn.remove();

        if (this.user) {
            const profileBtn = document.createElement('button');
            profileBtn.className = 'icon-btn auth-btn';
            profileBtn.textContent = '用户中心';
            profileBtn.onclick = () => window.location.href = 'profile.html';
            headerActions.insertBefore(profileBtn, headerActions.firstChild);
        } else {
            const loginBtn = document.createElement('button');
            loginBtn.className = 'icon-btn auth-btn';
            loginBtn.textContent = '登录';
            loginBtn.onclick = () => window.location.href = 'login.html';
            headerActions.insertBefore(loginBtn, headerActions.firstChild);
        }
    }
};

function initAuth() {
    auth.restoreSession();
    auth.updateHeader();
}

function initLogin() {
    const form = document.getElementById('login-form');
    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;

            if (!validateField(username, 'text', '用户名')) return;
            if (!validateField(password, 'text', '访问密钥')) return;

            const result = auth.login(username, password);
            if (result.success) {
                showToast(result.message, 'success');
                const params = new URLSearchParams(window.location.search);
                const redirect = params.get('redirect');
                setTimeout(() => window.location.href = redirect || 'index.html', 1000);
            } else {
                showToast(result.message, 'warning');
            }
        });
    }
}

function initRegister() {
    const form = document.getElementById('register-form');
    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const username = document.getElementById('reg-username').value;
            const email = document.getElementById('reg-email').value;
            const password = document.getElementById('reg-password').value;

            if (!validateField(username, 'text', '账户名')) return;
            if (!validateField(email, 'email', '电子邮箱')) return;
            if (!validateField(password, 'password', '密钥')) return;

            const result = auth.register(username, email, password);
            if (result.success) {
                showToast(result.message, 'success');
                setTimeout(() => window.location.href = 'index.html', 1000);
            } else {
                showToast(result.message, 'warning');
            }
        });
    }
}

function logout() {
    auth.logout();
}

function reorderFromOrder(order) {
    if (!order || !order.items || order.items.length === 0) {
        showToast('订单数据异常，无法再次购买', 'warning');
        return;
    }

    const result = cart.addItems(order.items);

    if (result.added === 0 && result.merged === 0) {
        showToast('没有可添加的商品', 'warning');
        return;
    }

    let message = '';
    if (result.added > 0 && result.merged > 0) {
        message = `已添加 ${result.added} 件新商品，合并 ${result.merged} 件已有商品到购物车`;
    } else if (result.added > 0) {
        message = `已添加 ${result.added} 件商品到购物车`;
    } else {
        message = `已合并 ${result.merged} 件商品到购物车（数量已累加）`;
    }

    showToast(message, 'success');
}

/* --- Profile & Data Logic --- */
function renderProfilePage() {
    if (!auth.user) {
        window.location.href = 'login.html';
        return;
    }

    // Bind User Info
    document.getElementById('profile-name').textContent = auth.user.name;
    document.getElementById('profile-avatar').textContent = auth.user.avatar;

    // Load Orders
    const orders = JSON.parse(localStorage.getItem('nebula_orders')) || [];
    const orderList = document.getElementById('orders-list');

    if (orders.length > 0) {
        orderList.innerHTML = orders.map((order, index) => `
            <div class="order-item">
                <div class="order-header">
                    <span>ID: ${order.id}</span>
                    <span>${order.date}</span>
                    <span class="order-status">已发货</span>
                </div>
                <div class="order-products">
                    ${order.items.map(i => `${i.name} x${i.quantity}`).join('<br>')}
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px;">
                    <button class="btn btn-secondary reorder-btn" data-order-index="${index}" style="padding: 8px 16px; font-size: 0.9rem;">
                        再次购买
                    </button>
                    <span style="color: var(--primary); font-weight: bold;">
                        总额: ¥ ${order.total.toLocaleString()}
                    </span>
                </div>
            </div>
        `).join('');

        orderList.querySelectorAll('.reorder-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const orderIndex = parseInt(e.target.dataset.orderIndex);
                reorderFromOrder(orders[orderIndex]);
            });
        });
    }

    // Load Address
    const address = JSON.parse(localStorage.getItem('nebula_address')) || {};
    if (address.name) document.getElementById('addr-name').value = address.name;
    if (address.phone) document.getElementById('addr-phone').value = address.phone;
    if (address.detail) document.getElementById('addr-detail').value = address.detail;

    // Save Address Logic
    document.getElementById('address-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('addr-name').value;
        const phone = document.getElementById('addr-phone').value;
        const detail = document.getElementById('addr-detail').value;

        if (!validateField(name, 'text', '收货人')) return;
        if (!validateField(phone, 'phone', '联系方式')) return;
        if (!validateField(detail, 'text', '详细地址')) return;

        const newAddr = {
            name: name,
            phone: phone,
            detail: detail
        };
        localStorage.setItem('nebula_address', JSON.stringify(newAddr));
        showToast('坐标已更新');
    });
}

/* --- Product Filter Logic --- */
function initProductFilter() {
    const categoryChecks = document.querySelectorAll('.filter-checkbox');
    const priceChecks = document.querySelectorAll('.filter-price');
    const products = document.querySelectorAll('.product-card');

    function filterProducts() {
        const activeCategories = Array.from(categoryChecks)
            .filter(cb => cb.checked)
            .map(cb => cb.value);

        const activePrices = Array.from(priceChecks)
            .filter(cb => cb.checked)
            .map(cb => cb.value);

        products.forEach(card => {
            const category = card.dataset.category;
            const price = parseInt(card.dataset.price);

            // Check Category Match
            const categoryMatch = activeCategories.includes(category) || activeCategories.length === 0;

            // Check Price Match
            let priceMatch = false;
            if (activePrices.length === 0) {
                priceMatch = true;
            } else {
                if (activePrices.includes('low') && price < 1000) priceMatch = true;
                if (activePrices.includes('mid') && price >= 1000 && price <= 5000) priceMatch = true;
                if (activePrices.includes('high') && price > 5000) priceMatch = true;
            }

            // Show or Hide
            if (categoryMatch && priceMatch) {
                card.style.display = 'block';
                // Add animation or fade in if desired
                setTimeout(() => card.style.opacity = '1', 10);
            } else {
                card.style.display = 'none';
                card.style.opacity = '0';
            }
        });
    }

    // Attach Listeners
    categoryChecks.forEach(cb => cb.addEventListener('change', filterProducts));
    priceChecks.forEach(cb => cb.addEventListener('change', filterProducts));

    // Initial Run
    filterProducts();
}
