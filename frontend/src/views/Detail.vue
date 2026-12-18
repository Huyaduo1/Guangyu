<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Heart, Bookmark, Send, ChevronLeft, ChevronRight, MessageCircle, PanelRightClose, ArrowUpRight } from 'lucide-vue-next'
import { api } from '../api'
import { state, useLoad, date, warn, success, requireUser, confirmAction } from '../state'
import { takePlayback, hasQueue, stepVideo, returnToList, avatar } from '../gallery'
import TheaterStage from '../components/TheaterStage.vue'
import CommentPanel from '../components/CommentPanel.vue'

const router = useRouter()
const id = Number(useRoute().params.id)
const autoplay = takePlayback(id), queued = hasQueue(id)
const stage = ref(null), commentButton = ref(null)
const switching = ref(false), status = ref(''), pending = ref(false)
const narrow = matchMedia('(max-width: 1023px)')
const mobile = ref(narrow.matches), open = ref(false)
let alive = true, started = false, statRequest = 0, messageTimer

function layout() {
  mobile.value = narrow.matches
  open.value = !mobile.value
  try {
    if (!mobile.value) open.value = sessionStorage.getItem('guangyuDiscussion') !== 'closed'
  } catch { /* Storage may be unavailable. */ }
}
layout()
function displayComments(show) {
  open.value = show
  if (!mobile.value) {
    try { sessionStorage.setItem('guangyuDiscussion', show ? 'open' : 'closed') } catch {}
  }
  if (!show) nextTick(() => commentButton.value?.focus({ preventScroll: true }))
}
watch(() => state.modal, modal => { if (modal) stage.value?.pause() })

// The media can start as soon as the primary record arrives. A failed secondary
// request must not prevent the video or the other controls from working.
const { data: video, error, load } = useLoad(() => api.video(id))
const author = ref(null), authorError = ref('')
const mine = computed(() => video.value && state.user?.id === video.value.authorId)
async function loadAuthor() {
  authorError.value = ''
  try {
    const profile = await api.profile(video.value.authorId)
    if (alive) author.value = profile
  } catch (e) {
    if (alive) authorError.value = e.message
  }
}
watch(video, v => { if (v) loadAuthor() })

async function refreshStats() {
  const stamp = ++statRequest
  try {
    const stats = await api.videoStats(id)
    if (alive && stamp === statRequest) Object.assign(video.value, stats)
  } catch (e) { if (alive) warn(e) }
}
async function onPlaying() {
  if (!alive || started || !state.user) return
  // Repeated playing events after a seek, pause, or stall belong to this play.
  started = true
  try {
    await api.play(id)
    if (alive) await refreshStats()
  } catch (e) { if (alive) warn(e) }
}
async function act(type) {
  if (pending.value || !requireUser()) return
  pending.value = true
  const v = video.value
  try {
    if (type === 'remove') {
      stage.value?.pause()
      if (!await confirmAction('删除后，作品将不再公开展示。', '删除作品') || !alive) return
      await api.remove(id)
      if (alive) {
        success('作品已删除')
        await router.replace('/user/' + v.authorId)
      }
      return
    }
    if (type === 'follow') {
      const profile = author.value
      await api.follow(v.authorId, !profile.followed)
      if (!alive) return
      profile.followed = !profile.followed
      profile.fans += profile.followed ? 1 : -1
      await loadAuthor()
      return
    }
    if (type === 'share') {
      await api.share(id)
      if (alive) success('已加入我的转发')
    } else {
      const key = type === 'like' ? 'liked' : 'saved'
      const previous = v[key]
      v[key] = !previous
      try { await api[type](id, v[key]) }
      catch (e) { v[key] = previous; throw e }
    }
    if (alive) await refreshStats()
  } catch (e) { if (alive) warn(e) }
  finally { pending.value = false }
}
async function step(delta) {
  if (!queued || switching.value || pending.value) return
  switching.value = true
  try {
    if (!await stepVideo(id, delta) && alive) {
      status.value = delta === 1 ? '已是最后一条' : '已是第一条'
      clearTimeout(messageTimer)
      messageTimer = setTimeout(() => { status.value = '' }, 1700)
    }
  } catch (e) { if (alive) warn(e) }
  finally { switching.value = false }
}
function edit() {
  state.video = video.value
  state.modal = 'edit'
}

