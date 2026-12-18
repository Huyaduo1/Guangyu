<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { FileX2, ListFilter, Search, SlidersHorizontal } from 'lucide-vue-next'
import { api } from '../api'
import { date, kinds, state, useLoad, warn } from '../state'
import { avatar } from '../gallery'
import MediaCover from '../components/MediaCover.vue'
import Pager from '../components/Pager.vue'

const route = useRoute()
const router = useRouter()
const all = route.name === 'activity'
const admin = all && state.user.admin
const history = route.name === 'history'
const summaryLabels = { users: '用户', videos: '公开作品', plays: '累计播放', viewers: '观看人数', shares: '累计转发', actions: '全部行为' }
const query = route.query
const showFilters = ref(all || !!(query.videoId || query.from || query.to))
const form = reactive({
  userId: admin ? query.userId || '' : '', videoId: query.videoId || '',
  kind: all ? query.kind || '' : '', from: query.from || '', to: query.to || ''
})

const { data, error, load } = useLoad(async () => {
  const params = { videoId: query.videoId, from: query.from, to: query.to, page: query.page }
  const rows = history ? api.history(params) : api.activities({
    ...params,
    userId: admin ? query.userId : state.user.id,
    kind: all ? query.kind : route.name === 'shares' ? 'SHARE' : 'COMMENT'
  })
  const [records, summary] = await Promise.all([rows, admin ? api.platform() : null])
  return { rows: records, summary }
})
const days = computed(() => {
  const groups = new Map()
  for (const row of data.value.rows.items) {
    const day = date(row.happenedAt).slice(0, 10)
    if (!groups.has(day)) groups.set(day, [])
    groups.get(day).push(row)
  }
  return [...groups]
})

function search() {
  if (form.from && form.to && form.from >= form.to) return warn('结束时间应晚于开始时间')
  const query = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''))
  router.push({ path: route.path, query })
}
function reset() {
  Object.assign(form, { userId: '', videoId: '', kind: '', from: '', to: '' })
  router.push(route.path)
}
function turn(page) {
  router.push({ path: route.path, query: { ...query, page } })
}
</script>

