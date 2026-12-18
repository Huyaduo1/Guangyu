<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Play, RotateCcw, SkipForward, VideoOff } from 'lucide-vue-next'
import { api } from '../api'

const props = defineProps({
  id: Number, title: String, autoplay: Boolean, queued: Boolean, switching: Boolean
})
const emit = defineEmits(['playing', 'ended', 'next'])
const player = ref(null), stage = ref(null)
const portrait = ref(false), broken = ref(false), ended = ref(false)
const waiting = ref(false), showPlay = ref(!props.autoplay)
let disposed = false, waitTimer, lastSample = -Infinity
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
const canvas = document.createElement('canvas')
canvas.width = 8
canvas.height = 4
let context = canvas.getContext('2d', { willReadFrequently: true })

// Only sample a few pixels on media events. No second decoder or animation loop.
function sampleLight() {
  const el = player.value
  if (!el || el.readyState < 2 || !context || document.hidden) return
  const now = performance.now()
  if (lastSample > -Infinity && (reduceMotion.matches || now - lastSample < 900)) return
  lastSample = now
  try {
    context.drawImage(el, 0, 0, 8, 4)
    const pixels = context.getImageData(0, 0, 8, 4).data
    for (const offset of [0, 4]) {
      const channels = [0, 0, 0]
      for (let y = 0; y < 4; y++) {
        for (let x = offset; x < offset + 4; x++) {
          const i = (y * 8 + x) * 4
          for (let c = 0; c < 3; c++) channels[c] += pixels[i + c]
        }
      }
      const rgb = channels.map(sum => Math.round(6 + sum / 48))
      stage.value.style.setProperty(offset ? '--right-light' : '--left-light', 'rgb(' + rgb.join(' ') + ')')
    }
  } catch {
    context = null
  }
}

function stopWaiting() {
  clearTimeout(waitTimer)
  waiting.value = false
}
function buffering() {
  stopWaiting()
  waitTimer = setTimeout(() => { waiting.value = true }, 350)
}
function failed() {
  if (disposed) return
  stopWaiting()
  broken.value = true
}
function playing() {
  if (disposed) return
  stopWaiting()
  ended.value = showPlay.value = false
  emit('playing')
}
function finish() {
  stopWaiting()
  ended.value = true
  emit('ended')
}
async function play() {
  const el = player.value
  if (!el || disposed) return
  if (broken.value) {
    broken.value = false
    el.load()
  }
  ended.value = showPlay.value = false
  buffering()
  try {
    await el.play()
  } catch (e) {
    if (disposed) return
    stopWaiting()
    if (e.name === 'NotSupportedError') failed()
    else showPlay.value = true
  }
}
function toggle() {
  if (player.value?.paused) play()
  else player.value?.pause()
}
defineExpose({ toggle, pause: () => player.value?.pause() })
onMounted(() => {
  if (props.autoplay) play()
})
onBeforeUnmount(() => {
  disposed = true
  stopWaiting()
  player.value.pause()
  player.value.removeAttribute('src')
  player.value.load()
})
</script>

<template>
  <div ref="stage" class="stage" :class="{ portrait }">
    <video ref="player" class="player" controls playsinline preload="metadata" :aria-label="title"
      :src="api.media(id)" @loadedmetadata="portrait = player.videoHeight > player.videoWidth"
      @loadeddata="sampleLight" @timeupdate="sampleLight" @playing="playing" @ended="finish"
      @waiting="buffering" @pause="stopWaiting" @error="failed" />
    <div v-if="broken" role="alert" class="unavailable">
      <VideoOff aria-hidden="true" />此视频暂时无法播放
      <button @click="play"><RotateCcw/>重新加载</button>
    </div>
    <div v-else-if="ended" class="end-screen">
      <button @click="play"><RotateCcw/>重播</button>
      <button v-if="queued" :disabled="switching" @click="emit('next')"><SkipForward/>下一条</button>
    </div>
    <button v-else-if="showPlay" class="start" aria-label="播放视频" @click="play"><Play fill="currentColor"/></button>
    <span v-else-if="waiting" role="status" class="buffer" aria-label="缓冲中"></span>
  </div>
</template>

<style scoped>
.stage {
  --left-light: #191c22;
  --right-light: #191c22;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: 74vh;
  max-height: min(74dvh, max(280px, calc(100dvh - var(--header) - 220px)));
  position: relative;
  isolation: isolate;
  border-radius: var(--radius);
  overflow: hidden;
  color-scheme: dark;
  color: white;
  background: #0a0b0e;
}
.stage::before {
  content: '';
  position: absolute;
  inset: -5%;
  z-index: -1;
  background:
    radial-gradient(ellipse at 32% 38%,var(--left-light),transparent 62%),
    radial-gradient(ellipse at 68% 60%,var(--right-light),transparent 63%);
  filter: saturate(1.5);
}
.player { width: 100%; height: 100%; display: block; object-fit: contain; background: transparent }
.player:fullscreen { background: black }
.stage button {
  display: inline-flex; align-items: center; justify-content: center;
  gap: 8px; min-height: 42px; padding: 0 20px; border: 0; border-radius: 99px;
  font-size: 14px; font-weight: 600; background: #fff; color: #17191d;
}
.stage button:hover { background: #eeeef2 }
.stage .start,.buffer {
  position: absolute; inset: 0; margin: auto; width: 60px; height: 60px;
  border-radius: 50%; padding: 0; box-shadow: 0 3px 18px #0002;
}
.start svg { width: 24px; height: 24px; margin-left: 3px }
.unavailable,.end-screen {
  position: absolute; inset: 0; display: flex; justify-content: center; align-items: center;
  gap: 14px; background: #03050980; color: white;
}
.end-screen { pointer-events: none }
.end-screen button { pointer-events: auto }
.end-screen button:first-child { background: #17191ea6; backdrop-filter: blur(12px); color: white }
.unavailable { flex-direction: column; background: #13151a; font-size: 14px }
.unavailable>svg { width: 26px; height: 26px; opacity: .75 }
.buffer {
  width: 34px; height: 34px; border: 3px solid #fff4; border-top-color: white;
  pointer-events: none; animation: spin .7s linear infinite;
}
@keyframes spin { to { transform: rotate(1turn) } }
@media (max-width: 800px) {
  .stage.portrait { aspect-ratio: 4 / 5; max-height: 62dvh }
  .stage .start { width: 48px; height: 48px }
  .start svg { width: 20px; height: 20px }
}
@media (prefers-reduced-motion: reduce) {
  .buffer { animation: none }
}
</style>
