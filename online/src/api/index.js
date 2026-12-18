import axios from 'axios'

const http = axios.create({ baseURL: '/api', timeout: 20000, withCredentials: true })
http.interceptors.response.use(response => {
  const result = response.data
  if (result?.code === 200) return result.data
  throw new Error(result?.message || '接口响应异常，请检查后端服务')
}, error => {
  const status = error.response?.status
  if (status === 403 && error.response?.data?.expired) location.replace('/invite')
  const message = error.response?.data?.message
  if (status === 401 && !['/users/me', '/users/login'].includes(error.config?.url)) {
    window.dispatchEvent(new Event('session-expired'))
  }
  return Promise.reject(Object.assign(new Error(message || (status && status < 500 ?
    '请求失败，请检查输入' : '网络连接异常，请稍后重试')), { status }))
})

const get = (url, params) => http.get(url, { params })
const toggle = (url, enabled) => enabled ? http.post(url) : http.delete(url)

// 重试复用同一个请求编号。下一次主动操作会重新生成。
async function event(id, type) {
  const key = crypto.randomUUID()
  const send = () => http.post('/videos/' + id + '/' + type, null, { headers: { 'Idempotency-Key': key } })
  try { return await send() }
  catch (e) { if (!e.status || e.status >= 500) return send(); throw e }
}

export const api = {
  register: data => http.post('/users/register', data),
  login: data => http.post('/users/login', data),
  logout: () => http.post('/users/logout'),
  me: () => get('/users/me'),
  updateProfile: data => http.put('/users/me', data),
  profile: id => get('/users/' + id),
  follow: (id, enabled) => toggle('/users/' + id + '/follow', enabled),
  people: (id, type, page) => get('/users/' + id + '/' + type, { page }),
  categories: () => get('/categories'),
  videos: params => get('/videos', params),
  video: id => get('/videos/' + id),
  media: id => '/api/videos/' + id + '/media',
  publish: (data, progress) => http.post('/videos', data, {timeout: 300000, onUploadProgress: progress}),
  edit: (id, data) => http.put('/videos/' + id, data),
  remove: id => http.delete('/videos/' + id),
  like: (id, enabled) => toggle('/videos/' + id + '/like', enabled),
  favorite: (id, enabled) => toggle('/videos/' + id + '/favorite', enabled),
  play: id => event(id, 'play'),
  share: id => event(id, 'share'),
  comments: (id, page) => get('/videos/' + id + '/comments', { page }),
  comment: (id, body) => http.post('/videos/' + id + '/comments', { body }),
  deleteComment: id => http.delete('/comments/' + id),
  history: params => get('/users/me/history', params),
  activities: params => get('/activities', params),
  videoStats: id => get('/statistics/videos/' + id),
  userStats: id => get('/statistics/users/' + id),
  platform: () => get('/statistics/platform')
}
