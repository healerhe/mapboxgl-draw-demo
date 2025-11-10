import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { RestDataService } from '@/utils/dataService'
import type { LayerConfig, EditOperation } from '@/types/mapEditor'

export const useMapEditorStore = defineStore('mapEditor', () => {
  // 状态
  const layers = ref<LayerConfig[]>([])
  const activeLayer = ref<string | null>(null)
  const editMode = ref<string | null>(null)
  const selectedFeatures = ref<string[]>([])
  const maintainTopology = ref(true)
  const features = ref<Record<string, any>>({})
  const editFeatures = ref<Record<string, any>>({})
  const isSaving = ref(false)
  const dataService = ref(new RestDataService())

  // Getters
  const isChange = computed(() => {
    const currentActiveLayer = activeLayer.value
    if (!currentActiveLayer) return false

    const originalFeatures = features.value[currentActiveLayer] || { type: 'FeatureCollection', features: [] }
    const currentEditFeatures = editFeatures.value[currentActiveLayer] || { type: 'FeatureCollection', features: [] }

    // 如果要素数量不同，肯定有更改
    if (originalFeatures.features.length !== currentEditFeatures.features.length) {
      return true
    }

    // 比较每个要素的内容
    return !originalFeatures.features.every((origFeature: any, index: number) => {
      const editFeature = currentEditFeatures.features[index]
      if (!editFeature) return false

      // 简单比较：如果ID不同或几何数据不同，则认为有更改
      return origFeature.id === editFeature.id &&
        JSON.stringify(origFeature.geometry) === JSON.stringify(editFeature.geometry)
    })
  })



  // Actions
  const setLayers = (newLayers: LayerConfig[]) => {
    layers.value = newLayers
  }

  const setActiveLayer = (layerId: string | null) => {
    activeLayer.value = layerId
  }

  const setEditMode = (mode: string | null) => {
    editMode.value = mode
  }

  const setSelectedFeatures = (featureIds: string[]) => {
    selectedFeatures.value = featureIds
  }

  const setMaintainTopology = (maintain: boolean) => {
    maintainTopology.value = maintain
  }

  const setFeatures = (layerId: string, featuresData: any) => {
    features.value = { ...features.value, [layerId]: featuresData }
  }

  const setEditFeatures = (layerId: string, featuresData: any) => {
    editFeatures.value = { ...editFeatures.value, [layerId]: featuresData }
  }

  const updateEditFeatures = (layerId: string, newFeatures: any[]) => {
    const currentFeatures = editFeatures.value[layerId] || { type: 'FeatureCollection', features: [] }
    editFeatures.value = {
      ...editFeatures.value,
      [layerId]: { ...currentFeatures, features: newFeatures }
    }
  }

  const setIsSaving = (saving: boolean) => {
    isSaving.value = saving
  }

  const updateFeaturesAfterSave = (layerId: string) => {
    const currentEditFeatures = editFeatures.value[layerId]
    if (currentEditFeatures) {
      features.value = { ...features.value, [layerId]: JSON.parse(JSON.stringify(currentEditFeatures)) }
    }
  }



  // 保存当前图层数据到服务器
  const saveCurrentLayer = async () => {
    try {
      setIsSaving(true)

      const currentActiveLayer = activeLayer.value
      if (!currentActiveLayer) {
        throw new Error('没有活动的图层')
      }

      // 获取当前editFeatures
      const currentEditFeatures = editFeatures.value[currentActiveLayer]
      if (!currentEditFeatures || currentEditFeatures.features.length === 0) {
        throw new Error('没有可保存的编辑数据')
      }

      // 保存整个editFeatures到服务器（mock实现）
      await dataService.value.saveVectorData(currentActiveLayer, currentEditFeatures)

      // 保存成功后更新原始要素
      updateFeaturesAfterSave(currentActiveLayer)

      console.log('图层数据保存成功:', currentActiveLayer, currentEditFeatures.features.length, '个要素')
      return { success: true, message: `保存成功 (${currentEditFeatures.features.length}个要素)` }
    } catch (error: any) {
      console.error('保存图层数据失败:', error)
      return { success: false, message: error.message || '保存失败，请重试' }
    } finally {
      setIsSaving(false)
    }


  }

  function cancel() {
    setActiveLayer(null);
    setEditMode(null);
    setSelectedFeatures([]);
    features.value = {};
    editFeatures.value = {}
  }

  return {
    // 状态
    layers,
    activeLayer,
    editMode,
    selectedFeatures,
    maintainTopology,
    features,
    editFeatures,
    isSaving,
    dataService,

    // Getters
    isChange,

    // Actions
    setLayers,
    setActiveLayer,
    setEditMode,
    setSelectedFeatures,
    setMaintainTopology,
    setFeatures,
    setEditFeatures,
    updateEditFeatures,
    setIsSaving,
    updateFeaturesAfterSave,
    saveCurrentLayer,
    cancel
  }
})