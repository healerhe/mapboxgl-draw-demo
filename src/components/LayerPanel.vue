<template>
  <div class="layer-panel">
    <div class="panel-header">
      <h3>图层管理</h3>
      <button @click="addLayer" class="add-btn">+ 添加图层</button>
    </div>

    <div class="layer-list">
      <div v-for="layer in layers" :key="layer.id" :class="['layer-item', { active: layer.id === activeLayer }]"
        @click="toggleLayerActive(layer.id)">
        <div class="layer-info">
          <div class="layer-header">
            <span class="layer-name">{{ layer.name }}</span>
            <span class="layer-type">{{ layer.type === 'vector' ? '矢量' : '栅格' }}</span>
          </div>
          <div class="layer-controls">
            <label class="visibility-toggle">
              <input type="checkbox" :checked="layer.visible" @click.stop="toggleLayerVisibility(layer.id)" />
              可见
            </label>
            <label v-if="layer.type === 'vector'" class="editable-toggle">
              <input type="checkbox" :checked="layer.editable" @click.stop="toggleLayerEditable(layer.id)" />
              可编辑
            </label>
          </div>
        </div>
        <div class="layer-actions">
          <button v-if="layer.type === 'vector' && layer.editable" @click.stop="activateLayerForEdit(layer.id)"
            class="edit-btn">
            编辑
          </button>
          <button @click.stop="removeLayer(layer.id)" class="remove-btn">删除</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useMapEditorStore } from '@/stores/mapEditor'
import type { LayerConfig } from '@/types/mapEditor'

const store = useMapEditorStore()

const layers = computed(() => store.layers)
const activeLayer = computed(() => store.activeLayer)

const toggleLayerActive = (layerId: string) => {
  store.setActiveLayer(layerId)
}

const toggleLayerVisibility = (layerId: string) => {
  const layers = [...store.layers]
  const layer = layers.find(l => l.id === layerId)
  if (layer) {
    layer.visible = !layer.visible
    store.setLayers(layers)
  }
}

const toggleLayerEditable = (layerId: string) => {
  const layers = [...store.layers]
  const layer = layers.find(l => l.id === layerId)
  if (layer && layer.type === 'vector') {
    layer.editable = !layer.editable
    store.setLayers(layers)
  }
}

const activateLayerForEdit = (layerId: string) => {
  store.setActiveLayer(layerId)
  store.setEditMode('simple_select')
}

const addLayer = () => {
  const newLayer: LayerConfig = {
    id: `layer-${Date.now()}`,
    name: `新图层 ${store.layers.length + 1}`,
    type: 'vector',
    url: '',
    visible: true,
    editable: true
  }

  const layers = [...store.layers, newLayer]
  store.setLayers(layers)
}

const removeLayer = (layerId: string) => {
  const layers = store.layers.filter((l: LayerConfig) => l.id !== layerId)
  store.setLayers(layers)

  if (activeLayer.value === layerId) {
    store.setActiveLayer(null)
  }
}
</script>

<style scoped>
.layer-panel {
  position: absolute;
  top: 20px;
  left: 20px;
  width: 300px;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  z-index: 1000;
}

.panel-header {
  padding: 15px;
  border-bottom: 1px solid #eee;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.panel-header h3 {
  margin: 0;
  font-size: 16px;
}

.add-btn {
  background: #007bff;
  color: white;
  border: none;
  padding: 5px 10px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}

.layer-list {
  max-height: 400px;
  overflow-y: auto;
}

.layer-item {
  padding: 12px 15px;
  border-bottom: 1px solid #f5f5f5;
  cursor: pointer;
  transition: background-color 0.2s;
}

.layer-item:hover {
  background-color: #f8f9fa;
}

.layer-item.active {
  background-color: #e3f2fd;
  border-left: 3px solid #007bff;
}

.layer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.layer-name {
  font-weight: bold;
  font-size: 14px;
}

.layer-type {
  font-size: 12px;
  color: #666;
  background: #f0f0f0;
  padding: 2px 6px;
  border-radius: 3px;
}

.layer-controls {
  display: flex;
  gap: 15px;
  font-size: 12px;
}

.visibility-toggle,
.editable-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.layer-actions {
  margin-top: 8px;
  display: flex;
  gap: 8px;
}

.edit-btn,
.remove-btn {
  padding: 3px 8px;
  border: 1px solid #ddd;
  border-radius: 3px;
  background: white;
  cursor: pointer;
  font-size: 11px;
}

.edit-btn {
  border-color: #007bff;
  color: #007bff;
}

.remove-btn {
  border-color: #dc3545;
  color: #dc3545;
}
</style>