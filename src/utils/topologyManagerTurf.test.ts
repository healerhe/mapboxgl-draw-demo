import { TopologyManagerTurf, TopologyRelation } from './topologyManagerTurf'

// 测试数据 - 两个相交的多边形
const testFeatures: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      id: 'polygon1',
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [0, 0], [10, 0], [10, 10], [0, 10], [0, 0]
        ]]
      },
      properties: { name: 'Polygon 1' }
    },
    {
      id: 'polygon2',
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [5, 5], [15, 5], [15, 15], [5, 15], [5, 5]
        ]]
      },
      properties: { name: 'Polygon 2' }
    }
  ]
}

// 测试数据 - 两个不相交的多边形
const disjointFeatures: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      id: 'polygon3',
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [0, 0], [5, 0], [5, 5], [0, 5], [0, 0]
        ]]
      },
      properties: { name: 'Polygon 3' }
    },
    {
      id: 'polygon4',
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [10, 10], [15, 10], [15, 15], [10, 15], [10, 10]
        ]]
      },
      properties: { name: 'Polygon 4' }
    }
  ]
}

// 测试函数
export function testTopologyManagerTurf() {
  console.log('=== 开始测试 Turf.js 拓扑管理器 ===')
  
  // 测试1: 基本功能
  console.log('\n1. 测试基本功能')
  const manager = new TopologyManagerTurf({
    tolerance: 1e-6,
    enableLineIntersect: true,
    enablePointProximity: true
  })
  
  // 加载要素
  manager.loadFeatures(testFeatures)
  console.log('要素数量:', manager.getFeatureCount())
  console.log('拓扑关系数量:', manager.getRelationCount())
  
  // 获取拓扑关系
  const relations = manager.getTopologyRelations()
  relations.forEach(relation => {
    console.log(`关系: ${relation.featureId1} <-> ${relation.featureId2}: ${relation.relation}`)
  })
  
  // 测试2: 同步拓扑
  console.log('\n2. 测试拓扑同步')
  const updatedFeature = {
    id: 'polygon1',
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [0, 0], [12, 0], [12, 12], [0, 12], [0, 0]
      ]]
    },
    properties: { name: 'Updated Polygon 1' }
  }
  
  const syncResult = manager.syncTopology([updatedFeature])
  console.log('同步结果 - 更新的要素数量:', syncResult.updatedFeatures.length)
  console.log('同步结果 - 拓扑错误数量:', syncResult.topologyErrors.length)
  
  // 测试3: 不相交要素
  console.log('\n3. 测试不相交要素')
  const manager2 = new TopologyManagerTurf()
  manager2.loadFeatures(disjointFeatures)
  
  const disjointRelations = manager2.getTopologyRelations()
  disjointRelations.forEach(relation => {
    console.log(`关系: ${relation.featureId1} <-> ${relation.featureId2}: ${relation.relation}`)
  })
  
  // 测试4: 添加和删除要素
  console.log('\n4. 测试添加和删除要素')
  const newFeature = {
    id: 'polygon5',
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [2, 2], [7, 2], [7, 7], [2, 7], [2, 2]
      ]]
    },
    properties: { name: 'New Polygon' }
  }
  
  manager.addFeature(newFeature)
  console.log('添加要素后要素数量:', manager.getFeatureCount())
  
  const deletedFeatures = manager.deleteFeatureWithTopology('polygon5')
  console.log('删除要素后要素数量:', manager.getFeatureCount())
  console.log('受影响的要素数量:', deletedFeatures.length)
  
  console.log('\n=== 测试完成 ===')
}

// 运行测试
if (typeof window !== 'undefined') {
  // 在浏览器环境中运行测试
  window.testTopologyManagerTurf = testTopologyManagerTurf
} else {
  // 在Node.js环境中运行测试
  testTopologyManagerTurf()
}