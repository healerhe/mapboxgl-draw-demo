import { TopologyManager, TopologyOptions, TopologyRuleType } from './topologyManager'

// 测试拓扑编辑功能
export function testTopology() {
  console.log('开始测试拓扑编辑功能...')
  
  // 创建拓扑管理器
  const options: TopologyOptions = {
    tolerance: 1e-12,
    enableSharedEdges: true,
    enableSnapToGrid: false,
    enableTopologyRules: true,
    clusterTolerance: 0.00001,
    enableAutoRepair: true,
    preserveShape: true
  }
  
  const topologyManager = new TopologyManager(options)
  
  // 创建测试要素 - 两个共享边界的多边形
  const feature1 = {
    id: 'feature1',
    type: 'Feature' as const,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [[
        [116.3974, 39.9093],
        [116.4074, 39.9093],
        [116.4074, 39.9193],
        [116.3974, 39.9193],
        [116.3974, 39.9093]
      ]]
    },
    properties: {}
  }
  
  const feature2 = {
    id: 'feature2',
    type: 'Feature' as const,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [[
        [116.4074, 39.9093],
        [116.4174, 39.9093],
        [116.4174, 39.9193],
        [116.4074, 39.9193],
        [116.4074, 39.9093]
      ]]
    },
    properties: {}
  }
  
  // 设置要素集合
  const allFeatures = [feature1, feature2]
  topologyManager.setGetAllFeaturesCallback(() => allFeatures)
  topologyManager.setFeatures(allFeatures)
  
  console.log('初始要素设置完成')
  
  // 模拟移动第一个要素
  const movedFeature1 = {
    ...feature1,
    geometry: {
      ...feature1.geometry,
      coordinates: [[
        [116.3984, 39.9103],  // 向右移动0.001度，向上移动0.001度
        [116.4084, 39.9103],
        [116.4084, 39.9203],
        [116.3984, 39.9203],
        [116.3984, 39.9103]
      ]]
    }
  }
  
  console.log('开始拓扑编辑测试...')
  
  // 执行拓扑编辑
  const result = topologyManager.editFeatureWithTopology(movedFeature1, 'move')
  
  console.log('拓扑编辑结果:', {
    updatedFeaturesCount: result.updatedFeatures.length,
    topologyErrors: result.topologyErrors.length,
    sharedEdges: result.sharedEdges.length,
    warnings: result.warnings
  })
  
  if (result.updatedFeatures.length > 0) {
    console.log('拓扑编辑成功！关联要素被更新:')
    result.updatedFeatures.forEach(feature => {
      console.log(`- 要素 ${feature.id} 被更新`)
    })
  } else {
    console.log('拓扑编辑失败：没有检测到共享边界或关联要素')
    
    // 调试信息
    console.log('拓扑关系图:', topologyManager.getTopologyGraph())
    console.log('节点索引:', topologyManager.getNodeIndex())
  }
  
  return result
}

// 运行测试
if (typeof window !== 'undefined') {
  // 在浏览器环境中运行测试
  window.testTopology = testTopology
}

export default testTopology