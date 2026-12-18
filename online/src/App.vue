<script setup>
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Compass, UsersRound, CircleUserRound, History, Heart, Bookmark, Send, MessageCircle,
  ChartNoAxesColumn, Search, Plus, LogOut, Sun, Moon, Monitor, ChevronRight, X } from 'lucide-vue-next'
import { state, init, requireUser, setUser, warn } from './state'
import { avatar } from './gallery'
import { api } from './api'
import Dialogs from './components/Dialogs.vue'

const route = useRoute(), router = useRouter()
const search = ref(''), menu = ref(false), field = ref(null), panel = ref(null)
let opener, afterLogin
const tabs = [
  ['发现', '/', Compass], ['关注','/following',UsersRound], ['收藏','/saved',Bookmark]
]
const links = computed(() => [
  ['观看历史','/history',History], ['我的点赞','/liked',Heart],
  ['我的转发','/shares',Send], ['我的评论','/comments',MessageCircle],
  [state.user?.admin?'全站行为':'行为查询','/activity',ChartNoAxesColumn]
])
const modes = [['light','浅色',Sun],['dark','深色',Moon],['system','系统',Monitor]]
const dark = window.matchMedia('(prefers-color-scheme: dark)')
const theme = ref('light')
try {
  const saved = localStorage.getItem('guangyu.theme')
  if (modes.some(([value])=>value===saved)) theme.value = saved
} catch { /* A storage-restricted browser can still switch themes. */ }
function applyTheme(){
  const night = theme.value==='dark' || (theme.value==='system' && dark.matches)
  document.documentElement.dataset.theme = night ? 'dark' : 'light'
  document.documentElement.classList.toggle('dark',night)
}
function choose(value) {
  theme.value = value
  try { localStorage.setItem('guangyu.theme', value) } catch {}
  applyTheme()
}
applyTheme()
watch(()=>route.fullPath,()=>{
  search.value = String(route.query.keyword || '')
  menu.value=false
},{immediate:true})
watch(()=>state.modal,(mode,previous)=>{
  if(mode)menu.value=false
  if(!mode && ['login','register'].includes(previous)){
    const resume = afterLogin
    afterLogin = null
    if(state.user && resume) {
      if(resume==='publish') nextTick(()=>{state.modal='publish'})
      else router.push(resume)
    }
  }
})

function navigate(path){
  menu.value=false
  if (path==='/' || requireUser()) router.push(path)
  else afterLogin=path
}
async function logout(){
  try {await api.logout(); menu.value=false; await setUser(null); router.replace('/')}
  catch(e){warn(e)}
}
function publish(){
  menu.value=false
  if(requireUser()) state.modal='publish'
  else afterLogin='publish'
}
function submit(){
  const keyword = search.value.trim()
  search.value = keyword
  field.value?.blur()
  router.push({path:'/',query:{keyword:keyword||undefined}})
}
function toggleMenu(event){
  opener = event.currentTarget
  menu.value=!menu.value
  if(menu.value && event.detail===0) nextTick(()=>panel.value?.querySelector('button')?.focus())
}
function closeOutside(e) {
  if (!e.target.closest('.account-trigger,.account-panel')) menu.value=false
}
function shortcuts(e){
  if(e.defaultPrevented || e.isComposing || state.modal || document.querySelector('.el-overlay:not([style*="display: none"])'))return
  if (e.key==='Escape' && (menu.value || document.activeElement===field.value)) {
    e.preventDefault()
    if(menu.value){ menu.value=false;opener?.focus() }
    else field.value.blur()
  }
  if(e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input,textarea,select,[contenteditable]')){
    e.preventDefault()
    field.value?.select()
  }
}
onMounted(()=>{
  const firstOwner = new URLSearchParams(location.search).get('owner') === '1'
  if(firstOwner) history.replaceState(history.state, '', '/'+location.hash)
  init().then(()=>{ if(firstOwner && !state.user) state.modal = 'register' })
  dark.addEventListener('change',applyTheme)
  document.addEventListener('pointerdown',closeOutside)
  document.addEventListener('focusin',closeOutside)
  window.addEventListener('keydown',shortcuts,true)
})
onUnmounted(()=>{
  dark.removeEventListener('change',applyTheme)
  document.removeEventListener('pointerdown',closeOutside)
  document.removeEventListener('focusin',closeOutside)
  window.removeEventListener('keydown',shortcuts,true)
})
</script>

