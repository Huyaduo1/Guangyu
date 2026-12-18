import { nextTick } from 'vue'
import { api } from './api'

// Local stills from the demo footage. A user's portrait is the same on every page.
const portraits = [5040, 4881, 1564, 1610, 1173, 28342]
export function avatar(id) {
  return '/avatars/avatar-' + portraits[(Number(id) || 0) % portraits.length] + '.webp'
}

export function relativeDate(iso, now = Date.now()) {
  if (!iso) return '—'
  const time = new Date(iso)
  const minutes = Math.floor((now - time.getTime()) / 60000)
  if (minutes >= 0 && minutes < 1) return '刚刚'
  if (minutes >= 1 && minutes < 60) return minutes + ' 分钟前'
  if (minutes >= 60 && minutes < 1440) return Math.floor(minutes / 60) + ' 小时前'
  if (minutes >= 1440 && minutes < 10080) return Math.floor(minutes / 1440) + ' 天前'
  return iso.slice(time.getFullYear() === new Date(now).getFullYear() ? 5 : 0, 10)
}

function waitForLayout(selector) {
  if (document.querySelector(selector)) return Promise.resolve()
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer)
      observer.disconnect()
      resolve()
    }
    const observer = new MutationObserver(() => {
      if (document.querySelector(selector)) finish()
    })
    const timer = setTimeout(finish, 1500)
    observer.observe(document.getElementById('app'), { childList: true, subtree: true })
  })
}

// Keep one navigation context, never a persistent autoplay flag. A deep link is inert.
let queue = null
let intent = null
let sequence = 0

export function clearQueue() {
  queue = intent = null
}

export function takePlayback(id) {
  if (intent !== Number(id)) return false
  intent = null
  return true
}

export function hasQueue(id) {
  return !!queue && history.state?.gallery === queue.key && queue.ids.includes(Number(id))
}

function pageInfo(page) {
  return { page: page.page, size: page.size, ids: page.items.map(v => v.id), hasNext: page.hasNext }
}

export async function openVideo(router, id, page, source, cover) {
  const context = {
    ...pageInfo(page), key: ++sequence, source: {...source}, router,
    path: router.currentRoute.value.fullPath, originId: id, top: window.scrollY
  }
  queue = context
  const navigate = async () => {
    if (queue !== context) return
    intent = id
    try {
      const failure = await router.push({path:'/video/' + id, state:{gallery:context.key}})
      if (failure) clearQueue()
    } catch (e) {
      clearQueue()
      throw e
    }
  }
  if (!document.startViewTransition || !cover || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return navigate()
  }
  cover.style.viewTransitionName = 'gallery-media'
  let player
  const transition = document.startViewTransition(async () => {
    await navigate()
    await waitForLayout('video.player, main .error')
    player = document.querySelector('video.player')
    if (player) player.style.viewTransitionName = 'gallery-media'
  })
  transition.finished.finally(() => {
    cover.style.viewTransitionName = ''
    if (player) player.style.viewTransitionName = ''
  }).catch(() => {})
  await transition.updateCallbackDone
}

export async function stepVideo(id, delta) {
  const context = queue
  if (!hasQueue(id) || context.busy) return false
  context.busy = true
  try {
    let next = context
    let index = context.ids.indexOf(Number(id)) + delta
    if (index < 0 || index >= context.ids.length) {
      if (index < 0 ? context.page <= 1 : !context.hasNext) return false
      next = pageInfo(await api.videos({...context.source, page:context.page + delta, size:context.size}))
      if (queue !== context || !hasQueue(id) || context.router.currentRoute.value.path !== '/video/' + id) return false
      index = delta < 0 ? next.ids.length - 1 : 0
    }
    const target = next.ids[index]
    if (!target || target === Number(id)) return false
    const before = { ...context }
    Object.assign(context, next)
    intent = target
    try {
      const failure = await context.router.replace({path:'/video/' + target, state:{gallery:context.key}})
      if (!failure) return true
      return false
    } finally {
      if (context.router.currentRoute.value.path !== '/video/' + target) {
        Object.assign(context, before)
        intent = null
      }
    }
  } finally {
    context.busy = false
  }
}

export function returnToList(router) {
  if (history.state?.back && !history.state.back.startsWith('/video/')) router.back()
  else router.replace('/')
}

export async function restoreScroll(to, from, saved) {
  if (!saved) return {top:0}
  const context = queue
  const returning = context && from.path.startsWith('/video/') && to.fullPath === context.path
  await nextTick()
  // The list is rendered asynchronously. Wait for real card positions, not a spinner.
  await waitForLayout('main .grid article, main .empty:not(.loading), main .records, main .timeline, main .follow-line, video.player, main .error')
  if (location.hash.slice(1) !== to.fullPath) return false
  if (returning) {
    const cover = document.querySelector('[data-video-id="' + context.originId + '"] a.cover')
    cover?.focus({preventScroll:true})
    return {top:context.top}
  }
  return saved
}
