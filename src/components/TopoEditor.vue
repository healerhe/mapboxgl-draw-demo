<template>
  <div class="topo-editor">
    <div id="map" ref="mapContainer" style="width: 100%; height: 600px;"></div>
    <div class="controls">
      <button @click="startDraw('polygon')">绘制多边形</button>
      <button @click="startDraw('line_string')">绘制线</button>
      <button @click="enableTopoEditing">启用拓扑编辑</button>
      <button @click="loadSampleData">加载示例数据</button>
      <span>状态: {{ status }}</span>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import mapboxgl from 'mapbox-gl';
import MapboxDraw from '@mapbox/mapbox-gl-draw';
import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css';
import {
  buildTopoIndex,
  updateSharedVertices,
  detectVertexChanges,
} from '@/utils/topo-utils';
import buildlineData from '@/datas/buildline.json'
import { cloneDeep } from "lodash-es";

mapboxgl.accessToken = 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw'

const mapContainer = ref(null);
const map = ref(null);
const draw = ref(null);
const status = ref('就绪');
const topoIndex = ref(null);

// 顶点拖动状态
let isDragging = false;
let currentDragCoord = null;
let currentDragKey = null;
let dragStartTime = 0;
// 存储上一次的要素数据，用于检测变化
let previousFeatures = [];

onMounted(async () => {
  // 初始化地图
  map.value = new mapboxgl.Map({
    container: mapContainer.value,
    style: {
      version: 8,
      name: 'Background Only',
      sources: {},
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: {
            'background-color': '#FFF' // 设置你喜欢的背景颜色
          }
        }
      ]
    },
    center: [114.09939198342491, 22.82939224031661], // 根据buildline.json数据设置中心点
    zoom: 12
    // center: [116.4, 39.9],
    //   zoom: 13
  });

  // 初始化 Draw
  draw.value = new MapboxDraw({
    displayControlsDefault: false,
    controls: { polygon: true, line_string: true, trash: true }
  });

  map.value.addControl(draw.value);
  console.log('map.value', map.value);
  // 绑定事件
  bindEvents();
});

