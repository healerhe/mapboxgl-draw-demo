import { TopologyManagerTopoJSON, TopoJSONTopologyOptions } from './topologyManagerTopoJSON'

// 测试TopoJSON拓扑编辑功能
export function testTopologyTopoJSON() {
  console.log('开始测试TopoJSON拓扑编辑功能...')

  // 拓扑选项
  const options: TopoJSONTopologyOptions = {
    tolerance: 1e-12,
    enableSharedEdges: true,
    enableSnapToGrid: true,
    gridSize: 0.0001,
    clusterTolerance: 0.00001,
    enableAutoRepair: true,
    preserveShape: true
  }
  
  const topologyManager = new TopologyManagerTopoJSON(options)
  
  // 创建测试要素 - 两个共享边界的多边形
  const feature1: GeoJSON.Feature = {
    type: 'Feature',
    id: 'feature1',
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0]
      ]]
    },
    properties: {}
  }

  const feature2: GeoJSON.Feature = {
    type: 'Feature',
    id: 'feature2',
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [1, 0],
        [2, 0],
        [2, 1],
        [1, 1],
        [1, 0]
      ]]
    },
    properties: {}
  }

  // 设置要素集合
  const allFeatures = [feature1, feature2]
  topologyManager.setGetAllFeaturesCallback(() => allFeatures)
  topologyManager.setFeatures(allFeatures)
  
  console.log('初始要素设置完成')

  // 测试移动编辑
  const movedFeature1: GeoJSON.Feature = {
    ...feature1,
    geometry: {
      ...feature1.geometry,
      coordinates: [[
        [0.5, 0.5],
        [1.5, 0.5],
        [1.5, 1.5],
        [0.5, 1.5],
        [0.5, 0.5]
      ]]
    }
  }

  console.log('执行拓扑编辑...')
  
  // 执行拓扑编辑
  const result = topologyManager.editFeatureWithTopology(movedFeature1, 'move')
  
  console.log('拓扑编辑结果:', {
    updatedFeatures: result.updatedFeatures.length,
    topologyErrors: result.topologyErrors.length,
    sharedEdges: result.sharedEdges.length,
    warnings: result.warnings
  })

  // 检查拓扑关系
  if (result.updatedFeatures.length > 0) {
    console.log('拓扑编辑成功，更新了', result.updatedFeatures.length, '个关联要素')
    result.updatedFeatures.forEach(feature => {
      console.log('更新要素:', feature.id)
    })
  } else {
    console.log('没有检测到需要更新的关联要素')
  }

  // 验证拓扑关系
  const validation = topologyManager.validateTopology()
  console.log('拓扑验证结果:', validation)

  // 获取TopoJSON拓扑对象
  const topology = topologyManager.getTopology()
  console.log('TopoJSON拓扑对象:', topology)

  // 获取要素映射
  const featureMap = topologyManager.getFeatureMap()
  console.log('要素映射:', featureMap.size, '个要素')

  console.log('TopoJSON拓扑编辑测试完成')
  
  return {
    result,
    validation,
    topology,
    featureMap
  }
}

// 导出到全局对象，方便在浏览器控制台测试
if (typeof window !== 'undefined') {
  (window as any).testTopologyTopoJSON = testTopologyTopoJSON
}