<template>
  <div class="toolbar">
    <div class="tool-group">
      <button :class="['tool-btn', { active: editMode === 'simple_select' }]" @click="setEditMode('simple_select')"
        title="选择模式">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M13.64 21.97c-.04.01-.09.02-.14.02-.27 0-.52-.11-.71-.3L.29 9.21c-.39-.39-.39-1.02 0-1.41.39-.39 1.02-.39 1.41 0L13 19.58l9.29-9.29c.39-.39 1.02-.39 1.41 0 .39.39.39 1.02 0 1.41L14.35 21.7c-.19.19-.44.3-.71.27z" />
        </svg>
      </button>

      <button :class="['tool-btn', { active: editMode === 'direct_select' }]" @click="toggleNodeEditMode"
        :disabled="!canEdit || !hasSelectedFeatures" :title="nodeEditButtonTitle">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
        </svg>
        <span class="node-edit-text">{{ nodeEditButtonText }}</span>
      </button>
    </div>

    <div class="tool-group">
      <button :class="['tool-btn', { active: isTrimModeActive }]" @click="toggleTrimMode"
        :disabled="trimButtonDisabled" :title="trimButtonTitle">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
        </svg>
        <span class="trim-text">{{ trimButtonText }}</span>
      </button>
    </div>

    <div class="tool-group">
      <button class="tool-btn" @click="undo" :disabled="!canUndo" title="撤销">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" />
        </svg>
      </button>

      <button class="tool-btn" @click="redo" :disabled="!canRedo" title="重做">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M18.4 10.6C16.55 9.01 14.15 8 11.5 8s-5.05 1.01-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"
            transform="scale(-1,1) translate(-24,0)" />
        </svg>
      </button>
    </div>

    <div class="tool-group">
      <button :class="['tool-btn', { active: maintainTopology }]" @click="toggleTopology" title="拓扑关系保持">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
        </svg>
      </button>
    </div>

    <div class="tool-group">
      <button :class="['tool-btn save-btn', { loading: isSaving }]" @click="save" :disabled="!canSave"
        :title="saveButtonTitle">
        <svg v-if="!isSaving" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z" />
        </svg>
        <div v-else class="loading-spinner"></div>
        <span class="save-text">{{ saveButtonText }}</span>
      </button>
    </div>

    <div class="active-layer" v-if="activeLayer">
      当前编辑: {{ activeLayerName }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMapEditorStore } from '@/stores/mapEditor'
import { useHistoryStore } from '@/stores/history'
import type { LayerConfig } from '@/types/mapEditor'


const emits = defineEmits<{
  (e: 'undo'): void;
  (e: 'redo'): void;
  (e: 'save'): Promise<void>;
}>();

const store = useMapEditorStore()
const historyStore = useHistoryStore()
const isSaving = ref(false) // 本地保存状态

const editMode = computed(() => store.editMode)
const activeLayer = computed(() => store.activeLayer)
const layers = computed(() => store.layers)
const maintainTopology = computed(() => store.maintainTopology)
const isChange = computed(() => store.isChange)

const activeLayerName = computed(() => {
  const layer = layers.value.find((l: LayerConfig) => l.id === activeLayer.value)
  return layer ? layer.name : '无'
})

const canEdit = computed(() => {
  if (!activeLayer.value) return false
  const layer = layers.value.find((l: LayerConfig) => l.id === activeLayer.value)
  return layer && layer.type === 'vector' && layer.editable
})

const hasSelectedFeatures = computed(() => {
  return store.selectedFeatures.length > 0
})

const canUndo = computed(() => historyStore.canUndo)
const canRedo = computed(() => historyStore.canRedo)

const canSave = computed(() => {
  return canEdit.value && isChange.value && !isSaving.value
})

const saveButtonText = computed(() => {
  if (isSaving.value) return '保存中...'
  return '保存'
})

const saveButtonTitle = computed(() => {
  if (!canEdit.value) return '请先选择可编辑的矢量图层'
  if (!isChange.value) return '没有可保存的更改'
  if (isSaving.value) return '正在保存中...'
  return '保存编辑结果'
})

// 节点编辑模式相关计算属性
const nodeEditButtonText = computed(() => {
  if (!canEdit.value) return '节点编辑'
  if (!hasSelectedFeatures.value) return '节点编辑'
  return editMode.value === 'direct_select' ? '退出编辑' : '编辑节点'
})

const nodeEditButtonTitle = computed(() => {
  if (!canEdit.value) return '请先选择可编辑的矢量图层'
  if (!hasSelectedFeatures.value) return '请先选择要编辑的要素'
  return editMode.value === 'direct_select' ? '退出节点编辑模式' : '进入节点编辑模式'
})

// 修边模式相关计算属性
const isTrimModeActive = computed(() => {
  return editMode.value === 'trim_polygon' ||
    editMode.value === 'trim_line' ||
    editMode.value === 'trim_passing_mode_line_string'
})

const trimButtonDisabled = computed(() => !canEdit.value || (!hasSelectedFeatures.value && !isTrimModeActive.value));

const trimButtonText = computed(() => {
  if (!canEdit.value) return '修边'

  // 获取当前选中图层的类型
  const layer = layers.value.find((l: LayerConfig) => l.id === activeLayer.value)
  if (!layer) return '修边'

  // 根据图层类型返回不同的文本
  if (layer.type === 'vector') {
    // 需要进一步判断是面还是线
    const selectedFeatures = store.selectedFeatures
    if (selectedFeatures.length > 0) {
      // 这里需要从Draw系统获取要素类型，暂时返回通用文本
      return '修边'
    }
    return '修边'
  }
  return '修边'
})

