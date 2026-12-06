async function req(path, { method = 'GET', body, form } = {}) {
  const opts = { method, credentials: 'include', headers: {} }
  if (form) opts.body = form
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json'
    opts.body = JSON.stringify(body)
  }
  const res = await fetch(path, opts)
  if (!res.ok) {
    let detail = 'Ошибка запроса'
    try { detail = (await res.json()).detail || detail } catch { /* ignore */ }
    throw Object.assign(new Error(detail), { status: res.status })
  }
  return res.status === 204 ? null : res.json()
}

export const api = {
  authStatus: () => req('/api/auth/status'),
  login: (pin) => req('/api/auth/login', { method: 'POST', body: { pin } }),

  list: (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null))
    return req('/api/fantasies?' + new URLSearchParams(clean))
  },
  quick: (file, description = '') => {
    const form = new FormData()
    if (file) form.append('media', file)
    form.append('description', description)
    return req('/api/fantasies/quick', { method: 'POST', form })
  },
  update: (id, data) => req(`/api/fantasies/${id}`, { method: 'PUT', body: data }),
  remove: (id) => req(`/api/fantasies/${id}`, { method: 'DELETE' }),
  replaceMedia: (id, file) => {
    const form = new FormData()
    form.append('media', file)
    return req(`/api/fantasies/${id}/media`, { method: 'POST', form })
  },
  removeMedia: (id) => req(`/api/fantasies/${id}/media`, { method: 'DELETE' }),
  bulkMode: (ids, mode) => req('/api/fantasies/bulk/mode', { method: 'POST', body: { ids, mode } }),
  bulkDelete: (ids) => req('/api/fantasies/bulk/delete', { method: 'POST', body: { ids } }),
  reorder: (ids) => req('/api/fantasies/reorder', { method: 'POST', body: { ids } }),

  start: (mode, boldness) => req('/api/game/start', { method: 'POST', body: { mode, boldness } }),
  current: () => req('/api/game'),
  done: () => req('/api/game/done', { method: 'POST' }),
  skip: () => req('/api/game/skip', { method: 'POST' }),
  heat: (heat) => req('/api/game/heat', { method: 'POST', body: { heat } }),
  switch: () => req('/api/game/switch', { method: 'POST' }),
  clearSkipped: () => req('/api/game/clear-skipped', { method: 'POST' }),
  stop: () => req('/api/game/stop', { method: 'POST' }),
}