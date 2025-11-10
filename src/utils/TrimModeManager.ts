import MapboxDraw from '@mapbox/mapbox-gl-draw'
import { getTrimedSinglePolygon, getTrimedSingleLineCoords } from './TrimModeUtil'
import type { EditOperation, LayerConfig } from '@/types/mapEditor'
import TrimPolygonMode from './TrimPolygonMode'
import TrimLineMode from './TrimLineMode'
import TrimPassingDrawLineString from './TrimPassingDrawLineString'

export class TrimModeManager {
  private map: any;
  private draw: any
  private activeLayer: LayerConfig | null = null
  private onTirm: ((operation: EditOperation) => void) | null = null
  private activeMode: 'trim_polygon' | 'trim_line' | 'trim_passing_mode_line_string' | null = null

  constructor(map: any, draw: any, options: {
    onTirm: ((operation: EditOperation) => void) | null,
  }) {
    this.map = map
    this.draw = draw
    this.initializeTrimModes()
    this.onTirm = options?.onTirm || null
    this._handleTirm = this._handleTirm.bind(this);
  }

  public setActiveLayer(layer: LayerConfig | null): void {
    this.activeLayer = layer
  }

  public setDraw(draw: any): void {
    this.draw = draw
  }

  public addEvent(): void {
    this.map.on('draw.trim', this._handleTirm);
  }

  public removeEvent(): void {
    this.map.off('draw.trim', this._handleTirm);
  }

  private _handleTirm(e: any): void {
    const trimmedFeature = e.trimedFeature;
    // 将新的面要素添加到Draw系统中
    if (!e.error && trimmedFeature && trimmedFeature.id && this.draw) {
      // 删除原来的要素
      this.draw.delete(trimmedFeature.id);
      // 添加修整后的新要素
      this.draw.add(trimmedFeature);
    }
    this.onTirm?.(e)
  }



  private initializeTrimModes(): void {
    // 注册自定义修边模式
    // this.registerTrimPolygonMode()
    // this.registerTrimLineMode()
    // this.registerTrimPassingModeLineString()
    // 修整面
    MapboxDraw.modes.trim_polygon = TrimPolygonMode
    MapboxDraw.modes.trim_line = TrimLineMode
    MapboxDraw.modes.trim_passing_mode_line_string = TrimPassingDrawLineString
  }

