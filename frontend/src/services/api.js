import axios from 'axios'

const api = axios.create({
    baseURL: '/',
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
})


const TOKEN_KEY = 'enterprise_rag_access_token'

export function getAccessToken() {
    return localStorage.getItem(TOKEN_KEY)
}

export function setAccessToken(token) {
    localStorage.setItem(TOKEN_KEY, token)
}

export function clearAccessToken() {
    localStorage.removeItem(TOKEN_KEY)
}

// Automatically attach JWT to every Axios request.
api.interceptors.request.use(
    (config) => {
        const token = getAccessToken()

        if (token) {
            config.headers.Authorization = `Bearer ${token}`
        }

        return config
    },
    (error) => Promise.reject(error),
)

// Clear expired/invalid sessions.
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            clearAccessToken()

            if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('auth:expired'))
            }
        }

        return Promise.reject(error)
    },
)

export const authApi = {
    login: (payload) => api.post('/api/v1/auth/login', payload),

    register: (payload) => api.post('/api/v1/auth/register', payload),

    me: () => api.get('/api/v1/auth/me'),
}


// ==========================================
// DASHBOARD APIs
// ==========================================

export const getDashboardOverview = async() => {
    const response = await api.get('/api/v1/dashboard/overview')
    return response.data
}

// ==========================================
// DOCUMENT MANAGEMENT APIs
// ==========================================

export const getDocuments = async(params = {}) => {
    const response = await api.get('/api/v1/documents', {
        params,
    })

    return response.data
}

export const getDocumentDetails = async(documentId) => {
    const response = await api.get(
        `/api/v1/documents/${encodeURIComponent(documentId)}`
    )

    return response.data
}

export const uploadDocument = async({
    file,
    department,
    accessLevel = 'employee',
    uploadedBy,
    onUploadProgress,
}) => {
    const formData = new FormData()

    formData.append('file', file)

    if (department) {
        formData.append('department', department)
    }

    formData.append('access_level', accessLevel)

    if (uploadedBy) {
        formData.append('uploaded_by', uploadedBy)
    }

    const response = await api.post(
        '/api/v1/documents/upload',
        formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
            onUploadProgress,
        }
    )

    return response.data
}

export const processDocument = async(documentId) => {
    const response = await api.post(
        `/api/v1/documents/${encodeURIComponent(documentId)}/process`, {}, {
            timeout: 300000,
        }
    )

    return response.data
}

// ==========================================
// EVALUATION APIs
// ==========================================

export const runEvaluation = async() => {
    const response = await api.post(
        '/api/v1/evaluation/run', {}, {
            timeout: 300000,
        }
    )

    return response.data
}

export const getEvaluationHistory = async(limit = 10) => {
    const response = await api.get('/api/v1/evaluation/history', {
        params: {
            limit,
        },
    })

    return response.data
}

export const getEvaluationRunDetails = async(runId) => {
    const response = await api.get(
        `/api/v1/evaluation/history/${encodeURIComponent(runId)}`
    )

    return response.data
}

// ==========================================
// KNOWLEDGE GRAPH APIs
// ==========================================

export const getKnowledgeGraphOverview = async() => {
    const response = await api.get('/api/v1/knowledge-graph/overview')
    return response.data
}

export const getKnowledgeGraph = async(params = {}) => {
    const response = await api.get('/api/v1/knowledge-graph/graph', {
        params,
    })

    return response.data
}

export const searchKnowledgeGraphEntities = async(params = {}) => {
    const response = await api.get('/api/v1/knowledge-graph/entities', {
        params,
    })

    return response.data
}

export const getKnowledgeGraphEntityDetails = async(entityId) => {
    const response = await api.get(
        `/api/v1/knowledge-graph/entities/${encodeURIComponent(entityId)}`
    )

    return response.data
}

export const getKnowledgeGraphNeighbors = async(entityId) => {
    const response = await api.get(
        `/api/v1/knowledge-graph/entities/${encodeURIComponent(entityId)}/neighbors`
    )

    return response.data
}

// ==========================================
// CHAT APIs
// ==========================================

// Normal non-streaming chat
export const askChatQuestion = async(
    question,
    conversationId = null
) => {
    const payload = {
        question,
    }

    if (conversationId) {
        payload.conversation_id = conversationId
    }

    const response = await api.post(
        '/api/v1/chat/query',
        payload, {
            timeout: 180000,
        }
    )

    return response.data
}

// ==========================================
// STREAMING CHAT API
// ==========================================

