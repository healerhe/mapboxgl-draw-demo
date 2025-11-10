<template>
    <div class="map-editor">
        <LayerPanel />
        <Toolbar :draw-manager="drawManager" @undo="undo" @redo="redo" @save="save" />
        <div ref="mapContainer" class="map-container"></div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useMapEditorStore } from '@/stores/mapEditor'
import { useHistoryStore } from '@/stores/history'
import mapboxgl from 'mapbox-gl'
import LayerPanel from './LayerPanel.vue'
import Toolbar from './Toolbar.vue'
import { DrawManager } from '@/utils/drawManager'
import { HintManager } from '@/utils/HintManager'
import { useKeyboardShortcuts } from '@/composables/useKeyboardEvents'
import type { LayerConfig, EditOperation } from '@/types/mapEditor'
import buildlineData from '@/datas/buildline.json'
import { RestDataService } from '@/utils/dataService'
import { cloneDeep } from "lodash-es";

// 设置 MapboxGL token（需要替换为你的实际token）
mapboxgl.accessToken = 'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw'

const mapContainer = ref<HTMLDivElement>()
const map = ref<any>(null)
const drawManager = ref<DrawManager | null>(null)
const hintManager = ref<HintManager | null>(null)

const store = useMapEditorStore()
const historyStore = useHistoryStore()

const undo = () => {
    if (historyStore.canUndo) {
        handleModeChange('simple_select');
        const operation = historyStore.undo()

        // 执行撤销逻辑
        if (operation) {
            drawManager.value?.undo(operation);
        }
    }
}


const redo = () => {
    if (historyStore.canRedo) {
        handleModeChange('simple_select');
        const operation = historyStore.redo()

        // 执行恢复逻辑
        if (operation) {
            drawManager.value?.redo(operation);
        }
    }
}

const save = async () => {
    try {
        if (!store.activeLayer) return;
        const result = await store.saveCurrentLayer()
        if (result.success) {
            console.log(result.message)
        } else {
            console.error(result.message)
        }
    } catch (error) {
        console.error('保存失败:', error)
    }
}

// 初始化地图
const initializeMap = () => {
    if (!mapContainer.value) return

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
    })

    window.map = map.value;
    map.value.on('load', () => {
        // 初始化绘制管理器，直接传入回调函数
        drawManager.value = new DrawManager(
            map.value,
            {
                onFeatureChange: handleFeatureChange,

                onSelectionChange: handleSelectionChange,

                onModeChange: handleModeChange,
                onMapCkick: handleMapClick
            }
        )

        // 初始化提示管理器
        hintManager.value = new HintManager(map.value)

        // 初始化示例图层
        initializeSampleLayers()
    })

    // 监听点击事件实现高亮（在非编辑节点模式下）
    map.value.on('click', (e: any) => {
        if (drawManager.value?.getMode() !== 'direct_select') {
            handleMapClick(e)
        }
    })
}

// 初始化示例图层
const initializeSampleLayers = () => {
    const sampleLayers: LayerConfig[] = [
        {
            id: 'vector-base',
            name: '基础矢量图层',
            type: 'vector',
            url: '/api/layers/vector-base/data',
            visible: true,
            editable: true
        },
        {
            id: 'raster-base',
            name: '栅格底图',
            type: 'raster',
            url: 'https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}.jpg90?access_token=' + mapboxgl.accessToken,
            visible: true,
            editable: false
        }
    ]

    store.setLayers(sampleLayers)

    // 添加栅格图层到地图
    addRasterLayer(sampleLayers[1])
    addVectorLayer(sampleLayers[0], map.value)
}

// 添加栅格图层
const addRasterLayer = (layer: LayerConfig) => {
    if (!map.value || layer.type !== 'raster') return

    map.value.addSource(layer.id, {
        type: 'raster',
        url: layer.url,
        tileSize: 256
    })

    map.value.addLayer({
        id: layer.id,
        type: 'raster',
        source: layer.id,
        paint: {
            'raster-opacity': 0.7
        }
    })
}