const trimButtonTitle = computed(() => {
  if (!canEdit.value) return '请先选择可编辑的矢量图层'
  if (!hasSelectedFeatures.value) return '请先选择要修边的要素'

  // 获取当前选中图层的类型
  const layer = layers.value.find((l: LayerConfig) => l.id === activeLayer.value)
  if (!layer) return '修边工具'

  // 根据图层类型返回不同的提示
  if (layer.type === 'vector') {
    return '修边工具 - 根据选中要素类型自动切换模式'
  }
  return '修边工具'
})

const setEditMode = (mode: string) => {
  if (canEdit.value) {
    // 如果当前已经是direct_select模式且要切换到direct_select，则切换回simple_select
    if (editMode.value === 'direct_select' && mode === 'direct_select') {
      store.setEditMode('simple_select')
    } else {
      store.setEditMode(mode)
    }
  }
}

// 切换节点编辑模式
const toggleNodeEditMode = () => {
  if (!canEdit.value || !hasSelectedFeatures.value) return

  // 如果当前是direct_select模式，则切换回simple_select
  if (editMode.value === 'direct_select') {
    store.setEditMode('simple_select')
  } else {
    // 否则切换到direct_select模式
    store.setEditMode('direct_select')
  }
}

// 切换修边模式
const toggleTrimMode = () => {
  if (trimButtonDisabled.value) return

  const layer = layers.value.find((l: LayerConfig) => l.id === activeLayer.value)
  if (!layer || layer.type !== 'vector') return

  // 如果当前已经是修边模式，则切换回选择模式
  if (isTrimModeActive.value) {
    store.setEditMode('simple_select')
    return
  }
  store.setEditMode('trim_polygon')
  // // 根据map中的图层信息获取图层类型
  // const map = (window as any).map
  // if (map) {
  //   // 获取当前活动图层的所有相关图层
  //   const mapLayers = map.getStyle().layers
  //   const activeMapLayers = mapLayers.filter((l: any) => l.source === activeLayer.value)

  //   let layerType = ''

  //   // 根据图层类型判断几何类型
  //   if (activeMapLayers.some((l: any) => l.type === 'fill')) {
  //     layerType = 'polygon'
  //   } else if (activeMapLayers.some((l: any) => l.type === 'line')) {
  //     layerType = 'line'
  //   } else if (activeMapLayers.some((l: any) => l.type === 'circle')) {
  //     layerType = 'point'
  //   }

  //   // 根据图层类型选择修边模式
  //   if (layerType === 'polygon') {
  //     store.commit('setEditMode', 'trim_polygon')
  //   } else if (layerType === 'line') {
  //     store.commit('setEditMode', 'trim_line')
  //   } else {
  //     // 点要素或其他类型不支持修边，切换回选择模式
  //     console.warn('当前图层的几何类型不支持修边操作')
  //     store.commit('setEditMode', 'simple_select')
  //   }
  // } else {
  //   // 如果无法获取map，使用默认模式
  //   store.commit('setEditMode', 'trim_polygon')
  // }
}

const undo = () => {
  emits('undo')
}


const redo = () => {
  emits('redo')
}

const toggleTopology = () => {
  store.setMaintainTopology(!maintainTopology.value)
}

const save = async () => {
  if (!canSave.value) return

  isSaving.value = true
  try {
    emits('save')
    const result = await store.saveCurrentLayer()
    store.setEditMode('simple_select');
    if (result.success) {
      console.log(result.message)
    } else {
      console.error(result.message)
    }
  } catch (error) {
    console.error('保存失败:', error)
  } finally {
    isSaving.value = false
  }
}

const cancel = () => {
  store.cancel();
  historyStore.clearHistory();
}
</script>

<style scoped>
.toolbar {
  position: absolute;
  top: 20px;
  right: 20px;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  padding: 10px;
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 15px;
}

.tool-group {
  display: flex;
  gap: 5px;
  padding-right: 15px;
  border-right: 1px solid #eee;
}

.tool-group:last-child {
  border-right: none;
  padding-right: 0;
}

.tool-btn {
  width: 36px;
  height: 36px;
  border: 1px solid #ddd;
  border-radius: 4px;
  background: white;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.tool-btn:hover:not(:disabled) {
  border-color: #007bff;
  color: #007bff;
}

.tool-btn.active {
  background: #007bff;
  color: white;
  border-color: #007bff;
}

.tool-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.save-btn {
  background: #28a745;
  color: white;
  border-color: #28a745;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  width: auto;
  min-width: 80px;
}

.tool-btn .trim-text,
.tool-btn .node-edit-text {
  font-size: 12px;
  font-weight: 500;
}

.save-btn:hover:not(:disabled) {
  background: #218838;
  border-color: #1e7e34;
}

.save-btn.loading {
  background: #6c757d;
  border-color: #6c757d;
}

.save-btn:disabled {
  background: #6c757d;
  border-color: #6c757d;
  opacity: 0.6;
}

.save-text {
  font-size: 12px;
  font-weight: 500;
}

.loading-spinner {
  width: 12px;
  height: 12px;
  border: 2px solid transparent;
  border-top: 2px solid currentColor;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  0% {
    transform: rotate(0deg);
  }

  100% {
    transform: rotate(360deg);
  }
}

.active-layer {
  font-size: 12px;
  color: #666;
  padding: 5px 10px;
  background: #f8f9fa;
  border-radius: 4px;
}
</style>