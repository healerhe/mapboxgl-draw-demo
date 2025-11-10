import MapboxDraw from '@mapbox/mapbox-gl-draw'
import type { LayerConfig, EditOperation } from '@/types/mapEditor'
import { TrimModeManager } from './TrimModeManager'
import { debounce, cloneDeep } from 'lodash-es'
import { DrawStyles, getThemeByLayer } from './style'
import { TopologyManager } from './topologyManager'

export interface DrawManagerOptions {
  onFeatureChange: (operation: EditOperation) => void,
  onSelectionChange: (featureIds: string[]) => void,
  onModeChange: (mode: string) => void,
  onMapCkick: (e: any) => void
}

export class DrawManager {
  private map: any
  private draw: any
  private activeLayer: LayerConfig | null = null
  private trimModeManager: TrimModeManager | null = null
  private options: DrawManagerOptions;
  private topologyManager: TopologyManager
  private maintainTopology: boolean = true
  // 存储要素的之前状态，用于undo/redo操作
  private previousFeatures: GeoJSON.Feature[] = []

  constructor(
    map: any,
    options: DrawManagerOptions
  ) {
    this.map = map
    this.options = options;
    this.handleSelectionChange = this.handleSelectionChange.bind(this)
    this.handleCreate = this.handleCreate.bind(this)
    this.handleUpdate = debounce(this.handleUpdate.bind(this), 10)
    this.handleDelete = this.handleDelete.bind(this)
    this.handleDrawModeChange = this.handleDrawModeChange.bind(this)
    this.handleMapClick = debounce(this.handleMapClick.bind(this), 10)
    this.handleFeatureChange = this.handleFeatureChange.bind(this)


    // 先创建 TrimModeManager 来注册自定义模式
    this.trimModeManager = new TrimModeManager(this.map, null, {
      onTirm: this.handleTirm.bind(this)
    })
    // 然后初始化 Draw
    this.initializeDraw()
    // 设置 TrimModeManager 的 draw 实例
    this.trimModeManager.setDraw(this.draw)
    // 初始化拓扑管理器
    this.topologyManager = new TopologyManager(this.draw, {
      tolerance: 1e-6
    })
  }

  private initializeDraw(): void {
    this.draw = new MapboxDraw({
      displayControlsDefault: false,
      keybindings: false,
      userProperties: {
        active: 'false'
      },
      styles: DrawStyles
    })

    this.map.addControl(this.draw)

    this.addEvent();
  }

  private addEvent(): void {
    // 监听绘制事件
    this.map.on('draw.selectionchange', this.handleSelectionChange)
    this.map.on('draw.create', this.handleCreate)
    this.map.on('draw.update', this.handleUpdate)
    this.map.on('draw.delete', this.handleDelete)
    this.map.on('draw.modechange', this.handleDrawModeChange)


    // 监听鼠标事件（用于折线中点添加节点）
    this.map.on('click', this.handleMapClick)
    this.trimModeManager?.addEvent();
  }

  /**
   * @describe 移除事件
   */
  private removeEvent(): void {
    // 移除绘制事件
    this.map.off('draw.selectionchange', this.handleSelectionChange)
    this.map.off('draw.create', this.handleCreate)
    this.map.off('draw.update', this.handleUpdate)
    this.map.off('draw.delete', this.handleDelete)
    this.map.off('draw.modechange', this.handleDrawModeChange);

    // 移除鼠标事件（用于折线中点添加节点）
    this.map.off('click', this.handleMapClick)

    this.trimModeManager?.removeEvent();
  }

  setActiveLayer(layer: LayerConfig | null): void {
    this.activeLayer = layer
    this.trimModeManager?.setActiveLayer(layer)
    this.setEditMode('simple_select')
  }

