const API_BASE_URL = '/api';
async function request(endpoint, options = {}) {
    let csrfToken;
    const method = options.method || 'GET';
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
        const csrfResponse = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: 'same-origin', signal: options.signal });
        const csrfData = await csrfResponse.json().catch(() => ({}));
        if (!csrfResponse.ok) throw new Error(csrfData.error || 'Unable to prepare secure request.');
        csrfToken = csrfData.data.csrfToken;
    }
    const headers = {
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        ...options.headers,
    };
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
        credentials: 'same-origin',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.error || `HTTP error ${response.status}`);
        error.status = response.status;
        error.retryAfter = response.headers.get('Retry-After');
        throw error;
    }
    return data;
}
export const api = {
    public: { stats: (signal) => request('/public/stats', { signal }) },
    auth: {
        emailStatus: () => request('/auth/email-status'),
        startRegistration: (data) => request('/auth/registration/start', { method: 'POST', body: JSON.stringify(data) }),
        resendRegistration: (challenge_id) => request('/auth/registration/resend', { method: 'POST', body: JSON.stringify({ challenge_id }) }),
        verifyRegistration: (challenge_id, code) => request('/auth/registration/verify', { method: 'POST', body: JSON.stringify({ challenge_id, code }) }),
        startPasswordReset: (email) => request('/auth/password-reset/start', { method: 'POST', body: JSON.stringify({ email }) }),
        resendPasswordReset: (challenge_id) => request('/auth/password-reset/resend', { method: 'POST', body: JSON.stringify({ challenge_id }) }),
        verifyPasswordReset: (challenge_id, code) => request('/auth/password-reset/verify', { method: 'POST', body: JSON.stringify({ challenge_id, code }) }),
        completePasswordReset: (reset_token, new_password, confirm_password) => request('/auth/password-reset/complete', { method: 'POST', body: JSON.stringify({ reset_token, new_password, confirm_password }) }),
        login: (credentials) => request('/auth/login', {
            method: 'POST',
            body: JSON.stringify(credentials),
        }),
        me: () => request('/auth/me'),
        updateProfile: (name) => request('/auth/profile', { method: 'PATCH', body: JSON.stringify({ name }) }),
        changePassword: (current_password, new_password) => request('/auth/change-password', { method: 'POST', body: JSON.stringify({ current_password, new_password }) }),
        logout: () => request('/auth/logout', { method: 'POST' }),
    },
    problems: {
        list: (params) => {
            const query = new URLSearchParams();
            if (params?.topic)
                query.append('topic', params.topic);
            if (params?.difficulty)
                query.append('difficulty', params.difficulty);
            if (params?.search)
                query.append('search', params.search);
            const qStr = query.toString();
            return request(`/problems${qStr ? `?${qStr}` : ''}`);
        },
        getMetadata: () => request('/problems/metadata'),
        get: (identifier) => request(`/problems/${identifier}`),
    },
    submissions: {
        runStatus: () => request('/submissions/run-status'),
        submitStatus: () => request('/submissions/submit-status'),
        run: (problem_id, source_code, mode, custom_input, signal) => request('/submissions/run', {
            method: 'POST', signal,
            body: JSON.stringify({ problem_id, source_code, mode, ...(mode === 'custom' ? { custom_input } : {}) }),
        }),
        runSample: (problem_id, source_code) => request('/submissions/run-sample', {
            method: 'POST',
            body: JSON.stringify({ problem_id, source_code }),
        }),
        submit: (problem_id, source_code, idempotency_key, signal) => request('/submissions', {
            method: 'POST',
            signal,
            body: JSON.stringify({ problem_id, source_code, idempotency_key }),
        }),
        get: (submissionId) => request(`/submissions/${submissionId}`),
        myHistory: (limit = 20) => request(`/submissions/my-history?limit=${limit}`),
        userHistory: (userId, limit = 20) => request(`/submissions/user/${userId}?limit=${limit}`),
    },
    dashboard: {
        getStats: () => request('/dashboard/stats'),
        getProgress: () => request('/dashboard/progress'),
        leetcode: () => request('/dashboard/leetcode'),
        github: () => request('/development/summary'),
    },
    connections: {
        github: () => request('/connections/github'),
        start: () => request('/connections/github/start', { method: 'POST' }),
        repositories: () => request('/connections/github/repositories'),
        select: (repository_id) => request('/connections/github/repositories', { method: 'POST', body: JSON.stringify({ repository_id }) }),
        remove: (id) => request(`/connections/github/repositories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        disconnect: () => request('/connections/github', { method: 'DELETE' }),
        syncStatus: () => request('/connections/github/sync'),
        syncDue: () => request('/connections/github/sync/auto', { method: 'POST' }),
        syncNow: (id) => request(`/connections/github/sync/${encodeURIComponent(id)}`, { method: 'POST' }),
    },
    development: {
        status: () => request('/development/status'),
        calendar: (year) => request(`/development/calendar${year == null ? '' : `?year=${encodeURIComponent(year)}`}`),
        refreshCalendar: (year) => request(`/development/calendar/refresh${year == null ? '' : `?year=${encodeURIComponent(year)}`}`, { method: 'POST' }),
        select: (repository_id) => request('/development/repositories', { method: 'POST', body: JSON.stringify({ repository_id }) }),
        remove: (id) => request(`/development/repositories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        sync: (id) => request(`/development/sync/${encodeURIComponent(id)}`, { method: 'POST' }),
    },
    patterns: {
        list: (params) => {
            const query = new URLSearchParams();
            if (params?.category)
                query.append('category', params.category);
            if (params?.search)
                query.append('search', params.search);
            const qStr = query.toString();
            return request(`/patterns${qStr ? `?${qStr}` : ''}`);
        },
        getCategories: () => request('/patterns/categories'),
        get: (identifier, params) => {
            const query = new URLSearchParams();
            if (params?.difficulty)
                query.append('difficulty', params.difficulty);
            if (params?.search)
                query.append('search', params.search);
            const qStr = query.toString();
            return request(`/patterns/${identifier}${qStr ? `?${qStr}` : ''}`);
        },
    },
    detective: {
        getGraph: () => request('/detective/graph'),
        listConcepts: () => request('/detective/concepts'),
        getConcept: (identifier) => request(`/detective/concepts/${identifier}`),
        getAnalysis: (targetSlug) => {
            const query = new URLSearchParams();
            if (targetSlug)
                query.append('target', targetSlug);
            const qStr = query.toString();
            return request(`/detective/analysis${qStr ? `?${qStr}` : ''}`);
        },
        recalculate: () => request('/detective/recalculate', { method: 'POST' }),
    },
    health: {
        check: () => request('/health'),
    },
};
