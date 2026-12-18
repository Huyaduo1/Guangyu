<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { MessageCircle, X } from 'lucide-vue-next'
import { state, date, warn, requireUser, confirmAction, useLoad } from '../state'
import { avatar } from '../gallery'
import { api } from '../api'
import Pager from './Pager.vue'

const props = defineProps({ id: Number, authorId: Number, count: Number, open: Boolean, mobile: Boolean })
const emit = defineEmits(['close', 'changed'])
const sheet = computed(() => props.mobile && props.open)
const scroll = ref(null), closeBtn = ref(null), input = ref(null)
const page = ref(1), busy = ref(false), draft = ref('')
const { data, loading, error, load } = useLoad(() => api.comments(props.id, page.value))

async function turn(p) {
  page.value = p
  await load()
  if (scroll.value) scroll.value.scrollTop = 0
}
async function post() {
  if (busy.value || !requireUser()) return
  const body = draft.value.trim()
  if (!body) return input.value?.focus()
  busy.value = true
  try {
    await api.comment(props.id, body)
    draft.value = ''
    emit('changed')
    await turn(1)
  } catch (e) {
    warn(e)
  } finally {
    busy.value = false
  }
}
async function remove(id) {
  if (busy.value || !requireUser()) return
  busy.value = true
  try {
    if (!await confirmAction('删除后，这条评论将不再公开显示。', '删除评论')) return
    await api.deleteComment(id)
    emit('changed')
    await turn(data.value.items.length === 1 ? Math.max(1, page.value - 1) : page.value)
  } catch (e) {
    warn(e)
  } finally {
    busy.value = false
  }
}
watch(sheet, async active => {
  if (active) {
    await nextTick()
    closeBtn.value?.focus({ preventScroll: true })
  }
})
function keepFocus(e) {
  if (!sheet.value) return
  const controls = e.currentTarget.querySelectorAll('a[href], button:enabled, textarea:enabled')
  const first = controls[0], last = controls[controls.length - 1]
  if (e.shiftKey && e.target === first || !e.shiftKey && e.target === last) {
    e.preventDefault()
    ;(e.shiftKey ? last : first)?.focus()
  }
}
</script>

<template>
  <Teleport to="body" :disabled="!mobile">
    <div v-show="open" class="comments-wrap" :class="{ sheet }" @click.self="emit('close')">
      <section id="discussion" class="discussion" :role="sheet ? 'dialog' : 'region'"
        :aria-modal="sheet || undefined" aria-label="作品评论" @keydown.tab="keepFocus">
        <div class="discussion-head">
          <h2>评论 <span>{{count}}</span></h2>
          <button ref="closeBtn" class="icon" aria-label="关闭评论" @click="emit('close')"><X/></button>
        </div>
        <div ref="scroll" class="thread" :aria-busy="loading">
          <div v-if="error" class="thread-info" role="alert">
            {{ error }}<button @click="load">重试</button>
          </div>
          <div v-else-if="!data" class="thread-info" role="status">正在加载评论…</div>
          <div v-else-if="!data.items.length" class="thread-info"><MessageCircle/>还没有评论</div>
          <template v-else>
            <div v-for="c in data.items" :key="c.id" class="comment">
              <RouterLink class="commenter" :to="'/user/' + c.actorId">
                <img class="avatar" :src="avatar(c.actorId)" alt="">
                <span>{{ c.nickname }}<small v-if="authorId === c.actorId">作者</small></span>
              </RouterLink>
              <p>{{ c.body }}</p>
              <div class="comment-info">
                <time :title="date(c.createdAt)">{{date(c.createdAt).slice(0,16)}}</time>
                <button v-if="c.actorId===state.user?.id" class="plain" :disabled="busy || loading"
                  @click="remove(c.id)">删除</button>
              </div>
            </div>
            <Pager :page="data" @change="turn"/>
          </template>
        </div>
        <form class="comment-form" @submit.prevent="post">
          <template v-if="state.user">
            <textarea ref="input" v-model="draft" placeholder="写下你的想法…" aria-label="评论内容"
              maxlength="500" rows="2" :readonly="busy" @keydown.ctrl.enter.prevent="post"></textarea>
            <div>
              <span v-if="draft">{{ draft.length }} / 500</span>
              <button class="primary" :disabled="busy || loading || !draft.trim()">发表评论</button>
            </div>
          </template>
          <button v-else type="button" class="login-comment" @click="requireUser()">登录后发表评论</button>
        </form>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.comments-wrap { position: relative; min-width: 0; min-height: 420px }