  // 从 editFeatures 加载数据到 Draw 系统
  loadFeaturesFromEditFeatures(editFeatures: GeoJSON.FeatureCollection): void {
    if (!this.draw) return

    // 清空当前所有要素
    this.draw.deleteAll()

    // 添加 editFeatures 中的要素
    if (editFeatures && editFeatures.features.length > 0) {
      let features = editFeatures.features;
      features.forEach(feature => {
        this.draw.add(feature)
      })
      this.previousFeatures = cloneDeep(features);
      if (this.maintainTopology) {
        this.topologyManager.buildTopoIndex(this.getAllFeatures())
      }
      console.log('从 editFeatures 加载数据到 Draw 系统:', editFeatures.features.length, '个要素')
    }
  }

  // 获取当前 Draw 系统中的所有要素
  getCurrentFeatures(): GeoJSON.FeatureCollection {
    if (!this.draw) {
      return { type: 'FeatureCollection', features: [] }
    }

    return this.draw.getAll()
  }

  getPreviousFeature(id: GeoJSON.Feature['id']): GeoJSON.Feature | undefined {
    return this.previousFeatures.find(f => f.id === id);
  }

  setEditMode(mode: string): void {
    if (!this.activeLayer) return
    // 检查当前模式是否已经是目标模式，避免不必要的切换
    const currentMode = this.draw.getMode()
    if (currentMode === mode) {
      console.log('当前已经是目标模式，跳过切换:', mode)
      return
    }
    const selectedIds = this.draw.getSelectedIds();

    switch (mode) {
      case 'select':
        this.updateDrawMode('simple_select')
        break
      case 'direct_select':
        // 只有在有选中要素时才能进入direct_select模式
        if (selectedIds?.length) {
          const featureId = selectedIds[0];
          this.updateDrawMode('direct_select', { featureId })
        } else {
          console.warn('请先选择一个要素再进入编辑节点模式')
          // 如果没有选中要素，保持当前模式
          this.updateDrawMode('simple_select')
        }
        break
      case 'trim_polygon':
      case 'trim_line':
      case 'trim_passing_mode_line_string':
        if (this.trimModeManager) {
          this.trimModeManager.setTrimMode(mode as any)
        }
        this.map.getCanvas().style.cursor = 'crosshair'
        this.updateDrawMode(mode, { featureId: selectedIds[0] })
        break
      default:
        this.updateDrawMode('simple_select')
    }
  }

  private updateDrawMode(mode: string, options?: any): void {
    if (this.draw.getMode() !== mode) {
      this.draw.changeMode(mode, options);
    }
  }

  // 设置是否保持拓扑关系
  setMaintainTopology(maintain: boolean): void {
    this.maintainTopology = maintain
  }

  private handleFeatureChange(operations: EditOperation[]) {
    // 如果存在批量操作，触发批量更新事件
    if (operations.length === 0) return;
    if (operations.length > 1) {
      const batchOperation: EditOperation = {
        type: 'batch_update',
        layerId: this.activeLayer!.id,
        featureId: operations.map(op => op.featureId).join(','),
        operations: operations,
        timestamp: Date.now()
      }
      this.options.onFeatureChange?.(batchOperation)
    } else {
      this.options.onFeatureChange?.(operations[0])
    }
    this.previousFeatures = cloneDeep(this.getCurrentFeatures().features);
  }

