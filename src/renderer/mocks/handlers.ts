import { http, HttpResponse } from 'msw'

export const handlers = [
  // Example handler
  http.get('/agent/profiles', () => {
    return HttpResponse.json({
      profiles: [
        { id: 'profile-1', name: 'Local', provider_kind: 'ollama', auth_mode: 'api_key', base_url: '', model: 'llama3', stability: 'GA', is_default: true, has_secret: false }
      ]
    })
  }),

  http.get('/agent/threads', () => {
    return HttpResponse.json({ threads: [] })
  }),
]
