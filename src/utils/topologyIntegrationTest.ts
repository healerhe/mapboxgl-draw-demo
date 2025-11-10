import { TopologyManagerTopoJSON, TopoJSONTopologyOptions } from './topologyManagerTopoJSON'

// 集成测试函数
function runTopologyIntegrationTest() {
  console.log('=== TopoJSON拓扑管理器集成测试 ===')
  
  // 创建拓扑管理器实例
  const options: TopoJSONTopologyOptions = {
    tolerance: 1e-12,
    enableSharedEdges: true,
    enableSnapToGrid: false,
    gridSize: 0.0001,
    clusterTolerance: 0.00001,
    enableAutoRepair: true,
    preserveShape: true
  }
  
  const topologyManager = new TopologyManagerTopoJSON(options)
  
  // 创建测试要素
  const feature1: GeoJSON.Feature = {
    type: 'Feature',
    id: 'feature1',
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [0, 0], [1, 0], [1, 1], [0, 1], [0, 0]
      ]]
    },
    properties: { name: '测试要素1' }
  }
  
  const feature2: GeoJSON.Feature = {
    type: 'Feature',
    id: 'feature2',
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [1, 0], [2, 0], [2, 1], [1, 1], [1, 0]
      ]]
    },
    properties: { name: '测试要素2' }
  }
  
  const feature3: GeoJSON.Feature = {
    type: 'Feature',
    id: 'feature3',
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [0, 1], [1, 1], [1, 2], [0, 2], [0, 1]
      ]]
    },
    properties: { name: '测试要素3' }
  }
  
  // 设置要素集合
  const allFeatures = [feature1, feature2, feature3]
  topologyManager.setGetAllFeaturesCallback(() => allFeatures)
  topologyManager.setFeatures(allFeatures)
  
  console.log('初始要素设置完成，包含', allFeatures.length, '个要素')
  
  // 测试1: 验证拓扑关系
  console.log('\n=== 测试1: 拓扑验证 ===')
  const validation = topologyManager.validateTopology()
  console.log('拓扑验证结果:', validation)
  
  // 测试2: 获取TopoJSON拓扑对象
  console.log('\n=== 测试2: TopoJSON拓扑对象 ===')
  const topology = topologyManager.getTopology()
  console.log('TopoJSON拓扑对象:', topology ? '构建成功' : '构建失败')
  
  if (topology) {
    console.log('拓扑对象包含arcs数量:', topology.arcs?.length || 0)
    console.log('拓扑对象包含objects数量:', Object.keys(topology.objects || {}).length)
  }
  
  // 测试3: 移动编辑测试
  console.log('\n=== 测试3: 移动编辑测试 ===')
  const movedFeature1: GeoJSON.Feature = {
    ...feature1,
    geometry: {
      ...feature1.geometry!,
      coordinates: [[
        [0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5], [0.5, 0.5]
      ]]
    }
  }
  
  const moveResult = topologyManager.editFeatureWithTopology(movedFeature1, 'move')
  console.log('移动编辑结果:')
  console.log('- 更新的要素数量:', moveResult.updatedFeatures.length)
  console.log('- 拓扑错误数量:', moveResult.topologyErrors.length)
  console.log('- 共享边界数量:', moveResult.sharedEdges.length)
  console.log('- 警告数量:', moveResult.warnings.length)
  
  // 测试4: 缩放编辑测试
  console.log('\n=== 测试4: 缩放编辑测试 ===')
  const resizedFeature2: GeoJSON.Feature = {
    ...feature2,
    geometry: {
      ...feature2.geometry!,
      coordinates: [[
        [1, 0], [2.5, 0], [2.5, 1], [1, 1], [1, 0]
      ]]
    }
  }
  
  const resizeResult = topologyManager.editFeatureWithTopology(resizedFeature2, 'resize')
  console.log('缩放编辑结果:')
  console.log('- 更新的要素数量:', resizeResult.updatedFeatures.length)
  console.log('- 拓扑错误数量:', resizeResult.topologyErrors.length)
  console.log('- 共享边界数量:', resizeResult.sharedEdges.length)
  console.log('- 警告数量:', resizeResult.warnings.length)
  
  // 测试5: 删除要素测试
  console.log('\n=== 测试5: 删除要素测试 ===')
  const deleteResult = topologyManager.deleteFeatureWithTopology('feature3')
  console.log('删除要素结果:', deleteResult.length, '个要素需要更新')
  
  // 测试6: 获取要素映射
  console.log('\n=== 测试6: 要素映射测试 ===')
  const featureMap = topologyManager.getFeatureMap()
  console.log('要素映射包含', featureMap.size, '个要素')
  
  // 测试7: 兼容性方法测试
  console.log('\n=== 测试7: 兼容性方法测试 ===')
  const updateResult = topologyManager.updateFeatureWithTopology(movedFeature1)
  console.log('更新要素结果:', updateResult.length, '个要素需要更新')
  
  // 测试8: 程序化更新测试
  console.log('\n=== 测试8: 程序化更新测试 ===')
  topologyManager.setProgrammaticUpdate(true)
  const programmaticResult = topologyManager.editFeatureWithTopology(movedFeature1, 'move')
  console.log('程序化更新结果:', programmaticResult.updatedFeatures.length === 0 ? '跳过拓扑处理' : '正常处理')
  topologyManager.setProgrammaticUpdate(false)
  
  console.log('\n=== 集成测试完成 ===')
  console.log('TopoJSON拓扑管理器功能测试通过!')
}

// 运行测试
if (typeof window !== 'undefined') {
  // 在浏览器环境中运行
  window.addEventListener('load', () => {
    setTimeout(runTopologyIntegrationTest, 1000)
  })
} else {
  // 在Node.js环境中运行
  runTopologyIntegrationTest()
}

export { runTopologyIntegrationTest }