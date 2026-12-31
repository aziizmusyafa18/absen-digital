/**
 * Shared client-side session helpers.
 * Token JWT disimpan di cookie httpOnly (tidak dapat dibaca JavaScript).
 * localStorage hanya menyimpan profil non-sensitif untuk kebutuhan tampilan.
 */
(function (global) {
    const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

    function getSessionUser() {
        let userData = null;
        try {
            userData = JSON.parse(localStorage.getItem('userData') || 'null');
        } catch (e) {
            userData = null;
        }

        if (!userData || typeof userData !== 'object' || !userData.role) {
            return null;
        }

        if (typeof userData.sessionExpiresAt === 'number' && userData.sessionExpiresAt <= Date.now()) {
            clearAuthStorage();
            return null;
        }

        return userData;
    }

    function clearAuthStorage(options = {}) {
        try {
            localStorage.removeItem('token');
            localStorage.removeItem('userData');
        } catch (e) {}

        if (options.notifyServer !== false && typeof global.fetch === 'function') {
            try {
                global.fetch('/api/auth/logout', {
                    method: 'POST',
                    credentials: 'same-origin',
                    keepalive: true
                }).catch(() => {});
            } catch (e) {}
        }
    }

    function saveSessionUser(user) {
        if (!user || typeof user !== 'object') return null;
        const stored = {
            ...user,
            sessionExpiresAt: Date.now() + SESSION_MAX_AGE_MS
        };
        localStorage.setItem('userData', JSON.stringify(stored));
        localStorage.removeItem('token');
        return stored;
    }

    function redirectToLogin(loginUrl = 'login.html') {
        clearAuthStorage();
        global.location.href = loginUrl;
    }

    function logout(redirectUrl = 'index.html') {
        clearAuthStorage();
        global.location.href = redirectUrl;
    }

    let fetchInterceptorInstalled = false;
    let isRedirecting = false;

    function installAuthFetchInterceptor(loginUrl = 'login.html') {
        if (fetchInterceptorInstalled || typeof global.fetch !== 'function') return;
        fetchInterceptorInstalled = true;

        const originalFetch = global.fetch.bind(global);
        global.fetch = async function (input, init) {
            const response = await originalFetch(input, init);
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            const isLoginEndpoint = url.includes('/api/auth/login');
            const isLogoutEndpoint = url.includes('/api/auth/logout');

            if (response.status === 401 && !isLoginEndpoint && !isLogoutEndpoint && !isRedirecting) {
                isRedirecting = true;
                clearAuthStorage({ notifyServer: false });
                setTimeout(() => {
                    global.location.href = loginUrl;
                }, 400);
            }
            return response;
        };
    }

    function requireAuth(requiredRole = null, loginUrl = 'login.html') {
        const userData = getSessionUser();
        if (!userData) {
            redirectToLogin(loginUrl);
            return null;
        }

        const allowedRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
        if (requiredRole && !allowedRoles.includes(userData.role)) {
            if (userData.role === 'guru') {
                global.location.href = 'guru.html';
            } else if (userData.role === 'admin') {
                global.location.href = 'admin.html';
            } else {
                redirectToLogin(loginUrl);
            }
            return null;
        }

        installAuthFetchInterceptor(loginUrl);
        return { userData };
    }

    async function setupPanelGuruLinks(selector = '[data-panel-guru-link]') {
        const userData = getSessionUser();
        if (!userData || userData.role !== 'admin') return;
        const links = Array.from(document.querySelectorAll(selector));
        if (!links.length) return;

        try {
            const response = await fetch('/api/guru/kelas', { credentials: 'same-origin' });
            if (!response.ok) return;
            const classes = await response.json();
            const teaches = Array.isArray(classes) && classes.length > 0;
            if (!teaches) return;
            links.forEach((link) => link.classList.remove('d-none'));
        } catch (e) {}
    }

    global.AuthUtils = {
        getSessionUser,
        saveSessionUser,
        clearAuthStorage,
        logout,
        redirectToLogin,
        installAuthFetchInterceptor,
        requireAuth,
        setupPanelGuruLinks
    };
})(window);
