<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElDialog } from 'element-plus'
import { Eye, EyeOff, LoaderCircle, X } from 'lucide-vue-next'
import 'element-plus/es/components/dialog/style/css'
import { api } from '../api'
import { state, setUser, success } from '../state'
import { avatar } from '../gallery'
import VideoPicker from './VideoPicker.vue'

const router = useRouter()
const titles = { login: '登录光屿', register: '创建账号', publish: '发布作品', profile: '编辑资料', edit: '编辑作品' }
const buttons = { login: '登录', register: '注册并登录', publish: '立即发布' }
const mode = ref('')
const auth = computed(() => mode.value === 'login' || mode.value === 'register')
const publishing = computed(() => mode.value === 'publish')
const busy = ref(false)
const showPassword = ref(false)
const error = ref('')
const progress = ref(0)
const file = ref(null)
const form = reactive({})
const editor = ref(null)
const waiting = ref(false)
let draft = null
let owner

async function loadCategories() {
  waiting.value = true
  try {
    state.categories = await api.categories()
    if (publishing.value) form.categoryId = state.categories[0]?.id
  } catch (e) {
    if (publishing.value) error.value = e.message
  } finally {
    waiting.value = false
  }
}

function focusField(name) {
  nextTick(() => editor.value?.elements.namedItem(name)?.focus())
}

watch(() => state.modal, (next, previous) => {
  if (!next) {
    draft = null
    return
  }
  // 重新登录后只向原作者恢复尚未提交的发布内容。
  if (previous === 'publish' && next === 'login') draft = { owner, form: { ...form }, file: file.value }
  const account = auth.value && previous ? form.account : ''
  mode.value = next
  error.value = ''
  showPassword.value = false
  progress.value = 0
  file.value = null
  Object.assign(form, { account, password: '', nickname: '', bio: '', title: '', intro: '', categoryId: state.categories[0]?.id })
  if (next === 'profile') Object.assign(form, { nickname: state.user.nickname, bio: state.user.bio || '' })
  if (next === 'edit') Object.assign(form, { title: state.video.title, intro: state.video.intro || '' })
  if (next === 'publish') {
    owner = state.user.id
    if (draft?.owner === owner) {
      Object.assign(form, draft.form)
      file.value = draft.file
      draft = null
    }
    if (!state.categories.length) loadCategories()
  }
  if (previous && auth.value) focusField('account')
}, { immediate: true })

