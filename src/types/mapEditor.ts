export interface LayerConfig {
  id: string
  name: string
  type: 'vector' | 'raster'
  url: string
  visible: boolean
  editable: boolean
  data?: GeoJSON.FeatureCollection
  sourceId?: string
  layerId?: string
}

export interface EditOperation {
  type: 'create' | 'update' | 'delete' | 'batch_update'
  layerId: string
  featureId: string | number
  before?: GeoJSON.Feature
  after?: GeoJSON.Feature
  timestamp: number
  isUndoRedo?: boolean
  operations?: EditOperation[] // 用于批量操作，包含多个子操作
}

export interface MapEditorState {
  layers: LayerConfig[]
  activeLayer: string | null
  editMode: 'point' | 'line' | 'polygon' | 'select' | 'direct_select'
  history: EditOperation[]
  historyIndex: number
  selectedFeatures: string[] // 选中的要素ID数组
  maintainTopology: boolean // 是否保持拓扑关系
}

export interface DataService {
  getVectorData(layerId: string): Promise<GeoJSON.FeatureCollection>
  saveVectorData(layerId: string, data: GeoJSON.FeatureCollection): Promise<void>
  updateFeature(layerId: string, feature: GeoJSON.Feature): Promise<void>
}