<script setup>
import { useRoute, useRouter } from 'vue-router'
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { ChevronDown, SlidersHorizontal, Check, X } from 'lucide-vue-next'
import { api } from '../api'
import { state, useLoad } from '../state'
import Cards from '../components/Cards.vue'

const route=useRoute(), router=useRouter()
const q=route.query, path=route.path, title=route.meta.title
const author=ref(q.authorId||''), activeMenu=ref(''), categories=ref(null), tools=ref(null)
const source={keyword:q.keyword,authorId:q.authorId,categoryId:q.categoryId,sort:q.sort,filter:route.meta.filter}
const order=[['desc','最新发布'],['asc','最早发布']]
const {data,error,load}=useLoad(async()=>{
  if(!state.categories.length)state.categories=await api.categories()
  return api.videos({...source,page:q.page})
})
function change(values){
  activeMenu.value=''
  router.push({path,query:{...q,page:undefined,...values}})
}
function close(event){
  if(event.type==='keydown'){
    if(event.key!=='Escape'||!activeMenu.value)return
    event.preventDefault()
    tools.value.querySelector('[aria-expanded=true]')?.focus()
  }else if(tools.value?.contains(event.target))return
  activeMenu.value=''
}
function toggle(menu) {
  activeMenu.value=activeMenu.value===menu?'':menu
  author.value=q.authorId||''
  if(activeMenu.value==='filter')nextTick(()=>tools.value?.querySelector('input')?.focus())
}
function revealCategory(){
  const wrap=categories.value, el=wrap?.querySelector('.chosen')
  if(el && wrap.scrollWidth>wrap.clientWidth)
    wrap.scrollLeft=el.offsetLeft-(wrap.clientWidth-el.offsetWidth)/2
}
watch(()=>state.categories,revealCategory,{flush:'post'})
onMounted(()=>{
  revealCategory()
  document.addEventListener('pointerdown',close)
  document.addEventListener('focusin',close)
  document.addEventListener('keydown',close)
})
onUnmounted(()=>{
  document.removeEventListener('pointerdown',close)
  document.removeEventListener('focusin',close)
  document.removeEventListener('keydown',close)
})
</script>
<template>
  <h1 :class="{'sr-only':path!=='/liked'}">{{title}}</h1>
  <div class="gallery-tools">
    <div ref="categories" class="tabs category-strip" role="group" aria-label="视频分类">
      <button :class="{chosen:!q.categoryId}" :aria-pressed="!q.categoryId" @click="change({categoryId:undefined})">全部</button>
      <button v-for="c in state.categories" :key="c.id" :class="{chosen:String(c.id)===q.categoryId}" :aria-pressed="String(c.id)===q.categoryId" @click="change({categoryId:c.id})">{{c.name}}</button>
    </div>
    <div ref="tools" class="filter-tools">
      <button class="sort-toggle" :aria-expanded="activeMenu==='sort'" @click="toggle('sort')">{{q.sort==='asc'?'最早发布':'最新发布'}}<ChevronDown/></button>
      <button class="filter-toggle" :class="{applied:q.authorId||q.sort==='asc'}" aria-label="筛选" title="筛选" :aria-expanded="activeMenu==='filter'" @click="toggle('filter')"><SlidersHorizontal/></button>
      <Transition name="pop">
        <div class="filter-menu app-popover" v-if="activeMenu">
          <div :class="{'compact-orders':activeMenu==='filter'}">
            <button v-for="[key,label] of order" :key="key" :aria-pressed="(q.sort||'desc')===key" @click="change({sort:key==='desc'?undefined:key})">
              {{label}}<Check v-if="(q.sort||'desc')===key"/>
            </button>
          </div>
          <form v-if="activeMenu==='filter'" @submit.prevent="change({authorId:author||undefined})">
            <label>作者 ID<input v-model="author" type="number" min="1" placeholder="输入作者编号" inputmode="numeric"></label>
            <div class="between">
              <button type="button" class="plain" @click="change({authorId:undefined,sort:undefined})">重置</button>
              <button class="primary">应用筛选</button>
            </div>
          </form>
        </div>
      </Transition>
    </div>
  </div>
  <div v-if="q.keyword||q.authorId" class="row filters-used">
    <button v-if="q.keyword" @click="change({keyword:undefined})"><span class="cut">搜索「{{q.keyword}}」</span><X/></button>
    <button v-if="q.authorId" @click="change({authorId:undefined})">作者 ID {{q.authorId}}<X/></button>
  </div>
  <div v-if="error" class="empty error">{{error}}<button @click="load">重试</button></div>
  <Cards v-else-if="data" :page="data" :source="source" @change="change({page:$event})" @refresh="load"/>
  <div v-else class="grid placeholders" role="status" aria-label="正在载入作品">
    <div v-for="n in 12" :key="n"><div class="shimmer"></div><span class="shimmer"></span><small class="shimmer"></small></div>
  </div>
</template>