  private handleTirm(e: any) {
    const trimmedFeature = e.trimedFeature;
    if (e.error) {
      this.setEditMode('simple_select');
      return;
    }
    // 触发要素变化事件
    const operation: EditOperation = {
      type: 'update',
      layerId: this.activeLayer!.id,
      featureId: trimmedFeature.id,
      after: trimmedFeature,
      before: this.getPreviousFeature(trimmedFeature.id),
      timestamp: Date.now()
    }
    this.handleFeatureChange?.([operation])
  }
  /***
   * @describe 同步拓扑关系
   */
  private syncTopology(e: any) {
    const operations: EditOperation[] = [];

    // 步骤1: 如果启用拓扑关系保持，同步拓扑关系
    if (this.maintainTopology) {
      const topologyResult = this.topologyManager.syncTopology(e.features);

      // 步骤2: 如果有拓扑更新，批量更新Draw系统中的要素
      if (topologyResult.updatedFeatures.length > 0) {
        const topologyOperations = this.updateFeaturesInBatch(
          topologyResult.updatedFeatures.map(updatedFeature => ({
            featureId: updatedFeature.id!,
            updatedFeature
          }))
        );
        operations.push(...topologyOperations);
      }
    }
    return operations;

  }
  private handleCreate(e: any): void {
    if (!this.activeLayer) return

    const operations: EditOperation[] = [];

    // 处理新创建的要素
    e.features.forEach((feature: any) => {
      const operation: EditOperation = {
        type: 'create',
        layerId: this.activeLayer!.id,
        featureId: feature.id,
        after: feature,
        timestamp: Date.now()
      }
      operations.push(operation);
    })

    // 触发要素变化回调
    if (operations.length > 0) {
      this.handleFeatureChange?.(operations);
    }
  }

  private handleUpdate(e: any): void {
    if (!this.activeLayer) return

    console.log('handleUpdate', e);
    const operations: EditOperation[] = [];

    // 步骤4: 处理直接更新的要素
    e.features.forEach((feature: any) => {
      const currentFeature = this.getPreviousFeature(feature.id);
      if (!currentFeature) {
        return;
      }
      const operation: EditOperation = {
        type: 'update',
        layerId: this.activeLayer!.id,
        featureId: feature.id,
        after: feature,
        before: currentFeature,
        timestamp: Date.now()
      }
      operations.push(operation);
    });

    operations.push(...this.syncTopology(e))

    // 步骤5: 触发要素变化回调
    if (operations.length > 0) {
      this.handleFeatureChange?.(operations);
    }
  }

  private handleDelete(e: any): void {
    if (!this.activeLayer) return
    console.log('handleDelete', e)
    const operations: EditOperation[] = []

    // 步骤3: 处理删除的要素
    e.features.forEach((feature: any) => {
      const operation: EditOperation = {
        type: 'delete',
        layerId: this.activeLayer!.id,
        featureId: feature.id,
        before: feature,
        timestamp: Date.now()
      }
      operations.push(operation)
    })

    // 步骤4: 触发要素变化回调
    if (operations.length > 0) {
      this.handleFeatureChange?.(operations);
    }
  }

  // 处理选中状态变化
  private handleSelectionChange(e: any): void {
    const selectedFeatures = e.features || []
    const featureIds = selectedFeatures.map((f: any) => f.id)

    // 设置光标样式：如果有选中要素，显示move光标；否则显示默认光标
    if (selectedFeatures.length > 0) {
      // 设置修边模式光标样式为白色加号
      if (this.draw.getMode() === 'trim_line' || this.draw.getMode() === 'trim_polygon' || this.draw.getMode() === 'trim_passing_mode_line_string') {
        // this.map.getCanvas().style.cursor = 'url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'20\' height=\'20\'><line x1=\'10\' y1=\'0\' x2=\'10\' y2=\'20\' stroke=\'white\' stroke-width=\'2\'/><line x1=\'0\' y1=\'10\' x2=\'20\' y2=\'10\' stroke=\'white\' stroke-width=\'2\'/></svg>"), auto';
        this.map.getCanvas().style.cursor = 'crosshair'
      } else {
        this.map.getCanvas().style.cursor = 'move'
      }

    } else {
      this.map.getCanvas().style.cursor = ''
      // 如果没有选中要素，且当前模式是direct_select，才切换回simple_select模式
      // 避免干扰Mapbox Draw的自动模式切换
      if (this.draw.getMode() === 'direct_select') {
        this.setEditMode('simple_select')
      }
    }

    console.log('选中要素变化:', featureIds)
    this.options.onSelectionChange?.(featureIds)
  }

