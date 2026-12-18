<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { ArrowUpFromLine, FileVideo2, RefreshCw } from 'lucide-vue-next'

const file = defineModel()
const emit = defineEmits(['error'])
const props = defineProps({ disabled: Boolean })
const picker = ref(null)
const preview = ref('')
const dragging = ref(false)
const badPreview = ref(false)
const duration = ref('')

function choose(files) {
  dragging.value = false
  if (props.disabled || !files.length) return
  const selected = files[0]
  if (files.length > 1) return emit('error', '每次只能上传一个视频')
  if (!/\.(mp4|webm)$/i.test(selected.name)) return emit('error', '请选择 MP4 或 WebM 视频')
  if (!selected.size || selected.size > 30 * 1024 * 1024) return emit('error', '视频不能为空，大小不能超过 30 MiB')
  file.value = selected
  emit('error', '')
}
function changed(event) {
  choose(event.target.files)
  event.target.value = ''
}
function release() {
  if (preview.value) URL.revokeObjectURL(preview.value)
}
watch(file, selected => {
  release()
  badPreview.value = false
  duration.value = ''
  preview.value = selected ? URL.createObjectURL(selected) : ''
}, { immediate: true })
onBeforeUnmount(release)

function metadata(event) {
  const video = event.target
  if (!Number.isFinite(video.duration)) return
  const seconds = Math.floor(video.duration)
  duration.value = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  // 在本地预览首帧，不创建播放记录。
  if (video.duration > .1) video.currentTime = .1
}
</script>

<template>
  <div class="video-picker" :class="{ dragging }"
    @dragover.prevent="dragging = !disabled" @dragleave.self="dragging = false" @drop.prevent="choose($event.dataTransfer.files)">
    <input ref="picker" type="file" name="file" hidden accept="video/mp4,video/webm,.mp4,.webm"
      aria-label="本地视频" :disabled="disabled" @change="changed">
    <button v-if="!file" type="button" class="pick" :disabled="disabled" @click="picker.click()">
      <span class="upload-glyph"><ArrowUpFromLine /></span>
      <b>{{ dragging ? '松开即可添加' : '选择视频' }}</b>
      <span>或拖放到这里</span>
      <small>MP4、WebM · 单条 30 MiB · 累计 300 MiB（含已删除）</small>
    </button>
    <template v-else>
      <div class="monitor">
        <div v-if="badPreview" class="unavailable"><FileVideo2 />当前浏览器无法预览此视频</div>
        <video v-else :key="preview" :src="preview" controls playsinline muted aria-label="本地视频预览"
          preload="metadata" @loadedmetadata="metadata" @error="badPreview = true"></video>
      </div>
      <div class="file-info">
        <div>
          <span class="cut" :title="file.name">{{ file.name }}</span>
          <small>{{ (file.size / 1048576).toFixed(2) }} MB{{ duration ? ' · ' + duration : '' }}</small>
        </div>
        <button type="button" :disabled="disabled" @click="picker.click()"><RefreshCw />更换</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.video-picker{display:flex;flex-direction:column;min-width:0;background:var(--fill);border-radius:var(--radius);min-height:272px;overflow:hidden}
.video-picker .pick{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:6px;background:transparent;color:var(--muted);font-size:13px;font-weight:400;border-radius:inherit;border:1px dashed color-mix(in srgb,var(--muted) 47%,transparent)}
.video-picker .pick:hover,.video-picker.dragging{background:var(--soft);color:var(--blue)}
.video-picker.dragging{outline:2px solid var(--blue);outline-offset:-2px}
.video-picker.dragging *,.pick>*{pointer-events:none}
.pick .upload-glyph{display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:var(--paper);color:var(--blue);margin-bottom:9px}
.upload-glyph svg{width:24px;height:24px}
.pick b{color:var(--ink);font-size:16px}
.pick small{margin-top:12px;font-size:12px;color:var(--muted)}
.monitor{position:relative;flex:1;min-height:215px;background:#0e0e11}
.monitor video,.unavailable{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.unavailable{display:grid;place-content:center;justify-items:center;gap:10px;color:#d4d4da;font-size:13px}
.file-info{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;color:var(--ink);font-size:13px}
.file-info>div{min-width:0}
.file-info small{display:block;font-size:12px;color:var(--muted);margin-top:3px}
.file-info button{gap:5px;padding:8px;background:var(--paper);font-size:13px}
.file-info button svg{width:14px;height:14px}
@media(max-width:700px){
  .video-picker{min-height:185px}
  .video-picker .pick{padding:18px 8px;gap:3px}
  .pick .upload-glyph{width:42px;height:42px}
  .monitor{min-height:0;height:clamp(178px,42dvh,305px);flex:none}
}
</style>
