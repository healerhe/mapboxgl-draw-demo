# MapboxGL Draw 矢量编辑器

基于 Vue3 + TypeScript + MapboxGL Draw 的矢量图层编辑系统。

## 功能特性

- ✅ 支持编辑点、线、面。 删除点、线、面
- ✅ 支持GIS拓扑编辑
- ✅ 支持画线修边
- ✅ 支持撤销、重做操作

## 技术栈

- Vue 3.3.0
- TypeScript 5.0.0
- Vite 4.4.0
- Vuex 4.1.0
- Vue Router 4.2.0
- MapboxGL 2.15.0
- MapboxGL Draw 1.4.0

## 快速开始

1. 安装依赖：
```bash
npm install
```

2. 配置 MapboxGL token：
在 `src/components/MapEditor.vue` 中替换 `mapboxgl.accessToken` 为你的实际 token。

3. 启动开发服务器：
```bash
npm run dev
```

4. 访问 http://localhost:3000

## 项目结构

```
src/
├── components/          # Vue 组件
│   ├── MapEditor.vue   # 主地图编辑器
│   ├── LayerPanel.vue   # 图层管理面板
│   └── Toolbar.vue     # 编辑工具栏
├── stores/             # Vuex 状态管理
├── utils/              # 工具类
│   ├── drawManager.ts  # Draw 管理器
│   ├── historyManager.ts # 历史管理器
│   └── dataService.ts  # 数据服务
└── types/              # TypeScript 类型定义
```

## 核心功能说明

### 图层管理
- 通过图层管理器控制图层可见性和可编辑性
- 只有标记为可编辑的矢量图层才能进行编辑操作
- 支持添加、删除、激活图层

### 编辑功能
- 选择模式：选择并编辑现有要素
- 点绘制模式：绘制点要素
- 线绘制模式：绘制线要素
- 面绘制模式：绘制面要素
- 撤销/重做：支持操作历史管理

### 数据集成
- 通过 REST API 获取和保存矢量数据
- 支持 Tile 瓦片服务作为底图
- 可配置的数据服务端点

## 配置说明

### MapboxGL Token
需要在 Mapbox 官网注册并获取 access token。

### 数据服务配置
在 `src/utils/dataService.ts` 中配置 REST API 端点。

## 开发说明

项目采用模块化设计，各功能模块独立：
- `DrawManager`: 处理地图绘制和编辑逻辑
- `HistoryManager`: 管理操作历史记录
- `DataService`: 处理数据获取和保存
- 组件间通过 Vuex 进行状态管理