function close() {
  if (!busy.value) state.modal = ''
}
function reset() {
  if (state.modal) return
  form.password = ''
  file.value = null
  mode.value = ''
}
function invalid(field, message) {
  error.value = message
  if (field) focusField(field)
}
async function submit() {
  if (busy.value || !state.modal) return
  const action = mode.value
  const { account, password, nickname, bio, title, intro, categoryId } = form
  error.value = ''
  if (auth.value && !account.trim()) return invalid('account', '请输入账号')
  if (action === 'register' && !/^[a-zA-Z0-9_]{3,32}$/.test(account.trim())) return invalid('account', '账号需为 3 至 32 位字母、数字或下划线')
  if (['profile', 'register'].includes(action) && !nickname.trim()) return invalid('nickname', '请输入昵称')
  if (auth.value && (!password.trim() || password.length < 8)) return invalid('password', '密码至少需要 8 位')
  if (publishing.value && !file.value) return invalid(null, '请先选择视频文件')
  if ((publishing.value || action === 'edit') && !title.trim()) return invalid('title', '请输入作品标题')
  if (publishing.value && !categoryId) return invalid('categoryId', '请选择作品分类')

  busy.value = true
  try {
    if (auth.value) {
      const credentials = { account: account.trim(), password }
      if (action === 'register') await api.register({ ...credentials, nickname: nickname.trim() })
      await setUser(await api.login(credentials))
      success(action === 'register' ? '注册成功，已登录' : '登录成功')
      if (draft && draft.owner === state.user.id) {
        state.modal = 'publish'
        return
      }
    } else if (publishing.value) {
      progress.value = 0
      const data = new FormData()
      data.append('file', file.value)
      data.append('categoryId', categoryId)
      data.append('title', title.trim())
      data.append('intro', intro.trim())
      const id = await api.publish(data, event => { progress.value = Math.round((event.progress || 0) * 100) })
      await router.push('/video/' + id)
      success('作品已发布')
    } else if (action === 'profile') {
      await api.updateProfile({ nickname: nickname.trim(), bio: bio.trim() })
      await setUser({ id: state.user.id, admin: state.user.admin })
      success('资料已保存')
    } else if (action === 'edit') {
      await api.edit(state.video.id, { title: title.trim(), intro: intro.trim() })
      state.version++
      success('作品已更新')
    }
    state.modal = ''
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <ElDialog :model-value="!!state.modal" class="gy-dialog" :class="{ 'gy-publish-dialog': publishing, 'gy-auth-dialog': auth }"
    modal-class="gy-modal" transition="gy-float" :title="titles[mode]" align-center append-to-body destroy-on-close
    :show-close="false" :close-on-click-modal="false" :close-on-press-escape="!busy"
    @open-auto-focus="auth && focusField('account')" @update:model-value="close" @closed="reset">
    <template #header>
      <div class="compose-heading">
        <img v-if="auth" src="/mark.svg" alt="" width="34" height="34">
        <h2 class="el-dialog__title">{{ titles[mode] }}</h2>
        <button class="icon" type="button" aria-label="关闭" :disabled="busy" @click="close"><X/></button>
      </div>
    </template>
    <form v-if="mode" :key="mode" ref="editor" class="compose-form" novalidate :aria-busy="busy"
      @submit.prevent="submit" @input="error = ''">
      <fieldset :disabled="busy">
        <template v-if="auth">
          <label>账号<input name="account" v-model="form.account" required maxlength="32"
            :placeholder="mode === 'login' ? '请输入账号' : '3–32 位字母、数字或下划线'" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
          <label v-if="mode === 'register'">昵称<input name="nickname" v-model="form.nickname" required maxlength="32" placeholder="你的公开昵称" autocomplete="nickname"></label>
          <div class="password-field">
            <label>密码<input :type="showPassword ? 'text' : 'password'" name="password" v-model="form.password" required minlength="8" maxlength="128"
              :placeholder="mode === 'login' ? '请输入密码' : '至少 8 位'" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"></label>
            <button class="icon" type="button" :aria-label="showPassword ? '隐藏密码' : '显示密码'" @click="showPassword = !showPassword">
              <EyeOff v-if="showPassword"/><Eye v-else/>
            </button>
          </div>
        </template>
        <template v-else-if="mode === 'profile'">
          <div class="compose-account" v-if="state.user">
            <img :src="avatar(state.user.id)" alt="" width="44" height="44">
            <span class="cut">@{{ state.user.account }}</span>
          </div>
          <label>昵称<input name="nickname" v-model="form.nickname" required maxlength="32" autocomplete="nickname"></label>
          <label>简介<textarea name="bio" v-model="form.bio" rows="4" maxlength="240" placeholder="介绍一下自己"></textarea></label>
        </template>
        <template v-else>
          <VideoPicker v-if="publishing" v-model="file" :disabled="busy" @error="error = $event"/>
          <div class="work-fields">
            <label>作品标题<input name="title" v-model="form.title" maxlength="100" placeholder="给作品起个名字" required></label>
            <label>作品简介
              <textarea name="intro" v-model="form.intro" rows="4" maxlength="600" placeholder="分享拍摄时的故事（选填）"></textarea>
              <small>{{ form.intro.length }} / 600</small>
            </label>
            <label v-if="publishing && state.categories.length">分类
              <select v-model="form.categoryId" name="categoryId" required>
                <option v-for="c in state.categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </label>
            <button v-else-if="publishing" type="button" :disabled="waiting" @click="loadCategories">
              {{ waiting ? '正在读取分类…' : '重新读取分类' }}
            </button>
          </div>
        </template>
      </fieldset>
      <p class="compose-error" v-if="error" role="alert">{{ error }}</p>
      <div class="compose-buttons">
        <progress v-if="publishing && busy" :value="progress" max="100" aria-label="视频上传进度"></progress>
        <button v-else-if="!auth" type="button" :disabled="busy" @click="close">取消</button>
        <button class="primary" type="submit" :disabled="busy || (publishing && !state.categories.length)">
          <LoaderCircle v-if="busy" class="compose-spin"/>
          {{ busy ? (publishing ? progress < 100 ? '上传中 ' + progress + '%' : '发布中…' : '处理中…') : buttons[mode] || '保存修改' }}
        </button>
      </div>
      <button v-if="auth" type="button" class="plain switch-account" :disabled="busy" @click="state.modal = mode === 'login' ? 'register' : 'login'">
        {{ mode === 'login' ? '没有账号？' : '已有账号？' }}<span>{{ mode === 'login' ? '立即注册' : '去登录' }}</span>
      </button>
    </form>
  </ElDialog>
</template>

<style>
.gy-modal.el-overlay{background:rgba(11,15,25,.36);backdrop-filter:blur(6px)}
.gy-modal .el-overlay-dialog{padding:16px 12px;overscroll-behavior:contain}
.gy-modal .gy-dialog{
  --el-dialog-width:440px;--el-dialog-padding-primary:28px;--el-dialog-bg-color:var(--paper);
  --el-dialog-border-radius:20px;--el-dialog-box-shadow:0 24px 75px rgba(0,0,0,.18);
  max-width:100%;color:var(--ink);flex-shrink:0
}
.gy-modal .gy-auth-dialog{--el-dialog-width:402px}
.gy-modal .gy-publish-dialog{--el-dialog-width:870px}
.gy-dialog .el-dialog__header{padding:0 0 23px}
.gy-dialog .el-dialog__body{color:var(--ink)}
.gy-float-enter-active,.gy-float-leave-active{transition:opacity .24s ease}
.gy-float-enter-active .gy-dialog,.gy-float-leave-active .gy-dialog{transition:transform .24s cubic-bezier(.22,.74,.26,1)}
.gy-float-enter-from,.gy-float-leave-to{opacity:0}
.gy-float-enter-from .gy-dialog,.gy-float-leave-to .gy-dialog{transform:translateY(13px) scale(.99)}
@media(max-width:700px){
  .gy-modal .gy-dialog{--el-dialog-padding-primary:20px}
  .gy-modal:has(.gy-publish-dialog) .el-overlay-dialog{padding:0}
  .gy-modal .gy-publish-dialog{min-height:100%;--el-dialog-border-radius:0;padding:calc(20px + env(safe-area-inset-top)) 18px calc(20px + env(safe-area-inset-bottom))}
}
</style>
<style scoped>
.compose-heading{display:flex;align-items:center;gap:10px}
.compose-heading .el-dialog__title{font-size:21px;font-weight:650;line-height:1.4;color:var(--ink);margin:0}
.compose-heading button{margin-left:auto;border-radius:50%;background:var(--fill);width:33px;height:33px;color:var(--muted);padding:0}
.compose-heading button:hover,.password-field button:hover{color:var(--ink)}
.compose-form fieldset,.work-fields{display:grid;gap:17px;grid-template-columns:minmax(0,1fr);margin:0;padding:0;border:0;min-width:0}
.gy-publish-dialog .compose-form fieldset{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:26px}
.compose-form label{display:grid;gap:7px;min-width:0;font-weight:550;font-size:14px}
.compose-form :is(input,select,textarea){width:100%;min-width:0;font-size:14px;font-weight:400;color:var(--ink);border:1px solid var(--line);border-radius:10px;background:var(--bg);padding:10px 12px;line-height:1.5}
.compose-form input,.compose-form select{height:44px}
.compose-form :is(input,select,textarea):focus{border-color:var(--blue);box-shadow:0 0 0 3px var(--soft)}
.compose-form textarea{resize:vertical}
.compose-form small{justify-self:end;color:var(--muted);font-size:12px;font-weight:400;line-height:1.1}
.password-field{position:relative}
.password-field input{padding-right:45px}
.password-field button{width:44px;height:44px;position:absolute;right:0;bottom:0;color:var(--muted);background:transparent}
.compose-error{color:var(--danger);font-size:13px;margin:14px 0 0;overflow-wrap:anywhere}
.compose-account{display:flex;align-items:center;gap:12px;font-size:14px;color:var(--sub)}
.compose-account img{border-radius:50%}
.compose-buttons{display:flex;gap:12px;align-items:center;justify-content:flex-end;margin-top:24px}
.compose-buttons button{min-height:42px;padding-inline:22px}
.compose-buttons progress{flex:1;min-width:0;height:7px;accent-color:var(--blue)}
.gy-auth-dialog .compose-buttons button{width:100%;font-size:15px;height:44px}
.compose-form .switch-account{display:flex;gap:2px;margin:14px auto -7px;font-weight:400;font-size:13px;color:var(--muted)}
.switch-account span{font-weight:550;color:var(--blue)}
.compose-spin{animation:compose-spin .9s linear infinite}
@keyframes compose-spin{to{transform:rotate(360deg)}}
@media(max-width:700px){
  .gy-publish-dialog .compose-form fieldset{grid-template-columns:minmax(0,1fr);gap:18px}
  .compose-form :is(input,select,textarea){font-size:16px}
  .compose-form .switch-account,.compose-buttons button{min-height:44px}
  .compose-heading button::after{content:"";position:absolute;width:44px;height:44px}
}
</style>
