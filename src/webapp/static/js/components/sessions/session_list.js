// Session List - Manages a dynamic list of sessions
function sessionList(initialSessions) {
    return {
        initialSessions: initialSessions,
        sessions: initialSessions,
        error: null,

        init() {
            if (!this.eventListenersAdded) {
                window.addEventListener('sessions-search', (e) => this.onSessionsSearch(e));
                window.addEventListener('sessions-updated', (e) => this.onSessionsUpdated(e));
                window.addEventListener('sessions-deleted', (e) => this.onSessionsDeleted(e));
                this.eventListenersAdded = true;
            }
        },

        onSessionsSearch(event) {
            const { sessions } = event.detail;
            this.sessions = sessions;
            this.error = null;
        },

        onSessionsUpdated(event) {
            const { sessions } = event.detail;
            this.sessions = sessions;
            this.error = null;
        },

        // Filtering is server-side, so just drop the row from the visible
        // list. The next search re-fetches from the API anyway.
        onSessionsDeleted(event) {
            const { sessionId } = event.detail;
            this.sessions = this.sessions.filter(s => s.id !== sessionId);
        }
    };
}