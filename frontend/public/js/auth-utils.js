/**
 * Shared client-side JWT validation and session expiry helpers.
 */
(function (global) {
    function parseJwtPayload(token) {
        if (!token || typeof token !== 'string') return null;
        const parts = token.split('.');
        if (parts.length !== 3) return null;

        try {
            const base64Url = parts[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
            const jsonPayload = decodeURIComponent(
                atob(padded)
                    .split('')
                    .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                    .join('')
            );
            return JSON.parse(jsonPayload);
        } catch (e) {
            return null;
        }
    }

    function isTokenValid(token) {
        if (!token || token === 'null' || token === 'undefined') return false;
        const payload = parseJwtPayload(token);
        if (!payload || typeof payload !== 'object') return false;
        if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
            return false;
        }
        return true;
    }

    function clearAuthStorage() {
        localStorage.removeItem('token');
        localStorage.removeItem('userData');
    }

    function getValidToken() {
        const token = localStorage.getItem('token');
        if (!isTokenValid(token)) {
            if (token !== null) {
                clearAuthStorage();
            }
            return null;
        }
        return token;
    }

    function redirectToLogin(loginUrl = 'login.html') {
        clearAuthStorage();
        window.location.href = loginUrl;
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

            if (response.status === 401 && !isLoginEndpoint && !isRedirecting) {
                isRedirecting = true;
                clearAuthStorage();
                setTimeout(() => {
                    window.location.href = loginUrl;
                }, 400);
            }
            return response;
        };
    }

    function requireAuth(requiredRole = null, loginUrl = 'login.html') {
        const token = getValidToken();
        let userData = {};
        try {
            userData = JSON.parse(localStorage.getItem('userData') || '{}');
        } catch (e) {
            userData = {};
        }

        if (!token) {
            redirectToLogin(loginUrl);
            return null;
        }

        if (requiredRole && userData.role !== requiredRole) {
            if (userData.role === 'guru') {
                window.location.href = 'guru.html';
            } else {
                redirectToLogin(loginUrl);
            }
            return null;
        }

        installAuthFetchInterceptor(loginUrl);
        return { token, userData };
    }

    global.AuthUtils = {
        parseJwtPayload,
        isTokenValid,
        clearAuthStorage,
        getValidToken,
        redirectToLogin,
        installAuthFetchInterceptor,
        requireAuth
    };
})(window);
