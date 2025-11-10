<template>
  <div class="container">
    <div id="map" ref="mapContainer" style="width: 100%; height: 500px;"></div>

    <div class="controls">
      <div class="control-group">
        <button @click="startDrawing">开始绘制</button>
        <button @click="enterEditMode" :disabled="!selectedFeature">进入编辑模式</button>
        <button @click="exitEditMode">退出编辑模式</button>
        <button @click="saveOriginalFeature" :disabled="!selectedFeature">保存原始要素</button>
        <button @click="compareFeatures(originalFeature, selectedFeature)" :disabled="!originalFeature || !selectedFeature">计算坐标差异</button> <button
          @click="resetAll">重置</button>
      </div>

      <div class="info-panel" v-if="diffResult">
        <h3>坐标变化分析</h3>
        <div class="summary">
          <p>总变化: {{ diffResult.summary.totalChanges }} 个点</p>
          <p>新增: {{ diffResult.summary.totalAdded }} | 更新: {{ diffResult.summary.totalUpdated }} | 删除: {{
            diffResult.summary.totalDeleted }}</p>
        </div>

        <details v-if="diffResult.updated.length > 0">
          <summary>更新的点 ({{ diffResult.updated.length }} 个)</summary>
          <div class="change-list">
            <div v-for="(change, index) in diffResult.updated" :key="`updated-${index}`" class="change-item">
              <p><strong>更新点 {{ index + 1 }}:</strong></p>
              <p>旧: [{{ change.oldCoord![0].toFixed(15) }}, {{ change.oldCoord![1].toFixed(15) }}]</p>
              <p>新: [{{ change.newCoord![0].toFixed(15) }}, {{ change.newCoord![1].toFixed(15) }}]</p>
              <p>移动距离: {{ (change.distance || 0).toFixed(6) }} 米</p>
              <p>索引: {{ change.oldIndex }} → {{ change.index }}</p>
            </div>
          </div>
        </details>

        <details v-if="diffResult.added.length > 0">
          <summary>新增的点 ({{ diffResult.added.length }} 个)</summary>
          <div class="change-list">
            <div v-for="(change, index) in diffResult.added" :key="`added-${index}`" class="change-item">
              <p><strong>新增点 {{ index + 1 }}:</strong></p>
              <p>坐标: [{{ change.newCoord![0].toFixed(15) }}, {{ change.newCoord![1].toFixed(15) }}]</p>
              <p>索引: {{ change.index }}</p>
            </div>
          </div>
        </details>

        <details v-if="diffResult.deleted.length > 0">
          <summary>删除的点 ({{ diffResult.deleted.length }} 个)</summary>
          <div class="change-list">
            <div v-for="(change, index) in diffResult.deleted" :key="`deleted-${index}`" class="change-item">
              <p><strong>删除点 {{ index + 1 }}:</strong></p>
              <p>坐标: [{{ change.oldCoord![0].toFixed(15) }}, {{ change.oldCoord![1].toFixed(15) }}]</p>
              <p>原索引: {{ change.index }}</p>
            </div>
          </div>
        </details>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import mapboxgl from 'mapbox-gl';
import MapboxDraw from '@mapbox/mapbox-gl-draw';
import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css';
import {
  calculatePreciseFeatureCoordinateDiff,
  type FeatureCoordinateDiff
} from '@/utils/topo-diff';
import buildlineData from '@/datas/buildline.json'
import { cloneDeep } from "lodash-es";

mapboxgl.accessToken = 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw'

const mapContainer = ref<HTMLDivElement | null>(null);
const map = ref<mapboxgl.Map | null>(null);
const draw = ref<MapboxDraw | null>(null);
const originalFeature = ref<any>(null);
const isEditing = ref(false);

const currentFeature = ref<any>(null);
const selectedFeature = ref<any>(null);
const diffResult = ref<FeatureCoordinateDiff | null>(null);

// 保存原始要素
function saveOriginalFeature() {
  if (selectedFeature.value) {
    originalFeature.value = JSON.parse(JSON.stringify(selectedFeature.value));
    console.log('已保存原始要素:', originalFeature.value);
  }
}

// 计算坐标差异
function compareFeatures(originalFeature: any, updatedFeature: any) {
  if (originalFeature && updatedFeature) {
    diffResult.value = calculatePreciseFeatureCoordinateDiff(
      originalFeature,
      updatedFeature
    );
    console.log('坐标差异结果:', diffResult.value);
  }
}

// 进入编辑模式
function enterEditMode() {
  if (draw.value && selectedFeature.value) {
    // 进入直接选择模式（编辑节点模式）
    draw.value.changeMode('direct_select', {
      featureId: selectedFeature.value.id
    });
    isEditing.value = true;
    console.log('进入编辑模式');
  }
}