// 添加矢量图层
const addVectorLayer = (layer: LayerConfig, map: any) => {
    if (!map || layer.type !== 'vector') return

    // 使用MapboxGL添加矢量图层进行显示
    const processedFeatures = handleFeatureCollection(cloneDeep(buildlineData), layer.id)

    map.addSource(layer.id, {
        type: 'geojson',
        data: processedFeatures
    })

    map.addLayer({
        id: layer.id + '-fill',
        type: 'fill',
        source: layer.id,
        paint: {
            'fill-color': '#fbb03b',
            'fill-opacity': 0.1
        }
    })

    map.addLayer({
        id: layer.id + '-stroke',
        type: 'line',
        source: layer.id,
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

// 处理要素变化
const handleFeatureChange = async (operation: EditOperation) => {
    console.log('要素变化:')
    // 检查是否是撤销/恢复操作，不记录历史
    if (!operation.isUndoRedo) {
        historyStore.addOperation(operation)
    }

    // 只更新editFeatures状态，不自动保存到服务器
    await updateEditFeaturesState(operation)
}

// 递归处理单个操作
const processSingleOperation = (operation: EditOperation, features: any[]): any[] => {
    let updatedFeatures = [...features]

    switch (operation.type) {
        case 'create':
            // 添加新要素
            updatedFeatures.push(operation.after)
            break
        case 'update':
            // 更新现有要素
            const updateIndex = updatedFeatures.findIndex(f => f.id === operation.featureId)
            if (updateIndex !== -1) {
                updatedFeatures[updateIndex] = operation.after
            }
            break
        case 'delete':
            // 删除要素
            updatedFeatures = updatedFeatures.filter(f => f.id !== operation.featureId)
            break
        case 'batch_update':
            // 递归处理批量操作中的子操作
            if (operation.operations && operation.operations.length > 0) {
                operation.operations.forEach(subOperation => {
                    updatedFeatures = processSingleOperation(subOperation, updatedFeatures)
                })
            }
            break
    }

    return updatedFeatures
}

// 更新editFeatures状态
const updateEditFeaturesState = async (operation: EditOperation) => {
    const activeLayer = store.layers.find((l: LayerConfig) => l.id === store.activeLayer)
    if (!activeLayer) return

    const currentEditFeatures = store.editFeatures[activeLayer.id]

    // 递归处理操作
    const updatedFeatures = processSingleOperation(operation, currentEditFeatures.features)

    // 更新store中的editFeatures
    store.updateEditFeatures(activeLayer.id, updatedFeatures)

    console.log('更新editFeatures状态:', activeLayer.id, updatedFeatures.length, '个要素')
}



// 处理选中要素变化
const handleSelectionChange = (featureIds: string[]) => {
    console.log('选中要素变化:', featureIds)
    store.setSelectedFeatures(featureIds)
}

// 处理模式变化
const handleModeChange = (mode: string) => {
    store.setEditMode(mode)
}

const currentSelectedLayer = ref<{
    layerId: string,
    source: string,
    featureId: string;
}>();

// 高亮图层要素
const highlightLayerFeature = (e: any) => {
    if (!map.value) return
    map.value.setFeatureState(
        { source: "vector-base", id: "A" },
        { selected: true }
    )
    // 查询点击位置的要素
    const extent: any = [
        [e.point.x - 5, e.point.y - 5],
        [e.point.x + 5, e.point.y + 5]
    ];
    let features = map.value.queryRenderedFeatures(extent) || []

    // 清除上一个选中状态
    if (currentSelectedLayer.value) {
        map.value.setFeatureState(
            { source: currentSelectedLayer.value.source, id: currentSelectedLayer.value.featureId },
            { selected: false }
        )
    }

    // 如果点击到要素
    if (features.length > 0) {
        const f = features[0]
        if (!f.id) {
            f.id = 'A';
        }
        currentSelectedLayer.value = { source: f.source, featureId: f.id, layerId: f.layer.id }

        map.value.setFeatureState(
            { source: f.source, id: f.id },
            { selected: true }
        )

        console.log('选中要素:', f)
    } else {
        // 点击空白处，取消选中
        currentSelectedLayer.value = undefined
    }

    console.log('图层要素高亮完成')
}

// 处理地图点击（高亮显示）
const handleMapClick = (e: any) => {
    if (!map.value || !drawManager.value) return

    // highlightLayerFeature(e)
}

// 监听活动图层变化
watch(() => store.activeLayer, async (newLayerId, oldLayerId) => {
    if (!drawManager.value) return

    const layers = store.layers
    const newLayer = layers.find((l: LayerConfig) => l.id === newLayerId)

    if (newLayer && newLayer.type === 'vector') {
        drawManager.value.setActiveLayer(newLayer)
        // 更新features状态（原始要素）
        await updateFeaturesState(newLayer)
    } else {
        drawManager.value.setActiveLayer(null)
    }
})

const dataService = ref(new RestDataService())

function handleFeatureCollection(featureCollection: GeoJSON.FeatureCollection, layerId: string) {
    // 遍历features，确保每个要素都有ID
    const processedFeatureCollection = {
        ...featureCollection,
        features: featureCollection.features.map((feature, index) => {
            // 如果要素没有ID，则生成一个唯一的ID
            if (!feature.id) {
                return {
                    ...feature,
                    id: `imagex_feature_${layerId}_${index}_${Date.now()}`
                }
            }
            return feature
        })
    }
    return processedFeatureCollection;
}
// 初始化状态标记，确保只初始化一次
let isInitialized = false;

// 更新features状态（原始要素）
const updateFeaturesState = async (layer: LayerConfig) => {
    // 如果已经初始化过，直接返回
    if (isInitialized) return;
    
    // 如果已有缓存结果，直接返回
    if (store.features[layer.id]) {
        isInitialized = true;
        return;
    }
    
    // 设置初始化标记
    isInitialized = true;
    
    try {
        const features = await dataService.value.getVectorData(layer.id);
        
        // 遍历features，确保每个要素都有ID
        const processedFeatures = handleFeatureCollection(features, layer.id);
        
        // 更新store中的features
        store.setFeatures(layer.id, processedFeatures);
        
        // 初始化editFeatures为原始要素的副本
        store.setEditFeatures(layer.id, JSON.parse(JSON.stringify(processedFeatures)));
        
        console.log('更新features状态成功:', layer.id, processedFeatures.features.length, '个要素');
    } catch (error) {
        console.error('更新features状态失败:', error);
        // 初始化失败，重置标记以便重试
        isInitialized = false;
        throw error;
    }
}

// 监听编辑模式变化
watch(() => store.editMode, async (newMode, oldMode) => {
    console.log('编辑模式变化:', newMode, oldMode)
    if (!drawManager.value || newMode === oldMode) return

    const layers = store.layers
    const activeLayer = layers.find((l: LayerConfig) => l.id === store.activeLayer)

    if (!activeLayer || activeLayer.type !== 'vector') return

    // 如果从非编辑模式切换到编辑模式
    if (!oldMode && newMode) {
        // 隐藏MapboxGL图层，显示Draw系统
        if (map.value) {
            // 隐藏MapboxGL矢量图层
            if (map.value.getLayer(activeLayer.id + '-fill')) {
                map.value.setLayoutProperty(activeLayer.id + '-fill', 'visibility', 'none')
            }
            if (map.value.getLayer(activeLayer.id + '-stroke')) {
                map.value.setLayoutProperty(activeLayer.id + '-stroke', 'visibility', 'none')
            }
        }

        // 确保features状态已初始化
        if (!store.features[activeLayer.id]) {
            await updateFeaturesState(activeLayer)
        }

        // 初始化编辑要素：如果editFeatures不存在，则从features复制
        if (!store.editFeatures[activeLayer.id]) {
            const originalFeatures = store.features[activeLayer.id]
            store.setEditFeatures(activeLayer.id, JSON.parse(JSON.stringify(originalFeatures)))
        }

        // 将editFeatures数据加载到Draw系统进行编辑
        await loadVectorDataToDraw(activeLayer)
    }

    // 如果从编辑模式切换到非编辑模式
    if (oldMode && !newMode) {
        // 隐藏Draw系统，显示MapboxGL图层
        if (map.value) {
            // 显示MapboxGL矢量图层
            if (map.value.getLayer(activeLayer.id + '-fill')) {
                map.value.setLayoutProperty(activeLayer.id + '-fill', 'visibility', 'visible')
            }
            if (map.value.getLayer(activeLayer.id + '-stroke')) {
                map.value.setLayoutProperty(activeLayer.id + '-stroke', 'visibility', 'visible')
            }
        }

        // 清空Draw系统
        drawManager.value.clearFeatures()
    }
    // 设置编辑模式
    drawManager.value.setEditMode(newMode)
    hintManager.value?.setCurrentMode(newMode)
})

// 监听拓扑关系保持状态变化
watch(() => store.maintainTopology, (maintain) => {
    if (drawManager.value) {
        drawManager.value.setMaintainTopology(maintain)
    }
})

// 加载矢量数据到Draw系统进行编辑
const loadVectorDataToDraw = async (layer: LayerConfig) => {
    try {
        // 从 editFeatures 获取数据
        const editFeatures = store.editFeatures[layer.id] || { type: 'FeatureCollection', features: [] }
        console.log('从 editFeatures 加载数据到Draw系统:', editFeatures.features.length, '个要素')

        if (drawManager.value && editFeatures.features.length > 0) {
            // 将 editFeatures 数据加载到绘制管理器
            drawManager.value.loadFeaturesFromEditFeatures(editFeatures)
        }
    } catch (error) {
        console.error('加载矢量数据到Draw系统失败:', error)
    }
}
// 注册键盘事件处理

useKeyboardShortcuts([
    {
        key: 's',
        ctrl: true,
        preventDefault: true,
        handler: () => {
            console.log('Ctrl+S 快捷键触发');
            save()
        },
    },
    {
        key: 'z',
        ctrl: true,
        handler: () => {
            console.log('Ctrl+Z 快捷键触发');
            undo()
        },
    },
    {
        key: 'z',
        ctrl: true,
        shift: true,
        handler: () => {
            console.log('Ctrl+Shift+Z 快捷键触发');
            redo()
        },
    },
    {
        key: 'y',
        ctrl: true,
        handler: () => {
            console.log('Ctrl+Y 快捷键触发');
            redo()
        },
    },
    {
        key: 'Delete',
        preventDefault: true,
        handler: () => {
            console.log('Delete 快捷键触发');
            // 删除选中的节点或要素
            if (drawManager.value) {
                drawManager.value.deleteSelected()
            }
        },
    },
    {
        key: 'Backspace',
        preventDefault: true,
        handler: () => {
            console.log('Backspace 快捷键触发');
            // 删除选中的节点或要素（兼容Mac的Delete键）
            if (drawManager.value) {
                drawManager.value.deleteSelected()
            }
        },
    }
]);
onMounted(() => {
    initializeMap();
})

onUnmounted(() => {
    if (hintManager.value) {
        hintManager.value.destroy()
    }
    if (drawManager.value) {
        drawManager.value.destroy()
    }
    if (map.value) {
        map.value.remove()
    }
})
</script>

<style scoped>
.map-editor {
    width: 100%;
    height: 100vh;
    position: relative;
}

.map-container {
    width: 100%;
    height: 100%;
}

.save-controls {
    position: absolute;
    top: 80px;
    right: 20px;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
}

.save-button {
    background: #4CAF50;
    color: white;
    border: none;
    padding: 10px 16px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
    transition: all 0.2s ease;
}

.save-button:hover {
    background: #45a049;
    transform: translateY(-1px);
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.3);
}

.save-button:active {
    transform: translateY(0);
}

.save-status {
    padding: 8px 12px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
    animation: fadeIn 0.3s ease;
}

.save-status.success {
    background: #d4edda;
    color: #155724;
    border: 1px solid #c3e6cb;
}

.save-status.error {
    background: #f8d7da;
    color: #721c24;
    border: 1px solid #f5c6cb;
}

.save-status.info {
    background: #d1ecf1;
    color: #0c5460;
    border: 1px solid #bee5eb;
}

@keyframes fadeIn {
    from {
        opacity: 0;
        transform: translateY(-10px);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
}

/* Trim模式提示框样式 */
.trim-mode-popup .mapboxgl-popup-content {
    padding: 0;
    background: transparent;
    box-shadow: none;
}

.trim-mode-popup .mapboxgl-popup-tip {
    display: none;
}

/* Trim模式提示框样式 */
.trim-mode-popup .mapboxgl-popup-content {
    padding: 0;
    background: transparent;
    box-shadow: none;
}

.trim-mode-popup .mapboxgl-popup-tip {
    display: none;
}
</style>