import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import MapEditor from './components/MapEditor.vue'
import TopoEditor from './components/TopoEditor.vue'
import Topo from './components/Topo.vue'


// 创建 Pinia store
const pinia = createPinia()

// 创建路由
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: MapEditor },
    { path: '/topo', component: TopoEditor },
    {path: '/diff', component: Topo}
  ]
})

const app = createApp(App)
app.use(pinia)
app.use(router)

app.mount('#app')