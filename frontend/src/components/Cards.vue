<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { Bookmark, Film } from 'lucide-vue-next'
import { requireUser, warn, date } from '../state'
import { avatar, openVideo, relativeDate } from '../gallery'
import { api } from '../api'
import Pager from './Pager.vue'
import MediaCover from './MediaCover.vue'

const props=defineProps({page:Object,source:{type:Object,default:()=>({})}})
const emit=defineEmits(['change','refresh'])
const router=useRouter(), busy=ref(new Set()), now=ref(Date.now())
const clock=setInterval(()=>{now.value=Date.now()},60000)
onBeforeUnmount(()=>clearInterval(clock))
function open(e,v){
  if(e.button || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return
  e.preventDefault()
  const cover=e.currentTarget.closest('article').querySelector('.cover')
  openVideo(router,v.id,props.page,props.source,cover).catch(warn)
}
async function save(v){
  if(!requireUser() || busy.value.has(v.id))return
  const before=!!v.saved
  busy.value.add(v.id)
  v.saved=!before
  try{
    await api.favorite(v.id,!before)
    v.saves+=before?-1:1
    if(before && props.source.filter==='saved'){
      if(props.page.items.length===1 && props.page.page>1)emit('change',props.page.page-1)
      else emit('refresh')
    }
  }catch(e){v.saved=before;warn(e)}
  finally{busy.value.delete(v.id)}
}
</script>
<template>
  <div v-if="!page.items.length" class="empty"><Film/>{{source.keyword||source.categoryId||source.authorId?'暂无符合条件的作品':source.filter==='saved'?'还没有收藏作品':source.filter==='liked'?'还没有点赞作品':source.filter==='following'?'关注的作者还没有发布作品':'暂无作品'}}</div>
  <div class="grid" v-else>
    <article v-for="v in page.items" :key="v.id" class="video-card" :data-video-id="v.id" :data-category="v.category">
      <a class="cover" :href="router.resolve('/video/'+v.id).href" :aria-label="'播放 '+v.title" @click="open($event,v)">
        <MediaCover :video="v"/>
      </a>
      <div class="card-caption">
        <RouterLink class="author-image" :to="'/user/'+v.authorId" :aria-label="v.author+'的主页'"><img class="avatar" :src="avatar(v.authorId)" alt=""></RouterLink>
        <div class="card-info">
          <h3><a :href="router.resolve('/video/'+v.id).href" :title="v.title" @click="open($event,v)">{{v.title}}</a></h3>
          <div class="byline">
            <RouterLink class="cut" :to="'/user/'+v.authorId">{{v.author}}</RouterLink>
            <time :datetime="v.publishedAt" :title="date(v.publishedAt)">{{relativeDate(v.publishedAt,now)}}</time>
          </div>
        </div>
        <button class="save-icon" :aria-pressed="!!v.saved" :title="v.saved?'取消收藏':'收藏'" :aria-label="(v.saved?'取消收藏 ':'收藏 ')+v.title" :disabled="busy.has(v.id)" @click="save(v)"><Bookmark/></button>
      </div>
    </article>
  </div>
  <Pager :page="page" @change="emit('change',$event)"/>
</template>
