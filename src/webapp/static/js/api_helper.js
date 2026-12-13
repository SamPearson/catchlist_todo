/**
 * Client-side API helper for Alpine.js components
 * Automatically handles auth tokens and common error cases
 */
/**
 * Development logging. These used to be bare console.log() calls — 22 of them
 * in report rendering alone — which is real main-thread work on a phone.
 * Enable with ?debug=1 or window.CATCHLIST_DEBUG = true.
 */
window.CATCHLIST_DEBUG = window.CATCHLIST_DEBUG
    || /(?:^|[?&])debug=1(?:&|$)/.test(window.location.search);
window.debugLog = (...args) => {
    if (window.CATCHLIST_DEBUG) console.log(...args);
};

const api = {
    /**
     * Get the base API URL from the global config
     */
    getBaseUrl() {
        return window.API_URL || '';
    },

    /**
     * Get auth token from cookies
     */
    getAuthToken() {
        const name = 'auth_token=';
        const decodedCookie = decodeURIComponent(document.cookie);
        const cookies = decodedCookie.split(';');

        for (let cookie of cookies) {
            cookie = cookie.trim();
            if (cookie.indexOf(name) === 0) {
                return cookie.substring(name.length);
            }
        }
        return null;
    },

    /**
     * Build headers with auth token
     */
    getHeaders() {
        const headers = {
            'Content-Type': 'application/json'
        };

        const token = this.getAuthToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        return headers;
    },

    /**
     * Handle API errors
     */
    async handleResponse(response, skipAuthRedirect = false) {
        // If unauthorized, redirect to login (unless explicitly skipped)
        if (response.status === 401 && !skipAuthRedirect) {
            window.location.href = '/auth/login';
            return null;
        }

        // If no content, return null
        if (response.status === 204) {
            return null;
        }

        // Try to parse JSON
        const data = await response.json().catch(() => null);

        // If response not ok, throw error with message
        if (!response.ok) {
            throw new Error(data?.message || data?.error || `API error: ${response.status}`);
        }

        return data;
    },

    /**
     * Make GET request
     */
    async get(endpoint, params = null) {
        const url = new URL(`${this.getBaseUrl()}${endpoint}`);
        if (params) {
            Object.keys(params).forEach(key => {
                const value = params[key];
                if (Array.isArray(value)) {
                    // For arrays, append each value separately for repeated params
                    value.forEach(v => url.searchParams.append(key, v));
                } else {
                    // For non-arrays, append as single value
                    url.searchParams.append(key, value);
                }
            });
        }

        const response = await fetch(url, {
            method: 'GET',
            headers: this.getHeaders()
        });

        return this.handleResponse(response);
    },
    
    /**
     * Make POST request
     */
    async post(endpoint, data = {}, options = {}) {
        const response = await fetch(`${this.getBaseUrl()}${endpoint}`, {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify(data)
        });

        return this.handleResponse(response, options.skipAuthRedirect);
    },

    /**
     * Make PUT request
     */
    async put(endpoint, data = {}) {
        const response = await fetch(`${this.getBaseUrl()}${endpoint}`, {
            method: 'PUT',
            headers: this.getHeaders(),
            body: JSON.stringify(data)
        });

        return this.handleResponse(response);
    },

    /**
     * Make PATCH request
     */
    async patch(endpoint, data = {}) {
        const response = await fetch(`${this.getBaseUrl()}${endpoint}`, {
            method: 'PATCH',
            headers: this.getHeaders(),
            body: JSON.stringify(data)
        });

        return this.handleResponse(response);
    },

    /**
     * Make DELETE request
     */
    async delete(endpoint) {
        const response = await fetch(`${this.getBaseUrl()}${endpoint}`, {
            method: 'DELETE',
            headers: this.getHeaders()
        });

        return this.handleResponse(response);
    }
};

/**
 * Shared UI helpers for overlay-style UI (mobile nav, modals).
 * Loaded globally from base.html before Alpine initialises.
 */
