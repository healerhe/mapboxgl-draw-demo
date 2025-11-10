import { DrawManager } from './drawManager'
import { TopologyOptions, TopologyRuleType } from './topologyManager'

// 拓扑编辑集成使用示例
export class TopologyIntegrationExample {
  private drawManager: DrawManager

  constructor(drawManager: DrawManager) {
    this.drawManager = drawManager
  }

  // 示例1：启用ArcGIS Pro风格的拓扑编辑
  enableArcGISProTopology() {
    const options: TopologyOptions = {
      tolerance: 1e-12,
      enableSharedEdges: true,
      enableSnapToGrid: true,
      gridSize: 0.0001,
      enableTopologyRules: true,
      rules: [
        { type: TopologyRuleType.MUST_NOT_OVERLAP, tolerance: 1e-12 },
        { type: TopologyRuleType.MUST_NOT_HAVE_GAPS, tolerance: 1e-12 },
        { type: TopologyRuleType.MUST_BE_COVERED_BY, tolerance: 1e-12 }
      ],
      clusterTolerance: 0.00001,
      enableAutoRepair: true,
      preserveShape: true
    }

    this.drawManager.setTopologyOptions(options)
    this.drawManager.setMaintainTopology(true)

    console.log('ArcGIS Pro风格拓扑编辑已启用')
  }

  // 示例2：验证拓扑关系
  validateAndFixTopology() {
    // 验证拓扑关系
    const validation = this.drawManager.validateTopology()
    
    if (!validation.isValid) {
      console.warn('发现拓扑错误:', validation.errors)
      
      // 自动修复拓扑错误
      const fixedFeatures = this.drawManager.fixTopologyErrors()
      console.log('已修复拓扑错误，修复了', fixedFeatures.length, '个要素')
    } else {
      console.log('拓扑关系验证通过')
    }

    return validation
  }

  // 示例3：获取拓扑关系信息
  getTopologyInfo() {
    const topologyGraph = this.drawManager.getTopologyGraph()
    const nodeIndex = this.drawManager.getNodeIndex()
    const options = this.drawManager.getTopologyOptions()

    console.log('拓扑关系图:', topologyGraph)
    console.log('节点索引:', nodeIndex)
    console.log('拓扑选项:', options)

    return {
      topologyGraph,
      nodeIndex,
      options
    }
  }

  // 示例4：演示共享边界编辑
  demonstrateSharedEdgeEditing() {
    // 创建两个相邻的多边形
    const feature1 = {
      type: 'Feature',
      id: 'polygon1',
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [116.3974, 39.9093],
          [116.4074, 39.9093],
          [116.4074, 39.9193],
          [116.3974, 39.9193],
          [116.3974, 39.9093]
        ]]
      },
      properties: { name: '地块1' }
    }

    const feature2 = {
      type: 'Feature',
      id: 'polygon2',
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [116.4074, 39.9093], // 共享边界点
          [116.4174, 39.9093],
          [116.4174, 39.9193],
          [116.4074, 39.9193],
          [116.4074, 39.9093]
        ]]
      },
      properties: { name: '地块2' }
    }

    // 添加要素到Draw系统
    this.drawManager.addFeatures({
      type: 'FeatureCollection',
      features: [feature1, feature2]
    })

    console.log('已创建两个相邻的多边形，它们共享边界')
  }

  // 示例5：拓扑编辑场景演示
  demonstrateTopologyEditing() {
    // 场景1：移动要素时保持共享边界
    console.log('场景1：移动要素时保持共享边界')
    
    // 场景2：缩放要素时保持拓扑关系
    console.log('场景2：缩放要素时保持拓扑关系')
    
    // 场景3：重塑边界时更新关联要素
    console.log('场景3：重塑边界时更新关联要素')
  }

  // 示例6：拓扑规则管理
  manageTopologyRules() {
    // 添加新的拓扑规则
    const currentOptions = this.drawManager.getTopologyOptions()
    
    const newRules = [
      ...currentOptions.rules,
      { type: TopologyRuleType.MUST_BE_INSIDE, tolerance: 1e-12 }
    ]

    this.drawManager.setTopologyOptions({
      rules: newRules
    })

    console.log('已添加新的拓扑规则')
  }

  // 示例7：拓扑错误处理
  handleTopologyErrors() {
    const validation = this.validateAndFixTopology()
    
    if (!validation.isValid) {
      // 可以在这里添加用户交互逻辑
      // 例如：显示错误对话框，让用户选择修复方式
      
      const userChoice = confirm(`发现${validation.errors.length}个拓扑错误，是否自动修复？`)
      
      if (userChoice) {
        this.drawManager.fixTopologyErrors()
      }
    }
  }
}

// 在Vue组件中使用拓扑编辑的示例
export function useTopologyInVue(drawManager: DrawManager) {
  const topologyExample = new TopologyIntegrationExample(drawManager)

  // 在组件挂载时启用拓扑编辑
  const enableTopologyEditing = () => {
    topologyExample.enableArcGISProTopology()
  }

  // 在编辑操作后验证拓扑
  const validateAfterEdit = () => {
    topologyExample.validateAndFixTopology()
  }

  // 获取拓扑信息用于显示
  const getTopologyInfo = () => {
    return topologyExample.getTopologyInfo()
  }

  return {
    enableTopologyEditing,
    validateAfterEdit,
    getTopologyInfo,
    topologyExample
  }
}

// 在MapEditor组件中的使用示例
/*
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { DrawManager } from '@/utils/drawManager'
import { useTopologyInVue } from '@/utils/topologyIntegration.example'

const drawManager = ref<DrawManager | null>(null)

onMounted(() => {
  if (drawManager.value) {
    const { enableTopologyEditing, validateAfterEdit } = useTopologyInVue(drawManager.value)
    
    // 启用拓扑编辑
    enableTopologyEditing()
    
    // 在编辑操作后自动验证拓扑
    // 可以在handleFeatureChange回调中调用validateAfterEdit()
  }
})
</script>
*/