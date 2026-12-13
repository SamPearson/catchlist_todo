/**
 * Client-side API helper for Alpine.js components
 * Automatically handles auth tokens and common error cases
 */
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

    return {
        /**
         * Freeze the page behind an overlay.
         * `overflow: hidden` alone is not enough on iOS: the document can still
         * rubber-band under the fixed overlay. Pinning the body at its current
         * offset is the only reliable way, so we record the offset and restore
         * it exactly on unlock.
         */
        lockScroll() {
            if (document.body.style.position === 'fixed') return;
            scrollY = window.scrollY;
            document.body.style.position = 'fixed';
            document.body.style.top = `-${scrollY}px`;
            document.body.style.left = '0';
            document.body.style.right = '0';
            document.body.style.width = '100%';
        },

        unlockScroll() {
            if (document.body.style.position !== 'fixed') return;
            document.body.style.position = '';
            document.body.style.top = '';
            document.body.style.left = '';
            document.body.style.right = '';
            document.body.style.width = '';
            window.scrollTo(0, scrollY);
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