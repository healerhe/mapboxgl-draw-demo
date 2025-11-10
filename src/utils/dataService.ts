import axios from 'axios'
import type { DataService, LayerConfig } from '@/types/mapEditor'
import buildlineData from '@/datas/buildline.json'
import { cloneDeep } from 'lodash-es';


export class RestDataService implements DataService {
  private baseUrl: string
  private mockData: Map<string, GeoJSON.FeatureCollection> = new Map()

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl
    // 初始化mock数据
    this.initializeMockData()
  }

  private initializeMockData(): void {
    // 为每个图层初始化空的要素集合
    this.mockData.set('vector-base', cloneDeep(buildlineData))
  }

  async getVectorData(layerId: string): Promise<GeoJSON.FeatureCollection> {
    try {
      // 如果是mock模式，返回mock数据
      if (!this.baseUrl) {
        return this.mockData.get(layerId) || {
          type: 'FeatureCollection',
          features: []
        }
      }
      
      const response = await axios.get(`${this.baseUrl}/layers/${layerId}/data`)
      return response.data
    } catch (error) {
      console.error('获取矢量数据失败:', error)
      return {
        type: 'FeatureCollection',
        features: []
      }
    }
  }

  async saveVectorData(layerId: string, data: GeoJSON.FeatureCollection): Promise<void> {
    try {
      // 如果是mock模式，保存到mock数据
      if (!this.baseUrl) {
        this.mockData.set(layerId, data)
        console.log('Mock保存图层数据成功:', layerId, data.features.length, '个要素')
        return
      }
      
      await axios.post(`${this.baseUrl}/layers/${layerId}/data`, data)
    } catch (error) {
      console.error('保存矢量数据失败:', error)
      throw error
    }
  }

  async updateFeature(layerId: string, feature: GeoJSON.Feature): Promise<void> {
    try {
      // 如果是mock模式，更新mock数据
      if (!this.baseUrl) {
        const currentData = this.mockData.get(layerId) || {
          type: 'FeatureCollection',
          features: []
        }
        
        // 查找并更新要素
        const featureIndex = currentData.features.findIndex(f => f.id === feature.id)
        if (featureIndex !== -1) {
          currentData.features[featureIndex] = feature
        } else {
          currentData.features.push(feature)
        }
        
        this.mockData.set(layerId, currentData)
        console.log('Mock更新要素成功:', layerId, feature.id)
        return
      }
      
      await axios.put(`${this.baseUrl}/layers/${layerId}/features/${feature.id}`, feature)
    } catch (error) {
      console.error('更新要素失败:', error)
      throw error
    }
  }

  async deleteFeature(layerId: string, featureId: string): Promise<void> {
    try {
      // 如果是mock模式，删除mock数据
      if (!this.baseUrl) {
        const currentData = this.mockData.get(layerId)
        if (currentData) {
          currentData.features = currentData.features.filter(f => f.id !== featureId)
          this.mockData.set(layerId, currentData)
          console.log('Mock删除要素成功:', layerId, featureId)
        }
        return
      }
      
      await axios.delete(`${this.baseUrl}/layers/${layerId}/features/${featureId}`)
    } catch (error) {
      console.error('删除要素失败:', error)
      throw error
    }
  }
}