function keyboard(e) {
  if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing ||
      state.modal || document.fullscreenElement || !alive) return
  if (e.target.isContentEditable || e.target.closest?.('input,select,textarea,[role="textbox"]')) return
  if ([...document.querySelectorAll('.el-overlay,.app-popover,dialog[open]')].some(x => x.getClientRects().length)) return
  if (e.key === 'Escape') {
    e.preventDefault()
    if (mobile.value && open.value) displayComments(false)
    else returnToList(router)
  } else if (!(mobile.value && open.value)) {
    if (e.code === 'Space' && !e.target.closest?.('button,a')) {
      e.preventDefault()
      stage.value?.toggle()
    } else if (queued && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      step(e.key === 'ArrowRight' ? 1 : -1)
    }
  }
}
onMounted(() => {
  narrow.addEventListener('change', layout)
  window.addEventListener('keydown', keyboard)
})
onBeforeUnmount(() => {
  alive = false
  clearTimeout(messageTimer)
  narrow.removeEventListener('change', layout)
  window.removeEventListener('keydown', keyboard)
})
</script>

<template>
  <div class="theater">
    <div class="watch-bar">
      <button class="back" @click="returnToList(router)"><ArrowLeft/>返回</button>
      <div class="watch-tools">
        <template v-if="queued">
          <button :disabled="switching || pending" aria-label="上一条" title="上一条（←）" @click="step(-1)">
            <ChevronLeft/><span>上一条</span>
          </button>
          <button :disabled="switching || pending" aria-label="下一条" title="下一条（→）" @click="step(1)">
            <span>下一条</span><ChevronRight/>
          </button>
        </template>
        <button v-if="video" ref="commentButton" class="discussion-toggle" :aria-expanded="open"
          aria-controls="discussion" @click="displayComments(!open)">
          <PanelRightClose v-if="open"/><MessageCircle v-else/>
          {{ open ? '收起评论' : '评论 ' + video.comments }}
        </button>
      </div>
    </div>
    <div v-if="status" role="status" class="boundary">{{status}}</div>
    <div v-if="error" role="alert" class="empty error">{{error}}<button @click="load">重试</button></div>
    <div v-else-if="!video" class="stage-loading" role="status" aria-label="正在加载作品"></div>
    <div v-else class="split" :class="{ expanded: open && !mobile }">
      <section class="film">
        <TheaterStage ref="stage" :id="id" :title="video.title" :autoplay="autoplay" :queued="queued"
          :switching="switching" @playing="onPlaying" @ended="started = false" @next="step(1)" />
        <div class="title-line">
          <h1>{{video.title}}</h1>
          <RouterLink :to="{ path: '/', query: { categoryId:video.categoryId } }">{{video.category}}</RouterLink>
        </div>
        <div class="metrics" aria-label="作品统计">
          <div><b>{{video.plays}}</b> 次播放</div>
          <div><b>{{video.viewers}}</b> 人观看</div>
          <div><b>{{video.comments}}</b> 条有效评论</div>
          <time :title="date(video.publishedAt)">{{date(video.publishedAt).slice(0,16)}}</time>
          <span>作品 #{{id}}</span>
        </div>
        <div class="film-actions">
          <div class="author-block">
            <RouterLink class="person" :to="'/user/'+video.authorId">
              <img class="avatar" :src="avatar(video.authorId)" alt="">
              <div class="author-label">
                <strong class="cut">{{video.author}}</strong>
                <small>作者 ID {{video.authorId}}<template v-if="author"> · {{author.fans}} 粉丝</template></small>
              </div>
            </RouterLink>
            <template v-if="mine">
              <button @click="edit">编辑作品</button>
              <button class="danger" :disabled="pending" @click="act('remove')">删除</button>
            </template>
            <button v-else-if="author" :disabled="pending" :class="{primary:!author.followed}"
              :aria-pressed="!!author.followed" @click="act('follow')">{{author.followed?'取消关注':'+ 关注'}}</button>
            <button v-else-if="authorError" @click="loadAuthor">重试加载作者</button>
          </div>
          <div class="actions">
            <button :disabled="pending" class="like" :aria-pressed="!!video.liked" @click="act('like')">
              <Heart/><span>{{video.liked?'已点赞':'点赞'}}</span>{{video.likes}}
            </button>
            <button :disabled="pending" :aria-pressed="!!video.saved" @click="act('favorite')">
              <Bookmark/><span>{{video.saved?'已收藏':'收藏'}}</span>{{video.saves}}
            </button>
            <button :disabled="pending" @click="act('share')"><Send/><span>转发</span>{{video.shares}}</button>
          </div>
        </div>
        <p v-if="video.intro" class="description">{{video.intro}}</p>
        <RouterLink v-if="state.user?.admin" class="link admin-detail" :to="{path:'/activity',query:{videoId:id}}">
          查看该作品的行为明细<ArrowUpRight/>
        </RouterLink>
      </section>
      <CommentPanel :id="id" :count="Number(video.comments)" :author-id="video.authorId" :open="open"
        :mobile="mobile" @close="displayComments(false)" @changed="refreshStats"/>
    </div>
  </div>
</template>

