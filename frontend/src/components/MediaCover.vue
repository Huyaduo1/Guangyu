<script>
// One active preview across the gallery. These players never submit play events.
let activePreview
</script>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { Film } from 'lucide-vue-next'
import { api } from '../api'

const props = defineProps({ video:{type:Object,required:true}, staticOnly:Boolean })
const box=ref(), media=ref(), near=ref(false), ready=ref(false), failed=ref(false)
const duration=ref(''), previewing=ref(false)
let observer, timer
function metadata(event){
  const el=event.target
  const seconds=Math.floor(el.duration)
  if(Number.isFinite(seconds))duration.value=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  if (el.duration>0 && el.duration<=1.25) el.currentTime=el.duration*.2
  if(el.videoHeight>el.videoWidth) el.style.objectPosition = '50% 36%'
}
function stop(){
  clearTimeout(timer)
  if(activePreview===stop) activePreview=null
  if(previewing.value && media.value){
    media.value.pause()
    if(media.value.readyState>0 && near.value && !failed.value)
      media.value.currentTime=media.value.duration<=1.25?media.value.duration*.2:1.25
  }
  previewing.value=false
}
function hover(event){
  if(props.staticOnly || event.pointerType!=='mouse' || failed.value ||
     !matchMedia('(hover:hover) and (pointer:fine)').matches ||
     matchMedia('(prefers-reduced-motion:reduce)').matches || navigator.connection?.saveData)return
  activePreview?.()
  activePreview=stop
  timer=setTimeout(async()=>{
    if(document.hidden || !near.value || !media.value)return
    try {
      previewing.value=true
      media.value.muted=true
      await media.value.play()
    } catch { stop() }
  },300)
}
function visibility(){ if(document.hidden) stop() }
onMounted(()=>{
  if(!window.IntersectionObserver)near.value=true
  else {
    observer=new IntersectionObserver(([entry])=>{
      near.value=entry.isIntersecting
      if(!near.value){stop();ready.value=false}
    },{rootMargin:'140px 0px'})
    observer.observe(box.value)
  }
  document.addEventListener('visibilitychange',visibility)
})
onBeforeUnmount(()=>{
  observer?.disconnect()
  document.removeEventListener('visibilitychange',visibility)
  stop()
})
</script>

<template>
  <span ref="box" class="media-cover" :class="{shimmer:!ready&&!failed,previewing}" @pointerenter="hover" @pointerleave="stop">
    <span v-if="failed" class="unavailable"><Film/>暂无预览</span>
    <video v-else-if="near" ref="media" :src="api.media(video.id)+'#t=1.25'" :class="{ready}" aria-hidden="true"
      preload="metadata" muted playsinline disablepictureinpicture @loadedmetadata="metadata" @loadeddata="ready=true"
      @canplay="ready=true" @ended="stop" @error="failed=true;stop()"></video>
    <span v-if="!staticOnly && ready && duration && !failed" class="duration">{{duration}}</span>
  </span>
</template>

<style scoped>
.media-cover{isolation:isolate;position:relative;display:block;width:100%;height:100%;overflow:hidden;background-color:var(--fill);border-radius:inherit}
.media-cover video,.unavailable{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.media-cover video{opacity:0;transition:opacity .2s ease,transform .38s ease}
.media-cover video.ready{opacity:1}
.unavailable{display:flex;align-items:center;justify-content:center;gap:6px;color:var(--muted);font-size:12px}
.duration{position:absolute;right:10px;bottom:9px;border-radius:5px;background:rgb(13 16 22/.62);backdrop-filter:blur(7px);color:#fff;font:600 12px/1.4 system-ui,sans-serif;font-variant-numeric:tabular-nums;padding:1px 5px 2px}
@media (hover:hover) and (pointer:fine){.media-cover:hover video{transform:scale(1.018)}}
@media(max-width:640px){.duration{bottom:6px;right:6px;font-size:11px}}
</style>