export const streamChatQuestion = async(
    question,
    conversationId = null,
    onEvent,
    signal,
    options = {}
) => {
    const payload = {
        question,
        ...(conversationId ? { conversation_id: conversationId } : {}),
        ...(options.regenerate ? { regenerate: true } : {}),
    }

    const token = getAccessToken()

    const response = await fetch('/api/v1/chat/stream', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            ...(token ? {
                Authorization: `Bearer ${token}`,
            } : {}),
        },
        body: JSON.stringify(payload),
        signal,
    })

    // Handle HTTP errors
    if (!response.ok) {
        let message = `Request failed with status ${response.status}`

        try {
            const errorData = await response.json()
            message = errorData.detail || message
        } catch {
            // Keep default error message.
        }

        throw new Error(message)
    }

    if (!response.body) {
        throw new Error('Streaming response body is unavailable.')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()

    let buffer = ''

    // Process one complete Server-Sent Event
    const processEvent = (rawEvent) => {
        const lines = rawEvent.split('\n')

        let eventName = 'message'
        const dataLines = []

        for (const line of lines) {
            if (line.startsWith('event:')) {
                eventName = line.slice(6).trim()
            }

            if (line.startsWith('data:')) {
                let value = line.slice(5)

                // Remove one optional leading space.
                if (value.startsWith(' ')) {
                    value = value.slice(1)
                }

                dataLines.push(value)
            }
        }

        if (dataLines.length === 0) {
            return
        }

        const data = dataLines.join('\n')

        try {
            const parsedData = JSON.parse(data)

            // Notify Chat.jsx about the received event.
            if (typeof onEvent === 'function') {
                onEvent({
                    event: eventName,
                    data: parsedData,
                })
            }

            if (eventName === 'error') {
                throw new Error(
                    parsedData.message ||
                    'Streaming generation failed.'
                )
            }
        } catch (error) {
            if (error instanceof SyntaxError) {
                console.error('Invalid SSE JSON:', data)
                throw new Error('Received an invalid streaming response.')
            }

            throw error
        }
    }

    try {
        while (true) {
            const { value, done } = await reader.read()

            if (done) {
                break
            }

            buffer += decoder.decode(value, {
                stream: true,
            })

            // Normalize Windows-style line endings.
            buffer = buffer.replace(/\r\n/g, '\n')

            // Extract all complete events.
            const events = buffer.split('\n\n')

            // Retain the incomplete event for the next chunk.
            buffer = events.pop() || ''

            for (const rawEvent of events) {
                if (rawEvent.trim()) {
                    processEvent(rawEvent)
                }
            }
        }

        // Flush any remaining decoder data.
        buffer += decoder.decode()

        // Process the final event if it has no trailing blank line.
        if (buffer.trim()) {
            processEvent(buffer)
        }
    } finally {
        reader.releaseLock()
    }
}

// ==========================================
// CONVERSATION MANAGEMENT APIs
// ==========================================

// Create a new conversation
export const createConversation = async(
    title = 'New Conversation'
) => {
    const response = await api.post('/api/v1/conversations', {
        title,
    })

    return response.data
}

// Get conversations with optional search
export const getConversations = async(
    skip = 0,
    limit = 50,
    searchTerm = ''
) => {
    const response = await api.get('/api/v1/conversations', {
        params: {
            skip,
            limit,
            ...(searchTerm.trim() ? { q: searchTerm.trim() } : {}),
        },
    })

    return response.data
}

// Search conversations by title or user message
export const searchConversations = async(
    searchTerm,
    skip = 0,
    limit = 50
) => {
    const response = await api.get('/api/v1/conversations', {
        params: {
            q: searchTerm.trim(),
            skip,
            limit,
        },
    })

    return response.data
}

// Get complete conversation with messages
export const getConversationDetails = async(conversationId) => {
    const response = await api.get(
        `/api/v1/conversations/${encodeURIComponent(conversationId)}`
    )

    return response.data
}

// Rename conversation
export const renameConversation = async(
    conversationId,
    title
) => {
    const response = await api.patch(
        `/api/v1/conversations/${encodeURIComponent(conversationId)}`, {
            title,
        }
    )

    return response.data
}

// Delete conversation
export const deleteConversation = async(conversationId) => {
    const response = await api.delete(
        `/api/v1/conversations/${encodeURIComponent(conversationId)}`
    )

    return response.data
}

// ==========================================
// DEFAULT API EXPORT
// ==========================================

export default api