  private handleDrawModeChange(e: any): void {
    if (!this.draw) return;
    this.options.onModeChange?.(this.draw.getMode())
  }

  // 处理地图点击事件（检查是否点击到节点）
  private handleMapClick(e: any): void {
    this.options.onMapCkick(e);
  }

  // 在Draw系统中更新要素 - 批量更新要素
  updateFeaturesInBatch(featureUpdates: Array<{ featureId: string | number, updatedFeature: any }>): EditOperation[] {
    if (!featureUpdates.length) return []

    // 设置程序化更新标志，避免循环触发拓扑关系
    this.topologyManager.setProgrammaticUpdate(true)

    const operations: EditOperation[] = []
    const layerId = this.activeLayer?.id || 'current'

    // 收集所有要删除的要素ID和要添加的新要素
    for (const featureUpdate of featureUpdates) {
      const { featureId, updatedFeature } = featureUpdate;
      const currentFeature = this.getPreviousFeature(featureId)
      if (!currentFeature) {
        continue;
      }
      // // 批量删除要素
      // this.draw.delete(featureId)
      // // 批量添加要素
      // this.draw.add(updatedFeature)
      // 记录操作信息
      const operation: EditOperation = {
        type: 'update',
        layerId: layerId,
        featureId: featureId,
        before: currentFeature,
        after: updatedFeature,
        timestamp: Date.now()
      }
      operations.push(operation)
    }

    // 重置程序化更新标志
    this.topologyManager.setProgrammaticUpdate(false)
    return operations;
  }

  // 撤销操作
  undo(operation?: EditOperation): void {
    if (!operation) return

    console.log('执行撤销操作:', operation.type, operation.featureId);

    // 直接使用 Mapbox Draw 的方法来更新要素，避免状态丢失
    switch (operation.type) {
      case 'create':
        // 撤销创建 = 删除要素
        this.draw.delete(operation.featureId);
        break;
      case 'delete':
        // 撤销删除 = 重新创建要素
        if (operation.before) {
          this.draw.add(operation.before);
        }
        break;
      case 'update':
        // 撤销更新 = 恢复到之前的状态
        if (operation.before) {
          // 先删除当前要素
          this.draw.delete(operation.featureId);
          // 再添加旧版本要素
          this.draw.add(operation.before);
        }
        break;
      case 'batch_update':
        // 批量操作的撤销
        if (operation.operations) {
          operation.operations.forEach(op => {
            this.undo(op);
          });
        }
        break;
    }

    let undoOperation: EditOperation;
    if (operation.type === 'batch_update' && operation.operations) {
      // 触发批量撤销回调
      undoOperation = {
        type: 'batch_update',
        layerId: operation.layerId,
        featureId: operation.featureId,
        operations: operation.operations.map(op => ({
          ...op,
          after: op.before,
          before: op.after
        })),
        timestamp: Date.now(),
        isUndoRedo: true
      }
    } else {
      undoOperation = {
        type: operation.type === 'create' ? 'delete' :
          operation.type === 'delete' ? 'create' : 'update',
        layerId: operation.layerId,
        featureId: operation.featureId,
        after: operation.before,
        before: operation.after,
        timestamp: Date.now(),
        isUndoRedo: true
      }
    }

    console.log('撤销操作完成，触发回调');
    // 触发要素变化回调，更新editFeatures状态
    this.handleFeatureChange?.([undoOperation])
    if (this.maintainTopology) {
      this.topologyManager.buildTopoIndex(this.getAllFeatures())
    }
  }

