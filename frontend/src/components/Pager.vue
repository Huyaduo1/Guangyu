<script setup>
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
defineProps({page:Object})
defineEmits(['change'])
</script>
<template>
  <nav v-if="page && (page.page>1 || page.hasNext)" class="pager" aria-label="翻页">
    <button aria-label="上一页" :disabled="page.page===1" @click="$emit('change',page.page-1)"><ChevronLeft/>上一页</button>
    <span aria-current="page">第 {{page.page}} 页</span>
    <button aria-label="下一页" :disabled="!page.hasNext" @click="$emit('change',page.page+1)">下一页<ChevronRight/></button>
  </nav>
</template>
