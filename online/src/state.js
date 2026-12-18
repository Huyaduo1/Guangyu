import { reactive, ref, onScopeDispose } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/message-box/style/css'
import { api } from './api'
import { clearQueue } from './gallery'

export const state = reactive({ user: null, categories: [], modal: '', ready: false, version: 0 })
export const kinds = {PLAY:'播放',LIKE:'点赞',UNLIKE:'取消点赞',SAVE:'收藏',UNSAVE:'取消收藏',
  SHARE:'转发',COMMENT:'评论',DELETE_COMMENT:'删除评论',FOLLOW:'关注',UNFOLLOW:'取消关注'}
export const date = value => value?.replace('T', ' ').slice(0, 19) || '—'
export const warn = e => ElMessage.error(e.message || String(e))
export const success = text => ElMessage.success({message:text,duration:1600,offset:78})
export async function confirmAction(message, title='确认操作') {
  try {
    await ElMessageBox.confirm(message, title, {
      confirmButtonText: title.includes('删除') || message.includes('删除') ? '删除' : '确认',
      cancelButtonText:'取消', closeOnClickModal:false, customClass:'gy-confirm',
      autofocus:false
    })
    return true
  } catch { return false }
}
export const requireUser = () => {
  if (state.user) return true
  state.modal = 'login'
  return false
}
export async function setUser(actor) {
  ElMessage.closeAll()
  if (state.user?.id !== actor?.id) clearQueue()
  state.user = actor ? { ...await api.profile(actor.id), ...actor } : null
  state.version++
}
export async function init() {
  try {
    const [actor, categories] = await Promise.all([api.me().catch(e => {
      if (e.status !== 401) throw e
      return null
    }), api.categories()])
    state.categories = categories
    await setUser(actor)
  } catch (e) { warn(e) }
  finally { state.ready = true }
}
window.addEventListener('session-expired', () => {
  clearQueue()
  state.user = null
  state.modal = 'login'
  state.version++
})

// 页面切换时忽略过期响应，避免把上一页的数据覆盖到当前页。
export function useLoad(fetcher) {
  const data = ref(null), error = ref(''), loading = ref(false)
  let ticket = 0
  onScopeDispose(() => { ticket++ })
  async function load() {
    const n = ++ticket
    error.value = ''
    loading.value = true
    try {
      const value = await fetcher()
      if (n === ticket) data.value = value
    } catch (e) { if (n === ticket) error.value = e.message }
    finally { if (n === ticket) loading.value = false }
  }
  load()
  return {data, error, loading, load}
}