const ui = (() => {
    let scrollY = 0;
    let lockDepth = 0;
    let toastStack = null;
    let openDialog = null;

    return {
        /**
         * Freeze the page behind an overlay.
         * `overflow: hidden` alone is not enough on iOS: the document can still
         * rubber-band under the fixed overlay. Pinning the body at its current
         * offset is the only reliable way, so we record the offset and restore
         * it exactly on unlock.
         */
        lockScroll() {
            // Nested overlays (a confirm on top of a modal) share one lock;
            // only the outermost one records and restores the scroll offset.
            if (lockDepth++ > 0) return;
            scrollY = window.scrollY;
            document.body.style.position = 'fixed';
            document.body.style.top = `-${scrollY}px`;
            document.body.style.left = '0';
            document.body.style.right = '0';
            document.body.style.width = '100%';
        },

        unlockScroll() {
            if (lockDepth === 0) return;
            if (--lockDepth > 0) return;
            document.body.style.position = '';
            document.body.style.top = '';
            document.body.style.left = '';
            document.body.style.right = '';
            document.body.style.width = '';
            window.scrollTo(0, scrollY);
        },

        /**
         * Promise-based replacement for window.confirm().
         * Resolves true when confirmed, false on Cancel / Escape / backdrop.
         * The dialog is built here and appended to <body>, so any component can
         * ask for confirmation without shipping markup for it.
         */
        confirm(options = {}) {
            const opts = typeof options === 'string' ? { message: options } : options;
            const title = opts.title || 'Are you sure?';
            const message = opts.message || '';
            const confirmLabel = opts.confirmLabel || 'Confirm';
            const cancelLabel = opts.cancelLabel || 'Cancel';
            const danger = !!opts.danger;

            if (openDialog) openDialog.cancel();

            const previous = document.activeElement;
            const el = document.createElement('div');
            el.className = 'modal is-active';
            el.innerHTML = [
                '<div class="modal-background" data-role="cancel"></div>',
                '<div class="modal-card" role="dialog" aria-modal="true" tabindex="-1">',
                '  <header class="modal-card-head">',
                '    <h2 class="modal-card-title"></h2>',
                '    <button type="button" class="delete" aria-label="Close" data-role="cancel"></button>',
                '  </header>',
                '  <section class="modal-card-body"><p class="confirm-message"></p></section>',
                '  <footer class="modal-card-foot">',
                '    <button type="button" class="btn" data-role="cancel"></button>',
                '    <button type="button" class="btn" data-role="confirm"></button>',
                '  </footer>',
                '</div>'
            ].join('');
            el.querySelector('.modal-card-title').textContent = title;
            el.querySelector('.confirm-message').textContent = message;
            const cancelBtn = el.querySelector('.modal-card-foot [data-role="cancel"]');
            cancelBtn.textContent = cancelLabel;
            const okBtn = el.querySelector('.modal-card-foot [data-role="confirm"]');
            okBtn.textContent = confirmLabel;
            okBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';

            let resolve;
            const promise = new Promise((res) => { resolve = res; });

            const onKeydown = (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    finish(false);
                    return;
                }
                if (event.key !== 'Tab') return;
                // keep keyboard focus inside the dialog
                const focusables = Array.from(el.querySelectorAll(
                    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
                )).filter((node) => !node.disabled);
                if (!focusables.length) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            };

            const finish = (result) => {
                if (!openDialog || openDialog.el !== el) return;
                openDialog = null;
                document.removeEventListener('keydown', onKeydown, true);
                el.remove();
                this.unlockScroll();
                if (previous && previous.isConnected) previous.focus();
                resolve(result);
            };

            el.querySelectorAll('[data-role="cancel"]').forEach((node) => {
                node.addEventListener('click', () => finish(false));
            });
            okBtn.addEventListener('click', () => finish(true));

            this.lockScroll();
            document.body.appendChild(el);
            document.addEventListener('keydown', onKeydown, true);
            openDialog = { el, cancel: () => finish(false) };
            okBtn.focus();

            return promise;
        },

        /**
         * Small in-app notice, replacing window.alert(). Toasts stack at the
         * bottom of the viewport and dismiss themselves.
         */
        toast(message, options = {}) {
            const type = options.type || 'info';
            const timeout = options.timeout === undefined ? 5000 : options.timeout;

            if (!toastStack) {
                toastStack = document.createElement('div');
                toastStack.className = 'toast-stack';
                toastStack.setAttribute('role', 'status');
                toastStack.setAttribute('aria-live', 'polite');
                document.body.appendChild(toastStack);
            }

            const el = document.createElement('div');
            el.className = `toast toast-${type}`;
            const text = document.createElement('p');
            text.className = 'toast-text';
            text.textContent = message;
            const close = document.createElement('button');
            close.type = 'button';
            close.className = 'toast-close';
            close.setAttribute('aria-label', 'Dismiss');
            close.innerHTML = '&times;';
            el.append(text, close);
            toastStack.appendChild(el);

            let timer = null;
            const remove = () => {
                if (timer) window.clearTimeout(timer);
                el.classList.add('is-leaving');
                window.setTimeout(() => el.remove(), 200);
            };
            close.addEventListener('click', remove);
            if (timeout > 0) timer = window.setTimeout(remove, timeout);

            return remove;
        },

        /**
         * Move focus into an overlay, remembering where it came from.
         * Call with the container; focus lands on the first focusable child
         * unless one is passed explicitly.
         */
        trapFocus(container, preferred) {
            if (!container) return () => {};
            const previous = document.activeElement;
            const target = preferred
                || container.querySelector('input:not([type=hidden]), select, textarea, button');
            if (target) target.focus();
            return () => {
                if (previous && typeof previous.focus === 'function') previous.focus();
            };
        },

        /**
         * Open/close side effects for a modal dialog, driven by the caller
         * watching its own `open` flag and calling sync().
         *
         * Fixes the three things a bare x-show dialog gets wrong on a phone:
         * the page behind it still scrolls, Escape does nothing, and focus is
         * never moved into the dialog (so a screen reader stays on the list
         * behind it and closing dumps you back at the top of the document).
         *
         * @param {() => boolean} isOpen  reads the component's open flag
         * @param {() => void} close      the component's own close action
         * @param {() => (Element|null)} [getCard]  resolves the .modal-card
         * @returns {{sync: () => void, teardown: () => void}}
         */
        modalState(isOpen, close, getCard) {
            let attached = false;
            let restoreFocus = null;
            let onKeydown = null;
            let generationCounter = 0;

            const teardown = () => {
                if (!attached) return;
                attached = false;
                generationCounter += 1;
                this.unlockScroll();
                if (onKeydown) {
                    document.removeEventListener('keydown', onKeydown);
                    onKeydown = null;
                }
                if (restoreFocus) {
                    restoreFocus();
                    restoreFocus = null;
                }
            };

            return {
                sync() {
                    if (!!isOpen() === attached) return;
                    if (!isOpen()) {
                        teardown();
                        return;
                    }
                    attached = true;
                    this.lockScroll();
                    onKeydown = (event) => {
                        if (event.key !== 'Escape') return;
                        event.preventDefault();
                        event.stopPropagation();
                        close();
                    };
                    document.addEventListener('keydown', onKeydown);
                    // wait for the dialog to be painted before moving focus
                    const generation = ++generationCounter;
                    requestAnimationFrame(() => {
                        // the dialog may have closed again before this frame
                        if (!attached || generation !== generationCounter) return;
                        const card = getCard && getCard();
                        if (!card || !card.isConnected) return;
                        const previous = document.activeElement;
                        card.focus();
                        restoreFocus = () => {
                            if (previous && previous.isConnected) previous.focus();
                        };
                    });
                },
                teardown
            };
        }
    };
})();