.discussion {
  position: absolute; inset: 0;
  display: flex; flex-direction: column;
  border-radius: var(--radius); border: 1px solid var(--line);
  background: var(--paper); color: var(--ink); overflow: hidden;
  max-height: max(420px, calc(100dvh - var(--header) - 98px));
}
.discussion-head,.comment-info,.comment-form>div { display: flex; align-items: center; justify-content: space-between }
.discussion-head { padding: 12px 12px 12px 20px; border-bottom: 1px solid var(--line) }
.discussion-head h2 { display: flex; align-items: baseline; gap: 7px; font-size: 17px }
.discussion-head h2 span { font-size: 14px; color: var(--muted); font-weight: 500 }
.thread { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-inline: 20px }
.thread-info {
  display: flex; align-items: center; justify-content: center; gap: 11px; font-size: 14px;
  flex-direction: column; height: 100%; color: var(--muted);
}
.thread-info svg { width: 30px; height: 30px; stroke-width: 1.4; opacity: .7 }
.comment { padding: 18px 0; font-size: 14px; overflow-wrap: anywhere }
.comment+.comment { border-top: 1px solid var(--line) }
.commenter { display: inline-flex; gap: 10px; max-width: 100%; align-items: center; font-weight: 600; color: var(--sub) }
.commenter:hover { color: var(--blue) }
.commenter .avatar { width: 30px; height: 30px; object-fit: cover; border-radius: 50%; flex: none }
.commenter small { display: inline-block; margin-left: 6px; color: var(--blue); font-size: 12px }
.comment p { line-height: 1.65; margin: 2px 0 6px 40px; white-space: pre-wrap }
.comment-info { margin-left: 40px; min-height: 22px }
.comment-info time,.comment-info button { font-size: 12px; color: var(--muted) }
.comment-info button { padding: 3px 0; background: none; font-weight: 500 }
.comment-info button:hover { color: var(--danger) }
.thread :deep(.pager) { font-size: 12px; gap: 6px; white-space: nowrap; margin: 15px 0 }
.thread :deep(.pager button) { font-size: 12px; padding-inline: 7px }
.comment-form { padding: 15px 17px; border-top: 1px solid var(--line) }
.comment-form textarea,.login-comment {
  background: var(--fill); width: 100%; display: block; text-align: left; padding: 12px 14px;
  border-radius: 12px; color: var(--ink); border: 1px solid transparent;
  font-size: 14px; line-height: 1.5; resize: vertical; max-height: 140px;
}
.comment-form textarea:focus { border-color: var(--blue) }
.login-comment { color: var(--muted); font-weight: 400 }
.login-comment:hover { color: var(--blue) }
.comment-form>div { margin-top: 10px; color: var(--muted); font-size: 12px }
.comment-form .primary { margin-left: auto; font-size: 13px; padding: 8px 14px }
:global(body:has(.comments-wrap.sheet)) { overflow: hidden }
.comments-wrap.sheet {
  position: fixed; inset: 0; z-index: 1100; min-height: 0; background: #04081366;
  display: flex; align-items: flex-end; justify-content: center;
}
.sheet .discussion {
  position: static; width: min(100%, 650px); height: min(80dvh, 700px);
  max-height: 96dvh; border-radius: 22px 22px 0 0; padding-bottom: env(safe-area-inset-bottom);
  animation: slide .22s cubic-bezier(.15,.75,.3,1);
}
.sheet .discussion-head { padding-block: 6px }
.sheet .discussion-head button,.sheet .comment-info button,.sheet .comment-form button { min-height: 44px; min-width: 44px }
.sheet .comment-form textarea { font-size: 16px; resize: none }
@media (max-height: 510px) {
  .sheet .discussion { height: 96dvh }
  .sheet .comment-form { display: flex; gap: 8px; align-items: center; padding-block: 8px }
  .sheet .comment-form>div { margin: 0 }
  .sheet .comment-form>div span { display: none }
  .sheet .comment-form textarea { height: 48px }
}
@keyframes slide { from { transform: translateY(20%); opacity: .6 } }
@media (prefers-reduced-motion: reduce) { .sheet .discussion { animation: none } }
</style>