  private registerTrimPolygonMode(): void {
    // 基于简单选择模式创建自定义修边模式
    const SimpleSelectMode = MapboxDraw.modes.simple_select

    MapboxDraw.modes.trim_polygon = {
      ...SimpleSelectMode,

      onSetup: function (options: any) {
        const state = SimpleSelectMode.onSetup.call(this, options)

        // 设置修边模式特定的状态
        state.isDrawing = false
        state.trimLine = null
        state.vertices = []

        // 设置地图光标
        this.map.getCanvas().style.cursor = 'crosshair'

        return state
      },

      onMouseDown: function (state: any, e: any) {
        // 左键开始绘制修边线
        if (e.originalEvent.button === 0 && !state.isDrawing) {
          state.isDrawing = true
          state.vertices = [[e.lngLat.lng, e.lngLat.lat]]

          // 创建修边线要素
          state.trimLine = {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: state.vertices
            },
            properties: { isTrimLine: true }
          }

          // 添加到地图显示
          this.addFeature(state.trimLine)
        }

        return SimpleSelectMode.onMouseDown.call(this, state, e)
      },

      onMouseMove: function (state: any, e: any) {
        if (state.isDrawing && state.trimLine) {
          // 更新修边线的最后一个顶点
          const newVertices = [...state.vertices]
          if (newVertices.length > 1) {
            newVertices[newVertices.length - 1] = [e.lngLat.lng, e.lngLat.lat]
          } else {
            newVertices.push([e.lngLat.lng, e.lngLat.lat])
          }

          state.vertices = newVertices
          state.trimLine.geometry.coordinates = newVertices

          // 更新显示
          this.deleteFeature(state.trimLine.id)
          this.addFeature(state.trimLine)
        }

        return SimpleSelectMode.onMouseMove.call(this, state, e)
      },

      onClick: function (state: any, e: any) {
        if (state.isDrawing) {
          // 左键添加顶点
          if (e.originalEvent.button === 0) {
            state.vertices.push([e.lngLat.lng, e.lngLat.lat])
            state.trimLine.geometry.coordinates = state.vertices

            // 更新显示
            this.deleteFeature(state.trimLine.id)
            this.addFeature(state.trimLine)
          }
        }
      },

      onMouseUp: function (state: any, e: any) {
        // 右键结束绘制并应用修边
        if (e.originalEvent.button === 2 && state.isDrawing && state.trimLine) {
          state.isDrawing = false

          const selectedFeatures = this.getSelected()
          if (selectedFeatures && selectedFeatures.features && selectedFeatures.features.length > 0) {
            const polygon = selectedFeatures.features[0]
            if (polygon && polygon.geometry && polygon.geometry.type === 'Polygon') {
              const trimmedPolygon = getTrimedSinglePolygon(state.trimLine, polygon)

              if (trimmedPolygon) {
                // 删除原多边形，添加修整后的多边形
                if (polygon.id) this.deleteFeature(polygon.id)
                this.addFeature(trimmedPolygon)

                // 触发要素变化事件
                const operation: EditOperation = {
                  type: 'update',
                  layerId: 'current',
                  featureId: polygon.id,
                  after: trimmedPolygon,
                  timestamp: Date.now()
                }
                this.onFeatureChange?.(operation)
              }
            }
          }

          // 清理修边线
          if (state.trimLine && state.trimLine.id) this.deleteFeature(state.trimLine.id)
          state.trimLine = null
          state.vertices = []

          // 恢复光标
          this.map.getCanvas().style.cursor = ''

          // 切换回选择模式
          this.changeMode('simple_select')
        }

        return SimpleSelectMode.onMouseUp.call(this, state, e)
      },

      onStop: function (state: any) {
        // 清理修边线
        if (state.trimLine) {
          this.deleteFeature(state.trimLine.id)
        }

        // 恢复光标
        this.map.getCanvas().style.cursor = ''

        return SimpleSelectMode.onStop.call(this, state)
      }
    }
  }

  private registerTrimLineMode(): void {
    // 基于简单选择模式创建线修边模式
    const SimpleSelectMode = MapboxDraw.modes.simple_select

    MapboxDraw.modes.trim_line = {
      ...SimpleSelectMode,

      onSetup: function (options: any) {
        const state = SimpleSelectMode.onSetup.call(this, options)

        // 设置修边模式特定的状态
        state.isDrawing = false
        state.trimLine = null
        state.vertices = []

        // 设置地图光标
        this.map.getCanvas().style.cursor = 'crosshair'

        return state
      },

      onMouseDown: function (state: any, e: any) {
        // 左键开始绘制修边线
        if (e.originalEvent.button === 0 && !state.isDrawing) {
          state.isDrawing = true
          state.vertices = [[e.lngLat.lng, e.lngLat.lat]]

          // 创建修边线要素
          state.trimLine = {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: state.vertices
            },
            properties: { isTrimLine: true }
          }

          // 添加到地图显示
          this.addFeature(state.trimLine)
        }

        return SimpleSelectMode.onMouseDown.call(this, state, e)
      },

      onMouseMove: function (state: any, e: any) {
        if (state.isDrawing && state.trimLine) {
          // 更新修边线的最后一个顶点
          const newVertices = [...state.vertices]
          if (newVertices.length > 1) {
            newVertices[newVertices.length - 1] = [e.lngLat.lng, e.lngLat.lat]
          } else {
            newVertices.push([e.lngLat.lng, e.lngLat.lat])
          }

          state.vertices = newVertices
          state.trimLine.geometry.coordinates = newVertices

          // 更新显示
          this.deleteFeature(state.trimLine.id)
          this.addFeature(state.trimLine)
        }

        return SimpleSelectMode.onMouseMove.call(this, state, e)
      },

      onClick: function (state: any, e: any) {
        if (state.isDrawing) {
          // 左键添加顶点
          if (e.originalEvent.button === 0) {
            state.vertices.push([e.lngLat.lng, e.lngLat.lat])
            state.trimLine.geometry.coordinates = state.vertices

            // 更新显示
            this.deleteFeature(state.trimLine.id)
            this.addFeature(state.trimLine)
          }
        }
      },

      onMouseUp: function (state: any, e: any) {
        // 右键结束绘制并应用修边
        if (e.originalEvent.button === 2 && state.isDrawing && state.trimLine) {
          state.isDrawing = false

          const selectedFeatures = this.getSelected()
          if (selectedFeatures && selectedFeatures.features && selectedFeatures.features.length > 0) {
            const line = selectedFeatures.features[0]
            if (line && line.geometry && line.geometry.type === 'LineString') {
              const trimmedCoords = getTrimedSingleLineCoords(state.trimLine, line)

              if (trimmedCoords) {
                const trimmedLine = {
                  ...line,
                  geometry: {
                    ...line.geometry,
                    coordinates: trimmedCoords
                  }
                }

                // 删除原线，添加修整后的线
                if (line.id) this.deleteFeature(line.id)
                this.addFeature(trimmedLine)

                // 触发要素变化事件
                const operation: EditOperation = {
                  type: 'update',
                  layerId: 'current',
                  featureId: line.id,
                  after: trimmedLine,
                  timestamp: Date.now()
                }
                this.onFeatureChange?.(operation)
              }
            }
          }

          // 清理修边线
          if (state.trimLine && state.trimLine.id) this.deleteFeature(state.trimLine.id)
          state.trimLine = null
          state.vertices = []

          // 恢复光标
          this.map.getCanvas().style.cursor = ''

          // 切换回选择模式
          this.changeMode('simple_select')
        }

        return SimpleSelectMode.onMouseUp.call(this, state, e)
      },

      onStop: function (state: any) {
        // 清理修边线
        if (state.trimLine) {
          this.deleteFeature(state.trimLine.id)
        }

        // 恢复光标
        this.map.getCanvas().style.cursor = ''

        return SimpleSelectMode.onStop.call(this, state)
      }
    }
  }

  private registerTrimPassingModeLineString(): void {
    // 基于简单选择模式创建穿透模式线修边
    const SimpleSelectMode = MapboxDraw.modes.simple_select

    MapboxDraw.modes.trim_passing_mode_line_string = {
      ...SimpleSelectMode,

      onSetup: function (options: any) {
        const state = SimpleSelectMode.onSetup.call(this, options)

        // 设置穿透模式特定的状态
        state.isTrimming = false
        state.trimLine = null
        state.persistentTrimLine = null

        // 设置可操作状态
        this.setActionableState({
          trash: true,
          combineFeatures: false,
          uncombineFeatures: false
        })

        return state
      },

      onMouseDown: function (state: any, e: any) {
        // 开始修边：绘制修边线
        if (!state.isTrimming) {
          state.isTrimming = true
          state.trimLine = {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [[e.lngLat.lng, e.lngLat.lat]]
            },
            properties: {}
          }

          // 添加修边线到地图
          if (this.draw) {
            this.draw.add(state.trimLine)
          }
        }

        return SimpleSelectMode.onMouseDown.call(this, state, e)
      },

      onMouseMove: function (state: any, e: any) {
        // 更新修边线
        if (state.isTrimming && state.trimLine) {
          const coords = state.trimLine.geometry.coordinates
          coords.push([e.lngLat.lng, e.lngLat.lat])

          // 更新修边线
          if (this.draw && state.trimLine.id) {
            this.draw.changeMode('simple_select')
            this.draw.delete(state.trimLine.id)
            this.draw.add(state.trimLine)
            this.draw.changeMode('trim_passing_mode_line_string')
          }
        }

        return SimpleSelectMode.onMouseMove.call(this, state, e)
      },

      onMouseUp: function (state: any, e: any) {
        // 完成修边：应用修边操作但不删除修边线
        if (state.isTrimming && state.trimLine) {
          const allFeatures = this.draw.getAll().features

          // 查找所有相交的线
          const intersectingLines = allFeatures.filter((f: any) =>
            f.geometry.type === 'LineString' &&
            f.id !== state.trimLine.id
          )

          intersectingLines.forEach((line: any) => {
            const trimmedCoords = getTrimedSingleLineCoords(state.trimLine, line)

            if (trimmedCoords) {
              const trimmedLine = {
                ...line,
                geometry: {
                  ...line.geometry,
                  coordinates: trimmedCoords
                }
              }

              // 删除原线，添加修整后的线
              this.draw.delete(line.id)
              this.draw.add(trimmedLine)

              // 触发要素变化事件
              const operation: EditOperation = {
                type: 'update',
                layerId: 'current',
                featureId: line.id,
                after: trimmedLine,
                timestamp: Date.now()
              }
              this.onFeatureChange(operation)
            }
          })

          // 穿透模式：保留修边线用于继续修边
          state.persistentTrimLine = state.trimLine
          state.isTrimming = false

          // 不删除修边线，允许继续修边
        }

        return SimpleSelectMode.onMouseUp.call(this, state, e)
      },

      onStop: function (state: any) {
        // 清理修边线（仅在模式切换时）
        if (state.persistentTrimLine && state.persistentTrimLine.id) {
          this.draw.delete(state.persistentTrimLine.id)
        }

        return SimpleSelectMode.onStop.call(this, state)
      }
    }
  }

  setTrimMode(mode: 'trim_polygon' | 'trim_line' | 'trim_passing_mode_line_string'): void {
    this.activeMode = mode
  }

  getActiveMode(): string | null {
    return this.activeMode
  }
}