<style scoped>
.theater { position: relative; min-width: 0 }
.watch-bar,.watch-tools,.title-line,.film-actions,.author-block,.actions,.metrics,.admin-detail {
  display: flex; align-items: center; min-width: 0;
}
.watch-bar,.film-actions { justify-content: space-between; gap: 14px }
.watch-bar { margin-bottom: 14px }
.watch-tools { gap: 4px }
.watch-bar button {
  height: 36px; padding-inline: 10px; gap: 5px; font-size: 14px;
  font-weight: 500; color: var(--sub); background: transparent; border-radius: 10px;
}
.watch-bar .back { margin-left: -9px }
.watch-bar button:hover { color: var(--ink); background: var(--fill) }
.watch-bar .discussion-toggle { margin-left: 10px; padding-inline: 14px; background: var(--fill); gap: 8px }
.watch-bar .discussion-toggle:hover { color: var(--blue) }
.boundary {
  position: absolute; left: 50%; top: 90px; transform: translateX(-50%); z-index: 2;
  background: #121418c9; color: white; font-size: 14px; padding: 8px 17px; border-radius: 30px; white-space: nowrap;
}
.split { display: grid; grid-template-columns: minmax(0,1fr); gap: clamp(20px,2vw,32px) }
.split.expanded { grid-template-columns: minmax(0,1fr) clamp(310px,25vw,380px) }
.film { min-width: 0 }
.title-line { flex-wrap: wrap; gap: 7px 12px; margin: 18px 0 7px }
.title-line h1 { line-height: 1.42; font-size: clamp(19px,1.6vw,24px); letter-spacing: 0; font-weight: 650; overflow-wrap: anywhere }
.title-line a {
  padding: 3px 9px; color: var(--sub); font-size: 12px; border-radius: 7px;
  background: var(--fill); overflow-wrap: anywhere;
}
.title-line a:hover { color: var(--blue) }
.metrics { flex-wrap: wrap; gap: 5px 17px; color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums }
.metrics b,.metrics time { font-size: inherit; font-weight: 400; color: inherit }
.film-actions { margin-top: 20px; flex-wrap: wrap }
.author-block { gap: 10px; max-width: 100% }
.author-block .person { min-width: 0; display: flex; align-items: center; gap: 10px }
.author-block .avatar { height: 40px; width: 40px; border-radius: 50%; object-fit: cover; flex-shrink: 0 }
.author-label { min-width: 0; max-width: 220px; line-height: 1.5 }
.author-label small { display: block; font-size: 12px; color: var(--muted); margin-top: 2px }
.author-label strong { display: block; font-size: 15px; font-weight: 600 }
.actions { gap: 8px; flex-wrap: wrap; font-variant-numeric: tabular-nums }
.film-actions button {
  gap: 6px; min-height: 36px; padding: 7px 14px; border-radius: 20px; font-size: 13px; font-weight: 550;
}
.author-block button { flex-shrink: 0 }
.actions button { color: var(--sub); background: var(--fill) }
.actions button[aria-pressed=true],.actions button:hover { color: var(--blue); background: var(--soft) }
.actions .like[aria-pressed=true] { color: var(--danger); background: color-mix(in srgb,var(--danger) 9%,var(--paper)) }
.actions button[aria-pressed=true] svg { fill: currentColor; animation: pop .18s ease }
.actions svg,.admin-detail svg { width: 17px; height: 17px }
.film .description { margin: 18px 0 0; font-size: 14px; color: var(--sub); overflow-wrap: anywhere; line-height: 1.75; white-space: pre-wrap }
.admin-detail { gap: 4px; font-size: 14px; margin-top: 18px; width: fit-content }
.stage-loading {
  aspect-ratio: 16/9; max-height: 68vh; background: var(--fill); border-radius: var(--radius);
  animation: load 1s alternate infinite;
}
@keyframes pop { 40% { transform: scale(1.23) } }
@keyframes load { to { opacity: .55 } }
@media (max-width: 1023px) {
  .watch-bar button { height: 44px; min-width: 44px }
  .film-actions button { min-height: 42px }
  .watch-bar { margin-bottom: 10px }
}
@media (max-width: 640px) {
  .watch-tools { gap: 0 }
  .watch-tools button span { display: none }
  .watch-tools .discussion-toggle { margin-left: 4px; font-size: 13px; padding-inline: 11px }
  .watch-bar { gap: 6px; margin-bottom: 6px }
  .title-line { margin-top: 14px }
  .metrics { font-size: 12px; gap: 4px 12px }
  .film-actions { margin-top: 15px }
  .author-block { gap: 6px }
  .author-block .avatar { width: 34px; height: 34px }
  .author-block button { padding-inline: 10px }
  .actions { width: 100%; gap: 5px }
  .actions button { flex: auto; gap: 4px; padding: 6px; min-height: 44px; font-size: 12px }
  .actions svg { width: 16px; height: 16px }
}
@media (prefers-reduced-motion: reduce) {
  .actions button[aria-pressed=true] svg,.stage-loading { animation: none }
}
</style>