<template>
  <header class="topbar">
    <div class="bar-inner">
      <RouterLink to="/" class="brand" aria-label="光屿首页" @click="menu=false"><img src="/mark.svg" alt="">光屿</RouterLink>
      <nav class="desktop-nav" aria-label="主导航">
        <button v-for="([label,path]) in tabs" :key="label" :aria-current="route.path===path?'page':undefined" @click="navigate(path)">{{label}}</button>
        <button v-if="state.user?.admin" :aria-current="route.path==='/activity'?'page':undefined" @click="navigate('/activity')">全站行为</button>
      </nav>
      <form class="site-search" role="search" @submit.prevent="submit">
        <button aria-label="搜索"><Search/></button>
        <input ref="field" v-model="search" type="search" placeholder="搜索视频" maxlength="100" aria-label="搜索视频标题" autocomplete="off" enterkeyhint="search">
        <kbd v-if="!search">/</kbd>
        <button type="button" v-else @click="search=''; submit()" aria-label="清空搜索"><X/></button>
      </form>
      <button class="primary publish-button" aria-label="发布作品" @click="publish"><Plus/>发布</button>
      <button v-if="state.ready && !state.user" class="plain login-link" @click="state.modal='login'">登录</button>
      <button class="account-trigger desktop-user" :aria-expanded="menu" :aria-label="state.user?'我的空间':'外观设置'" @click="toggleMenu">
        <img v-if="state.user" class="avatar" :src="avatar(state.user.id)" alt="">
        <Moon v-else-if="theme==='dark'"/><Sun v-else/>
      </button>
      <Transition name="pop">
        <div v-if="menu" ref="panel" class="account-panel app-popover" aria-label="我的空间">
          <template v-if="state.user">
            <button class="profile-link" @click="navigate('/user/'+state.user.id)">
              <img class="avatar" :src="avatar(state.user.id)" alt="">
              <span class="cut"><b class="cut">{{state.user.nickname}}</b><small>个人主页 · {{state.user.admin?'管理员':'@'+state.user.account}}</small></span>
              <ChevronRight/>
            </button>
            <button v-for="([label,path,icon]) in links" :key="label" :class="{active:route.path===path}" @click="navigate(path)">
              <component :is="icon"/>{{label}}
            </button>
          </template>
          <button v-else class="plain mobile-login" @click="state.modal='login'"><CircleUserRound/>登录 / 注册</button>
          <div class="theme-group">
            <small>外观</small>
            <div role="group" aria-label="外观模式">
              <button v-for="[value,label,icon] in modes" :key="value" :aria-pressed="theme===value" @click="choose(value)">
                <component :is="icon"/>{{label}}
              </button>
            </div>
          </div>
          <button class="sign-out" v-if="state.user" @click="logout"><LogOut/>退出登录</button>
        </div>
      </Transition>
    </div>
  </header>
  <main :class="{'gallery-page': ['/', '/following','/saved','/liked'].includes(route.path)}">
    <div v-if="!state.ready" class="empty loading" role="status">正在加载…</div>
    <div v-else-if="route.meta.private&&!state.user" class="empty">
      <CircleUserRound/><p>登录后即可查看{{route.meta.title}}</p>
      <button class="primary" @click="state.modal='login'">登录</button>
    </div>
    <RouterView v-else :key="route.fullPath+'-'+state.version"/>
  </main>
  <nav class="mobile-nav" aria-label="移动导航">
    <template v-for="([label,path,icon],i) in tabs" :key="label">
      <button v-if="i===2" class="mobile-publish" aria-label="发布作品" @click="publish"><Plus/></button>
      <button :aria-current="route.path===path?'page':undefined" @click="navigate(path)"><component :is="icon"/>{{label}}</button>
    </template>
    <button class="account-trigger" :aria-expanded="menu" :aria-current="!tabs.some(t=>t[1]===route.path)&&!route.path.startsWith('/video/')?'page':undefined" @click="toggleMenu"><CircleUserRound/>我的</button>
  </nav>
  <Dialogs/>
</template>