  // 恢复操作
  redo(operation?: EditOperation): void {
    if (!operation) return

    console.log('执行恢复操作:', operation.type, operation.featureId);

    // 直接使用 Mapbox Draw 的方法来更新要素，避免状态丢失
    switch (operation.type) {
      case 'create':
        // 恢复创建 = 重新创建要素
        if (operation.after) {
          this.draw.add(operation.after);
        }
        break;
      case 'delete':
        // 恢复删除 = 删除要素
        this.draw.delete(operation.featureId);
        break;
      case 'update':
        // 恢复更新 = 应用新的状态
        if (operation.after) {
          // 先删除当前要素
          this.draw.delete(operation.featureId);
          // 再添加新版本要素
          this.draw.add(operation.after);
        }
        break;
      case 'batch_update':
        // 批量操作的恢复
        if (operation.operations) {
          operation.operations.forEach(op => {
            this.redo(op);
          });
        }
        break;
    }

    let redoOperation: EditOperation;
    if (operation.type === 'batch_update' && operation.operations) {
      // 触发批量恢复回调
      redoOperation = {
        type: 'batch_update',
        layerId: operation.layerId,
        featureId: operation.featureId,
        operations: operation.operations,
        timestamp: Date.now(),
        isUndoRedo: true
      }
    } else {
      redoOperation = {
        type: operation.type,
        layerId: operation.layerId,
        featureId: operation.featureId,
        after: operation.after,
        before: operation.before,
        timestamp: Date.now(),
        isUndoRedo: true
      }
    }

    console.log('恢复操作完成，触发回调');
    this.handleFeatureChange?.([redoOperation])
    if (this.maintainTopology) {
      this.topologyManager.buildTopoIndex(this.getAllFeatures())
    }
  }

  // 获取所有要素
  getAllFeatures(): any[] {
    return this.draw.getAll().features
  }

  getSelectedFeatures(): any[] {
    return this.draw.getSelected().features
  }

  getSelectedFeatureIds(): string[] {
    return this.draw.getSelectedIds();
  }

  selectFeature(featureId: string): void {
    this.draw.changeMode('simple_select')
    this.draw.set({ type: 'FeatureCollection', features: [this.draw.get(featureId)] })
  }

  clearSelection(): void {
    this.draw.changeMode('simple_select')
    this.draw.set({ type: 'FeatureCollection', features: [] })
  }

  addFeatures(featureCollection: GeoJSON.FeatureCollection): void {
    console.log('添加要素到Draw系统:', featureCollection)
    try {
      this.draw.add(featureCollection)
      console.log('Draw系统当前要素:', this.draw.getAll())
    } catch (error) {
      console.error('添加要素失败:', error)
    }
  }

  // 清空Draw系统中的所有要素
  clearFeatures(): void {
    try {
      const allFeatures = this.draw.getAll()
      allFeatures.features.forEach((feature: any) => {
        this.draw.delete(feature.id)
      })

      // 清空拓扑管理器
      this.topologyManager.clear()

      console.log('Draw系统要素已清空')
    } catch (error) {
      console.error('清空要素失败:', error)
    }
  }

  deleteFeature(featureId: string): void {
    this.draw.delete(featureId)
  }

  deleteSelected(): void {
    // 直接使用 Mapbox Draw 的内置 trash() 方法
    // 删除操作会触发 draw.delete 事件，然后在 handleDelete 中处理
    // 拓扑关系会在后续的更新操作中统一处理
    this.draw.trash();
    this.setEditMode('simple_select')
  }

  destroy(): void {
    if (this.draw) {
      this.removeEvent();
      this.map.removeControl(this.draw)
      this.draw = null;
    }
  }

  // 获取当前绘制模式
  getMode(): string {
    return this.draw.getMode()
  }

  setSelected(featureId: any) {
    this.draw.setSelected(featureId)
  }

  // 刷新地图显示
  private refreshMapDisplay(): void {
    if (this.map && this.draw) {
      try {
        // 强制重绘地图
        if (this.map.triggerRepaint) {
          this.map.triggerRepaint()
        }

        // 强制重绘Draw控件
        if (this.draw._container && this.draw._container.style) {
          // 触发重绘事件
          this.map.fire('draw.render')
        }

        console.log('地图显示已刷新')
      } catch (error) {
        console.warn('地图刷新失败:', error)
      }
    }
  }
}