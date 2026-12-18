import { createRouter, createWebHashHistory } from 'vue-router'
import Discover from '../views/Discover.vue'
import { restoreScroll } from '../gallery'

const routes = [
  {path:'/', component:Discover, meta:{title:'发现视频'}},
  {path:'/following', component:Discover, meta:{title:'关注动态', filter:'following', private:true}},
  {path:'/liked', component:Discover, meta:{title:'我的点赞', filter:'liked', private:true}},
  {path:'/saved', component:Discover, meta:{title:'我的收藏', filter:'saved', private:true}},
  {path:'/video/:id(\\d+)', component:()=>import('../views/Detail.vue'), meta:{title:'作品详情'}},
  {path:'/user/:id(\\d+)', component:()=>import('../views/Profile.vue'), meta:{title:'个人主页'}},
  ...Object.entries({history:'观看历史',shares:'我的转发',comments:'我的评论',activity:'行为查询'}).map(([key,title])=>({
    path:'/'+key, name:key, component:()=>import('../views/Activity.vue'), meta:{title,private:true}
  })),
  {path:'/:any(.*)*', redirect:'/'}
]
const router = createRouter({history:createWebHashHistory(), routes, scrollBehavior:restoreScroll})
router.afterEach(to => { document.title = to.meta.title + ' · 光屿' })
export default router