function bindEvents() {
  // 监听地图加载完成
  map.value.on('load', () => {
    // 可以在这里加载默认数据
  });

  // 拖动顶点时更新拓扑
  map.value.on('draw.modechange', (e) => {
    if (e.mode === 'direct_select') {
      status.value = '编辑模式：拖动顶点可进行拓扑编辑';
    } else {
      status.value = '就绪';
    }
  });

  map.value.on('draw.selectionchange', (e) => {
    if (e.features.length > 0) {
      status.value = `选中要素: ${e.features.length} 个`;
    }
  });

  // // 监听鼠标事件，实现顶点拖动
  // map.value.on('mousedown', (e) => {
  //   // 检查是否点击了顶点
  //   const features = map.value.queryRenderedFeatures(e.point);
  //   if (features.length > 0) {
  //     isDragging = true;
  //     dragStartTime = Date.now();
  //     // 获取当前坐标
  //     currentDragCoord = [e.lngLat.lng, e.lngLat.lat];
  //     currentDragKey = `${currentDragCoord[0]},${currentDragCoord[1]}`;
  //   }
  // });

  // map.value.on('mousemove', (e) => {
  //   if (!isDragging) return;

  //   const newCoord = [e.lngLat.lng, e.lngLat.lat];
  //   if (currentDragCoord) {
  //     // 更新所有共享该顶点的要素
  //     const allFeatures = draw.value.getAll().features;
  //     const updatedFeatures = updateSharedVertices(
  //       allFeatures,
  //       currentDragCoord,
  //       newCoord,
  //       topoIndex.value?.vertexToFeatures || new Map()
  //     );

  //     // 批量更新（防抖优化）
  //     if (Date.now() - dragStartTime > 50) { // 限制更新频率
  //       draw.value.set({ type: 'FeatureCollection', features: updatedFeatures });
  //       dragStartTime = Date.now();
  //     }

  //     // 更新当前坐标
  //     currentDragCoord = newCoord;
  //   }
  // });

  // map.value.on('mouseup', () => {
  //   if (isDragging) {
  //     isDragging = false;
  //     status.value = '拓扑编辑完成';
  //     setTimeout(() => { status.value = '就绪'; }, 1000);
  //   }
  // });

  let isProgrammaticUpdate = false;
  // 每次 draw 更新后重建索引
  map.value.on('draw.update', (e) => {
    if (isProgrammaticUpdate) return;
    const currentFeatures = e.features;

    // 检测哪些顶点发生了变化
    const changes = detectVertexChanges(previousFeatures, currentFeatures);

    if (changes.length > 0) {
      // 重建拓扑索引
      topoIndex.value = buildTopoIndex(currentFeatures);

      // 对每个变化的顶点，更新所有共享该坐标的要素
      let updatedFeatures = [...currentFeatures];

      changes.forEach(change => {
        updatedFeatures = updateSharedVertices(
          updatedFeatures,
          change.oldCoord,
          change.newCoord,
          topoIndex.value?.vertexToFeatures
        );
      });

      /// 批量更新
      isProgrammaticUpdate = true;
      draw.value.set({ type: 'FeatureCollection', features: updatedFeatures });
      isProgrammaticUpdate = false;
    }

    // 更新上一次的要素数据
    previousFeatures = currentFeatures.map(f => ({ ...f }));
  });

  // 重建索引（在要素变化时）
  map.value.on('draw.create', (e) => {
    const allFeatures = [...previousFeatures, ...(e.features)];
    topoIndex.value = buildTopoIndex(allFeatures);
    previousFeatures = allFeatures;
  });

  map.value.on('draw.delete', (e) => {
    const featureIdsToDelete = new Set(e.featureIds);
    previousFeatures = previousFeatures.filter(f => !featureIdsToDelete.has(f.id));
    topoIndex.value = buildTopoIndex(previousFeatures);
  });
}

function startDraw(mode) {
  draw.value.changeMode(mode);
}

function enableTopoEditing() {
  draw.value.changeMode('direct_select');
  status.value = '拓扑编辑已启用，请选择要素并拖动顶点';
}

function loadSampleData() {
  // const sampleData = {
  //   type: 'FeatureCollection',
  //   features: [
  //     {
  //       type: 'Feature',
  //       id: 'A',
  //       properties: { name: '区域A' },
  //       geometry: {
  //         type: 'Polygon',
  //         coordinates: [[
  //           [116.39, 39.9],
  //           [116.41, 39.9],
  //           [116.41, 39.91],
  //           [116.39, 39.91],
  //           [116.39, 39.9]
  //         ]]
  //       }
  //     },
  //     {
  //       type: 'Feature',
  //       id: 'B',
  //       properties: { name: '区域B' },
  //       geometry: {
  //         type: 'Polygon',
  //         coordinates: [[
  //           [116.41, 39.9],
  //           [116.43, 39.9],
  //           [116.43, 39.91],
  //           [116.41, 39.91],
  //           [116.41, 39.9]
  //         ]]
  //       }
  //     },
  //     {
  //       type: 'Feature',
  //       id: 'C',
  //       properties: { name: '连接线' },
  //       geometry: {
  //         type: 'LineString',
  //         coordinates: [
  //           [116.4, 39.905],
  //           [116.42, 39.905]
  //         ]
  //       }
  //     }
  //   ]
  // };
  const sampleData = cloneDeep(buildlineData);
  draw.value.set(sampleData);
  previousFeatures = sampleData.features;
  topoIndex.value = buildTopoIndex(previousFeatures);
  console.log('topoIndex.value', topoIndex.value);
  status.value = '示例数据已加载';
}

onUnmounted(() => {
  if (map.value) {
    map.value.remove();
  }
});
</script>

<style scoped>
.topo-editor {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.controls {
  padding: 10px;
  background: #f5f5f5;
  display: flex;
  gap: 10px;
  align-items: center;
}
</style>