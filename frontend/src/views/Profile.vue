<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowUpRight, ChartNoAxesColumn, ChevronDown, ChevronRight, PencilLine, Plus, UserRound } from 'lucide-vue-next'
import { api } from '../api'
import { avatar } from '../gallery'
import { state, useLoad, warn, date, requireUser, kinds } from '../state'
import Cards from '../components/Cards.vue'
import Pager from '../components/Pager.vue'

const route = useRoute()
const router = useRouter()
const id = Number(route.params.id)
const tab = ['followers', 'following'].includes(route.query.tab) ? route.query.tab : 'works'
const page = Number(route.query.page || 1)
const busy = ref(false)
const expanded = ref(false)
const tabs = { works: '公开作品', followers: '粉丝', following: '关注' }
const workMetrics = { works: '作品', plays: '播放', saves: '被收藏', shares: '被转发', comments: '评论' }
const { data, error, load } = useLoad(async () => {
  const [user, items] = await Promise.all([
    api.userStats(id), tab === 'works' ? api.videos({ authorId: id, page }) : api.people(id, tab, page)
  ])
  return { user, items }
})
const profile = computed(() => data.value?.user)
const counts = computed(() => Object.fromEntries((profile.value?.actions || []).map(a => [a.kind, a.total])))
function change(name, p = 1) {
  router.push({ path: route.path, query: { tab: name, page: p } })
}
async function follow() {
  if (busy.value || !requireUser()) return
  busy.value = true
  try {
    await api.follow(id, !profile.value.followed)
    await load()
  } catch (e) {
    warn(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="error" class="empty" role="alert">{{ error }}<button @click="load">重试</button></div>
  <template v-else-if="profile">
    <section class="profile" aria-label="个人资料">
      <img :src="avatar(id)" alt="" class="portrait">
      <div class="nameplate">
        <h1>{{ profile.nickname }}</h1>
        <div class="handle">
          <span>@{{ profile.account }}</span><span>ID {{ id }}</span>
          <span>{{ date(profile.createdAt).slice(0,10) }} 加入</span>
        </div>
      </div>
      <p v-if="profile.bio" class="bio">{{ profile.bio }}</p>
      <div class="profile-actions">
        <button v-if="state.user?.id === id" @click="state.modal = 'profile'"><PencilLine />编辑资料</button>
        <button v-else :disabled="busy" :class="{ primary: !profile.followed }" @click="follow">
          <Plus v-if="!profile.followed"/>{{ profile.followed ? '取消关注' : '关注' }}
        </button>
      </div>
      <div class="social">
        <button @click="change('followers')"><b>{{ profile.fans }}</b>粉丝</button>
        <button @click="change('following')"><b>{{ profile.following }}</b>关注</button>
        <span><b>{{ profile.likes }}</b>获赞</span>
        <button class="expand" aria-controls="profile-metrics" :aria-expanded="expanded" @click="expanded = !expanded">
          <ChartNoAxesColumn />数据详情<ChevronDown />
        </button>
      </div>
    </section>

    <section id="profile-metrics" class="profile-stats" v-show="expanded">
      <h2>作品统计</h2>
      <div class="stat-values">
        <span v-for="(label,key) in workMetrics" :key="key"><b>{{ profile[key] }}</b>{{ label }}</span>
      </div>
      <template v-if="profile.actions">
        <div class="between">
          <h2>主动行为累计次数</h2>
          <RouterLink class="link" :to="{ path:'/activity', query:{ userId:id } }">查看明细<ArrowUpRight /></RouterLink>
        </div>
        <div class="stat-values">
          <RouterLink v-for="(label,key) in kinds" :key="key" :to="{ path:'/activity', query:{ userId:id, kind:key } }">
            <b>{{ counts[key] || 0 }}</b>{{ label }}<ChevronRight />
          </RouterLink>
        </div>
      </template>
    </section>

    <div class="profile-tabs" aria-label="主页内容">
      <button v-for="(name,key) in tabs" :key="key" :aria-pressed="tab === key" @click="change(key)">
        {{ name }}<span v-if="key === 'works'">{{ profile.works }}</span>
      </button>
    </div>
    <Cards v-if="tab === 'works'" :page="data.items" :source="{ authorId:id }" @change="change(tab, $event)"/>
    <section v-else>
      <div v-if="!data.items.items.length" class="empty"><UserRound />{{ tab === 'followers' ? '还没有粉丝' : '还没有关注任何人' }}</div>
      <RouterLink v-for="u in data.items.items" :key="u.id" class="follow-line" :to="'/user/'+u.id">
        <img :src="avatar(u.id)" alt="" width="44" height="44">
        <div><b>{{ u.nickname }}</b><small>@{{ u.account }}</small></div>
        <time :datetime="u.startedAt">关注于 {{ date(u.startedAt) }}</time>
        <ChevronRight />
      </RouterLink>
      <Pager :page="data.items" @change="change(tab, $event)"/>
    </section>
  </template>
  <div v-else class="profile-wait" aria-label="正在载入主页" role="status">
    <div></div><div></div><div></div>
  </div>
</template>

<style scoped>
.profile{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:9px 23px;padding:clamp(12px,2vw,32px) 0 18px}
.portrait{grid-column:1;grid-row:1/4;width:clamp(86px,8vw,106px);aspect-ratio:1;border-radius:50%;align-self:start;object-fit:cover}
.nameplate{grid-area:1/2;overflow-wrap:anywhere}
.nameplate h1{font-size:clamp(22px,2.1vw,29px);font-weight:670;line-height:1.3}
.handle{display:flex;gap:3px 14px;flex-wrap:wrap;color:var(--muted);font-size:13px;margin-top:6px}
.handle span:first-child{color:var(--sub)}
.bio{grid-area:2/2;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--sub);font-size:14px;max-width:65ch}
.profile-actions{grid-area:1/3;align-self:center}
.profile-actions button{padding-inline:19px}
.profile-actions button svg,.social svg,.profile-stats svg{width:16px;height:16px}
.social{grid-area:3/2/4/4;display:flex;gap:0 clamp(16px,2vw,30px);align-items:center;flex-wrap:wrap}
.social>*{display:flex;align-items:center;color:var(--muted);height:auto;font-size:14px;font-weight:400;gap:6px;min-height:32px;background:none;padding:0}
.social b{font-variant-numeric:tabular-nums;color:var(--ink);font-weight:640;font-size:16px}
.social button:hover,.social button:hover b,.expand[aria-expanded=true]{color:var(--blue)}
.expand svg:last-child{transition:transform .2s}
.expand[aria-expanded=true] svg:last-child{transform:rotate(180deg)}
.profile-stats{border:1px solid var(--line);background:var(--paper);border-radius:var(--radius);padding:20px 24px;margin-bottom:15px}
.profile-stats h2{font-size:15px}
.profile-stats .between{border-top:1px solid var(--line);margin-top:12px;padding-top:18px}
.profile-stats .link{display:inline-flex;align-items:center;font-size:13px;gap:4px}
.stat-values{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px 12px;margin-top:9px}
.stat-values>*{display:flex;align-items:center;gap:7px;padding:10px 0;color:var(--muted);font-size:13px;flex-wrap:wrap}
.stat-values b{font-size:19px;color:var(--ink);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.stat-values a:hover,.stat-values a:hover b{color:var(--blue)}
.stat-values a svg{width:13px;height:13px;margin-left:-4px}
.profile-tabs{display:flex;gap:30px;border-bottom:1px solid var(--line);margin-bottom:22px}
.profile-tabs button{position:relative;padding:14px 0 16px;font-size:15px;color:var(--muted);background:none;font-weight:500}
.profile-tabs button[aria-pressed=true],.profile-tabs button:hover{color:var(--ink)}
.profile-tabs button[aria-pressed=true]{font-weight:650}
.profile-tabs button[aria-pressed=true]::after{content:'';position:absolute;inset:auto 0 -1px;height:3px;border-radius:3px;background:var(--blue)}
.profile-tabs span{font-size:13px;font-weight:500;color:var(--muted)}
.follow-line{display:grid;align-items:center;grid-template-columns:auto minmax(0,1fr) auto auto;gap:14px;padding:15px 5px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.follow-line img{border-radius:50%}
.follow-line b{display:block;font-weight:600}
.follow-line small,.follow-line time,.follow-line svg{font-size:13px;color:var(--muted)}
.follow-line:hover b,.follow-line:hover svg{color:var(--blue)}
.profile-wait{display:grid;gap:22px;padding:24px 0}
.profile-wait div{border-radius:var(--radius);background:var(--fill);height:110px}
.profile-wait div:nth-child(2){width:230px;height:36px}
.profile-wait div:nth-child(3){height:26vh}
@media(max-width:850px){
  .profile-stats{padding:16px}
  .stat-values{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:640px){
  .profile{gap:10px 14px;padding:14px 0 6px}
  .portrait{grid-area:1/1;width:62px;align-self:center}
  .nameplate{grid-area:1/2/2/-1}
  .handle{font-size:12px;gap:0 10px}
  .bio{grid-area:2/1/3/-1}
  .social{grid-area:3/1/4/-1;gap:0 18px}
  .social>*{min-height:40px;font-size:13px}
  .social b{font-size:15px}
  .profile .profile-actions{grid-area:4/1/5/-1}
  .profile-actions button{width:100%;min-height:44px}
  .stat-values{grid-template-columns:repeat(2,minmax(0,1fr))}
  .profile-stats h2{font-size:14px}
  .profile-tabs{margin-block:6px 15px;gap:24px}
  .follow-line{grid-template-columns:auto minmax(0,1fr) auto;gap:3px 12px}
  .follow-line img{grid-area:1/1/3/2}
  .follow-line time{grid-area:2/2;font-size:12px}
  .follow-line svg{grid-area:1/3/3/4}
  .follow-line small{font-size:12px}
}
</style>