// 退出编辑模式
function exitEditMode() {
  if (draw.value) {
    draw.value.changeMode('simple_select');
    isEditing.value = false;
    console.log('退出编辑模式');
  }
}

// 开始绘制
function startDrawing() {
  draw.value.changeMode('simple_select');
  draw.value.add(cloneDeep(buildlineData))
}

// 重置所有
function resetAll() {
  originalFeature.value = null;
  currentFeature.value = null;
  diffResult.value = null;

  if (draw.value) {
    draw.value.deleteAll();
    draw.value.changeMode('simple_select');
  }
}

// 添加矢量图层
const addVectorLayer = (map: any, layerId = "test") => {
  if (!map) return

  map.addSource(layerId, {
    type: 'geojson',
    data: cloneDeep(buildlineData)
  })

  map.addLayer({
    id: layerId + '-fill',
    type: 'fill',
    source: layerId,
    paint: {
      'fill-color': '#fbb03b',
      'fill-opacity': 0.1
    }
  })

  map.addLayer({
    id: layerId + '-stroke',
    type: 'line',
    source: layerId,
    paint: {
      "line-color": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        "red",
        "#000"
      ],
      "line-width": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        3,
        1
      ]
    }
  })
}

onMounted(() => {
  // 设置 Mapbox token

  map.value = new mapboxgl.Map({
    container: mapContainer.value!,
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
    center: [114.09939198342491, 22.82939224031661], // 使用高精度坐标
    zoom: 15
  });

  draw.value = new MapboxDraw({
    displayControlsDefault: false,
    controls: {
      polygon: true,
      line_string: true,
      point: true,
      trash: true
    }
  });

  map.value.addControl(draw.value);
  map.value.on('load', () => {

    addVectorLayer(map.value)

  })

  // 监听选择变化事件
  map.value.on('draw.selectionchange', (e) => {
    if (e.features.length > 0) {
      selectedFeature.value = e.features[0];
      console.log('选中要素:', selectedFeature.value);
    } else {
      selectedFeature.value = null;
    }
  });

  // 监听要素创建事件
  map.value.on('draw.create', (e) => {
    if (e.features.length > 0) {
      currentFeature.value = e.features[0];
      console.log('创建要素:', currentFeature.value);
    }
  });

  // 监听要素更新事件
  map.value.on('draw.update', (e) => {
    if (e.features.length > 0 && e.action === 'change_coordinates') {
      // 获取当前选中的要素
      const updatedFeature = e.features[0];

      // 如果是当前选中的要素，更新状态
      if (selectedFeature.value && updatedFeature.id === selectedFeature.value.id) {
        console.log('要素坐标已更新:', updatedFeature);
        compareFeatures(selectedFeature.value, updatedFeature);
        selectedFeature.value = updatedFeature;
      }
    }
  });

  // 监听要素删除事件
  map.value.on('draw.delete', (e) => {
    console.log('删除要素:', e.featureIds);
    // 清空当前要素（如果被删除）
    if (currentFeature.value && e.featureIds.includes(currentFeature.value.id)) {
      currentFeature.value = null;
    }
  });

  // 监听模式变化事件
  map.value.on('draw.modechange', (e) => {
    console.log('模式变化到:', e.mode);
    if (e.mode === 'direct_select') {
      isEditing.value = true;
    } else {
      isEditing.value = false;
    }
  });

  map.value.on('load', () => {
    console.log('地图加载完成');
  });
});

onUnmounted(() => {
  if (map.value) {
    map.value.remove();
  }
});
</script>

<style scoped>
.container {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.controls {
  padding: 15px;
  background: #f5f5f5;
  border-top: 1px solid #ddd;
}

.control-group {
  display: flex;
  gap: 10px;
  margin-bottom: 15px;
  flex-wrap: wrap;
}

button {
  padding: 8px 16px;
  background: #007acc;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

button:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.info-panel {
  background: white;
  border: 1px solid #ddd;
  border-radius: 4px;
  padding: 15px;
  max-height: 400px;
  overflow-y: auto;
}

.summary {
  background: #e8f4fd;
  padding: 10px;
  border-radius: 4px;
  margin-bottom: 15px;
}

.change-list {
  margin-top: 10px;
}

.change-item {
  background: #f9f9f9;
  padding: 10px;
  margin: 5px 0;
  border-left: 3px solid #007acc;
  border-radius: 2px;
  font-size: 14px;
}

details {
  margin: 10px 0;
  background: #fafafa;
  border: 1px solid #eee;
  border-radius: 4px;
}

summary {
  padding: 8px;
  background: #f0f0f0;
  cursor: pointer;
  font-weight: bold;
}

summary:hover {
  background: #e0e0e0;
}

pre {
  background: #f0f0f0;
  padding: 10px;
  border-radius: 4px;
  overflow-x: auto;
  font-size: 12px;
}
</style>