<template>
  <section class="activity-view">
    <div class="between activity-header">
      <h1>{{ admin ? '全站行为查询' : route.meta.title }}</h1>
      <button v-if="!all" :aria-expanded="showFilters" aria-controls="activity-filters" @click="showFilters = !showFilters">
        <SlidersHorizontal />{{ showFilters ? '收起筛选' : '筛选' }}
      </button>
    </div>

    <div v-if="admin" class="summary" :aria-busy="!data && !error">
      <div v-for="(label,key) in summaryLabels" :key="key">
        <span>{{ label }}</span>
        <strong v-if="data?.summary">{{ data.summary[key] }}</strong>
        <strong v-else-if="error">—</strong>
        <strong v-else class="placeholder"></strong>
      </div>
    </div>

    <form id="activity-filters" v-show="showFilters" :class="{ admin, all }" class="filters" @submit.prevent="search">
      <label v-if="admin">用户编号<input v-model="form.userId" type="number" name="userId" min="1" placeholder="全部用户"></label>
      <label>视频编号<input v-model="form.videoId" type="number" name="videoId" min="1" placeholder="全部作品"></label>
      <label v-if="all">行为类型
        <select v-model="form.kind" name="kind">
          <option value="">全部行为</option>
          <option v-for="(name,key) in kinds" :key="key" :value="key">{{ name }}</option>
        </select>
      </label>
      <label class="period">开始时间（含）<input type="datetime-local" name="from" v-model="form.from"></label>
      <label class="period">结束时间（不含）<input type="datetime-local" name="to" v-model="form.to"></label>
      <div class="filter-buttons">
        <button class="primary" type="submit"><Search />查询</button>
        <button type="button" @click="reset">重置</button>
      </div>
    </form>

    <div v-if="error" class="empty" role="alert">{{ error }}<button @click="load">重试</button></div>
    <template v-else-if="data">
      <div v-if="!data.rows.items.length" class="empty">
        <ListFilter />暂无匹配记录
        <button v-if="Object.keys(query).length" @click="reset">清除筛选</button>
      </div>
      <div class="records" v-else-if="all">
        <table>
          <thead>
            <tr><th>发生时间</th><th>用户</th><th>行为 / 编号</th><th>作品或关注对象</th><th>作者</th><th>评论内容</th></tr>
          </thead>
          <tbody>
            <tr v-for="a in data.rows.items" :key="a.kind + '-' + a.refId">
              <td><time :datetime="a.happenedAt">{{ date(a.happenedAt) }}</time></td>
              <td>
                <RouterLink :to="'/user/' + a.userId" class="record-actor">
                  <img :src="avatar(a.userId)" alt="">
                  <span>{{ a.nickname }} <small>#{{ a.userId }}</small></span>
                </RouterLink>
              </td>
              <td><span class="action-kind" :data-kind="a.kind">{{ kinds[a.kind] }}</span> <small>#{{ a.refId }}</small></td>
              <td>
                <RouterLink v-if="a.targetId" :to="'/user/' + a.targetId">{{ a.target }} <small>#{{ a.targetId }}</small></RouterLink>
                <span v-else-if="a.videoDeletedAt" class="gone">已删除 · {{ a.title }} <small>#{{ a.videoId }}</small></span>
                <RouterLink v-else :to="'/video/' + a.videoId">{{ a.title }} <small>#{{ a.videoId }}</small></RouterLink>
              </td>
              <td><RouterLink v-if="a.authorId" :to="'/user/' + a.authorId">{{ a.author }}</RouterLink><span v-else>—</span></td>
              <td class="original">{{ a.body || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <template v-else>
        <section v-for="[day, rows] in days" :key="day" class="timeline">
          <h2>{{ day }}</h2>
          <article v-for="a in rows" :key="a.kind + '-' + a.refId">
            <time :datetime="a.happenedAt" :title="date(a.happenedAt)">{{ date(a.happenedAt).slice(11) }}</time>
            <div class="entry">
              <div v-if="history" class="thumb">
                <FileX2 v-if="a.videoDeletedAt"/>
                <RouterLink v-else :to="'/video/' + a.videoId" :aria-label="a.title">
                  <MediaCover :video="{ id:a.videoId }" static-only/>
                </RouterLink>
              </div>
              <div class="entry-info">
                <span v-if="a.videoDeletedAt" class="gone">已删除 · {{ a.title }}</span>
                <RouterLink v-else class="entry-title" :to="'/video/' + a.videoId">{{ a.title }}</RouterLink>
                <small>
                  <RouterLink v-if="a.authorId" :to="'/user/' + a.authorId">{{ a.author }}</RouterLink>
                  作品 #{{ a.videoId }} · {{ kinds[a.kind] }} #{{ a.refId }}
                </small>
                <p class="original" v-if="a.body">{{ a.body }}</p>
              </div>
            </div>
          </article>
        </section>
      </template>
      <Pager :page="data.rows" @change="turn"/>
    </template>
    <div v-else class="record-loading" role="status" aria-label="正在查询"><div v-for="i in 6" :key="i"></div></div>
  </section>
</template>
<style scoped>
.activity-view{container-type:inline-size;width:100%;padding-top:10px;overflow-wrap:anywhere}
.activity-header{min-height:45px;margin-bottom:20px}
.activity-header h1{font-size:clamp(22px,2.1vw,28px);line-height:1.4}
.activity-header svg,.filter-buttons svg{width:16px;height:16px}
.summary{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));padding-block:22px;border:1px solid var(--line);border-radius:var(--radius);background:var(--paper)}
.summary>div{display:flex;flex-direction:column;gap:5px;align-items:flex-start;padding-inline:clamp(12px,2.1cqw,38px)}
.summary>div+div{border-left:1px solid var(--line)}
.summary span{color:var(--muted);font-size:13px}
.summary strong{font-variant-numeric:tabular-nums;font-weight:630;font-size:clamp(22px,2.2cqw,32px);letter-spacing:-.025em;max-width:100%;line-height:1.24}
.summary .placeholder{background:var(--fill);border-radius:6px;width:3ch;height:1.24em}
.filters{display:grid;align-items:end;grid-template-columns:minmax(125px,1fr) repeat(2,minmax(236px,1.6fr)) auto;gap:12px;margin:20px 0}
.filters.all{grid-template-columns:repeat(2,minmax(110px,1fr)) repeat(2,minmax(236px,1.55fr)) auto}
.filters.admin{grid-template-columns:repeat(3,minmax(110px,1fr)) repeat(2,minmax(236px,1.6fr)) auto}
.filters label{display:grid;gap:7px;min-width:0;font-size:13px;font-weight:500;color:var(--sub)}
.filters :is(input,select){width:100%;max-width:100%;min-width:0;min-height:40px;height:40px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:14px;font-weight:400;text-align:left;padding:8px 11px}
.filters :is(input,select):focus{border-color:var(--blue);box-shadow:0 0 0 3px var(--soft)}
.filter-buttons{display:flex;gap:8px;align-items:center}
.filter-buttons button{padding:9px 16px;min-height:40px}
.records,.record-loading{background:var(--paper);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
.records table{width:100%;text-align:left;table-layout:fixed;border-spacing:0;font-size:14px;font-variant-numeric:tabular-nums}
.records th,.records td{padding:15px clamp(10px,1.2cqw,20px);line-height:1.5}
.records th{background:var(--fill);color:var(--sub);font-size:13px;font-weight:550;padding-block:13px}
.records th:nth-child(1){width:clamp(177px,16%,235px)}
.records th:nth-child(2){width:17%}
.records th:nth-child(3){width:clamp(139px,13%,192px)}
.records th:nth-child(4){width:23%}
.records th:nth-child(5){width:13%}
.records td{border-top:1px solid var(--line)}
.records tbody tr:hover{background:color-mix(in srgb,var(--fill) 50%,transparent)}
.records time{font-size:13px;color:var(--sub)}
.records a:hover,.timeline a:hover{color:var(--blue)}
.records small{display:inline;color:var(--muted);font-size:12px}
.record-actor{display:inline-flex;align-items:center;vertical-align:middle;gap:10px}
.record-actor img{flex:none;width:30px;height:30px;object-fit:cover;border-radius:50%}
.action-kind{display:inline-flex;padding:4px 9px;line-height:1.45;border-radius:7px;font-size:12px;font-weight:550;background:var(--soft);color:var(--blue);white-space:nowrap}
.action-kind[data-kind^=UN]{color:var(--sub);background:var(--fill)}
.action-kind[data-kind=DELETE_COMMENT],.action-kind[data-kind=LIKE]{color:var(--danger);background:color-mix(in srgb,var(--danger) 9%,var(--paper))}
.action-kind:is([data-kind=COMMENT],[data-kind=FOLLOW]){color:color-mix(in srgb,#15926b 72%,var(--ink));background:color-mix(in srgb,#15926b 11%,var(--paper))}
.action-kind:is([data-kind=SHARE],[data-kind=SAVE]){color:color-mix(in srgb,#9560d0 78%,var(--ink));background:color-mix(in srgb,#9560d0 10%,var(--paper))}
.gone{color:var(--muted)}
.original{white-space:pre-wrap;color:var(--sub);overflow-wrap:anywhere}
.record-loading>div{margin:18px;height:32px;border-radius:8px;background:var(--fill)}
.timeline{margin-top:24px}
.timeline h2{font-size:16px;font-weight:580;padding-bottom:8px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
.timeline article{display:flex;align-items:center;gap:26px;border-bottom:1px solid var(--line);padding-block:16px}
.timeline time{font-size:13px;font-variant-numeric:tabular-nums;color:var(--muted)}
.entry{display:flex;flex:1;gap:18px;align-items:center;min-width:0}
.thumb{display:grid;place-items:center;width:115px;flex:none;aspect-ratio:16/9;border-radius:9px;overflow:hidden;background:var(--fill);color:var(--muted)}
.thumb a{display:block;width:100%;height:100%}
.entry-title{display:inline-block;font-size:15px;font-weight:600}
.entry-info small{display:flex;flex-wrap:wrap;gap:2px 10px;margin-top:5px;font-size:13px;color:var(--muted)}
.entry-info .original{margin-top:9px;font-size:14px}
@container (max-width:1080px){
  .filters.admin{grid-template-columns:repeat(3,minmax(0,1fr))}
  .filters.admin .filter-buttons button{flex:1}
  .records th,.records td{padding-inline:10px}
  .records td{font-size:13px}
  .record-actor{gap:7px}
  .record-actor img{width:25px;height:25px}
}
@container (max-width:915px){
  .filters,.filters.all,.filters.admin{grid-template-columns:repeat(2,minmax(0,1fr))}
  .filters.admin :nth-child(3),.filters.all .filter-buttons{grid-column:1/-1}
  .filters:not(.all) .period{grid-row:2}
  .filter-buttons{justify-content:flex-end}
  .filter-buttons button,.filters.admin .filter-buttons button{flex:0 1 120px}
  .records table,.records tbody{display:block}
  .records thead{position:absolute;clip-path:inset(50%);height:1px;width:1px;overflow:hidden}
  .records tr{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:9px 14px;padding:17px}
  .records tr+tr{border-top:1px solid var(--line)}
  .records td{display:block;padding:0;border:0;font-size:14px}
  .records td:nth-child(1){grid-area:1/2;text-align:right}
  .records td:nth-child(2){grid-area:1/1}
  .records td:nth-child(3){grid-area:2/1/3/-1}
  .records td:nth-child(n+4){grid-column:1/-1}
  .records td:nth-child(5)::before{content:"作者  ";color:var(--muted)}
  .records td:nth-child(6)::before{content:"评论  ";color:var(--muted)}
}
@container (max-width:700px){
  .summary{grid-template-columns:repeat(3,minmax(0,1fr));row-gap:18px;padding-block:16px}
  .summary>div:nth-child(4){border-left:0}
  .activity-header{margin-bottom:14px}
  .timeline article{flex-direction:column;align-items:stretch;gap:7px}
  .entry{gap:12px}
  .thumb{width:92px}
  .entry-info small{font-size:12px}
}
@container (max-width:515px){
  .filters .period,.filters .filter-buttons,.filters:not(.all)>label{grid-column:1/-1}
  .filters:not(.all) .period{grid-row:auto}
  .filters :is(input,select){font-size:16px;height:44px}
  .filter-buttons button,.filters.admin .filter-buttons button{flex:1;min-height:44px}
  .records tr{padding:14px;column-gap:8px}
  .records td:nth-child(1){grid-area:2/2}
  .records td:nth-child(2){grid-area:1/1/2/-1}
  .records td:nth-child(3){grid-area:2/1}
  .records time{font-size:12px}
  .timeline article{padding-block:13px}
  .entry-title{font-size:14px}
  .summary span{font-size:12px}
  .summary>div{padding-inline:10px}
}
</style>
