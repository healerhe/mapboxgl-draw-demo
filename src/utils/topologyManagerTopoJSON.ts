// TopoJSON导入 - 使用动态导入避免构建问题
// let topojson: any = null
// let topojsonServer: any = null

// // 动态加载TopoJSON库
// async function loadTopoJSON() {
//   if (!topojson) {
//     topojson = await import('topojson-client')
//   }
//   if (!topojsonServer) {
//     topojsonServer = await import('topojson-server')
//   }
// }
import { topology } from 'topojson-server';
import { feature } from 'topojson-client';

// TopoJSON拓扑管理器接口
export interface TopoJSONTopologyOptions {
    tolerance?: number                    // 拓扑容差，默认1e-6
}

// 拓扑编辑结果
export interface TopologyEditResult {
    updatedFeatures: GeoJSON.Feature[]
    topologyErrors: string[]
}

export class TopologyManagerTopoJSON {
    private options: Required<TopoJSONTopologyOptions>
    private currentTopo: any = null // TopoJSON拓扑对象

    constructor(options: TopoJSONTopologyOptions = {}) {
        this.options = {
            tolerance: options.tolerance || 1e-10
        }
    }

    // 加载要素并构建拓扑
    loadFeatures(geojsonData: GeoJSON.FeatureCollection): void {
        try {
            console.log('加载要素构建拓扑，原始要素数量:', geojsonData.features.length);
            
            // 检查原始要素的几何类型
            geojsonData.features.forEach((f, index) => {
                if (f.geometry) {
                    console.log(`原始要素 ${f.id || index}: ${f.geometry.type}`);
                    if (f.geometry.type === 'Polygon' && f.geometry.coordinates) {
                        console.log(`  - 坐标环数: ${f.geometry.coordinates.length}`);
                        if (f.geometry.coordinates[0]) {
                            console.log(`  - 第一个环的点数: ${f.geometry.coordinates[0].length}`);
                        }
                    }
                }
            });
            
            // 关键修复：使用极小的容差值来避免坐标简化
            const minimalTolerance = 1e-10; // 极小的容差值，几乎不进行简化
            this.currentTopo = topology({ collection: geojsonData }, minimalTolerance);
            console.log('TopoJSON拓扑构建完成（使用最小容差避免简化）');
            
            // 验证拓扑转换结果
            const convertedFeatures = this.getTopoFeatures();
            console.log('拓扑转换后要素数量:', convertedFeatures.length);
            
        } catch (error) {
            console.error('TopoJSON拓扑构建失败:', error);
        }
    }

    // 获取当前拓扑对象
    getCurrentTopo(): any {
        return this.currentTopo;
    }

    // 从拓扑获取要素
    getTopoFeatures(): GeoJSON.Feature[] {
        if (!this.currentTopo) return [];
        
        try {
            const geojson = feature(this.currentTopo, this.currentTopo.objects.collection);
            
            // 检查转换后的要素几何类型是否正确
            if (geojson.features) {
                geojson.features.forEach((f: any, index: number) => {
                    if (f.geometry && f.geometry.type === 'Polygon') {
                        // 确保多边形坐标结构正确
                        if (Array.isArray(f.geometry.coordinates) && 
                            Array.isArray(f.geometry.coordinates[0]) &&
                            Array.isArray(f.geometry.coordinates[0][0])) {
                            // 坐标结构正确
                            console.log(`要素 ${f.id || index} 几何类型: ${f.geometry.type}, 坐标点数量: ${f.geometry.coordinates[0].length}`);
                        } else {
                            console.warn(`要素 ${f.id || index} 坐标结构异常:`, f.geometry.coordinates);
                        }
                    }
                });
            }
            
            return geojson.features || [];
        } catch (error) {
            console.error('从TopoJSON获取要素失败:', error);
            return [];
        }
    }

    // 同步拓扑关系
    syncTopology(updatedFeatures: GeoJSON.Feature[]): TopologyEditResult {
        const result: TopologyEditResult = {
            updatedFeatures: [],
            topologyErrors: []
        };

        if (!this.currentTopo) {
            // 第一次：从当前要素创建拓扑
            console.log('首次创建拓扑，要素数量:', updatedFeatures.length);
            this.currentTopo = topology({ collection: { type: 'FeatureCollection', features: updatedFeatures } }, this.options.tolerance);
            
            // 验证拓扑转换结果
            const convertedFeatures = this.getTopoFeatures();
            console.log('拓扑转换后要素数量:', convertedFeatures.length);
            
            return result;
        }

        try {
            // 从当前拓扑重建GeoJSON
            const currentGeoJSON = feature(this.currentTopo, this.currentTopo.objects.collection);
            console.log('当前拓扑要素数量:', currentGeoJSON.features?.length || 0);
            
            const updatedFeatureMap = new Map(updatedFeatures.map(f => [f.id!, f]));

            // 合并更新与现有要素 - 关键修复：使用原始要素而不是拓扑转换后的要素
            const mergedFeatures = currentGeoJSON.features.map(f => {
                // 如果要素有更新，使用更新后的要素（保持原始几何）
                if (updatedFeatureMap.has(f.id!)) {
                    const updatedFeature = updatedFeatureMap.get(f.id!)!;
                    console.log(`要素 ${f.id} 被更新，几何类型: ${updatedFeature.geometry?.type}`);
                    return updatedFeature;
                }
                return f;
            });

            // 添加新要素（如果有）
            updatedFeatures.forEach(f => {
                if (!currentGeoJSON.features.some(cf => cf.id === f.id)) {
                    console.log(`添加新要素 ${f.id}, 几何类型: ${f.geometry?.type}`);
                    mergedFeatures.push(f);
                }
            });

            const newCollection = {
                type: 'FeatureCollection',
                features: mergedFeatures
            };

            console.log('重建拓扑前要素数量:', mergedFeatures.length);
            
            // 重建拓扑 - 使用最小容差避免简化
            const minimalTolerance = 1e-10;
            this.currentTopo = topology(newCollection, minimalTolerance);
            
            // 验证拓扑转换结果
            const finalFeatures = this.getTopoFeatures();
            console.log('拓扑重建后要素数量:', finalFeatures.length);
            
            // 检测需要更新的关联要素
            result.updatedFeatures = this.detectTopologyUpdates(mergedFeatures, updatedFeatures);
            
            console.log('拓扑关系同步完成，检测到', result.updatedFeatures.length, '个需要更新的关联要素');
            
        } catch (error) {
            console.error('拓扑同步失败:', error);
            result.topologyErrors.push('拓扑同步失败: ' + error.message);
        }

        return result;
    }

    // 检测拓扑更新（简化实现：检测共享边界的要素）
    private detectTopologyUpdates(allFeatures: GeoJSON.Feature[], updatedFeatures: GeoJSON.Feature[]): GeoJSON.Feature[] {
        const updatedFeatureIds = new Set(updatedFeatures.map(f => f.id!));
        const connectedFeatures: GeoJSON.Feature[] = [];

        // 简化实现：检测共享节点的要素
        updatedFeatures.forEach(updatedFeature => {
            if (!updatedFeature.geometry) return;

            allFeatures.forEach(otherFeature => {
                if (otherFeature.id === updatedFeature.id || !otherFeature.geometry) return;
                
                // 检查是否共享节点
                if (this.haveSharedNodes(updatedFeature, otherFeature)) {
                    if (!connectedFeatures.some(f => f.id === otherFeature.id)) {
                        connectedFeatures.push(otherFeature);
                    }
                }
            });
        });

        return connectedFeatures;
    }

    // 检查两个要素是否共享节点
    private haveSharedNodes(feature1: GeoJSON.Feature, feature2: GeoJSON.Feature): boolean {
        const points1 = this.flattenCoordinates(feature1.geometry!.coordinates);
        const points2 = this.flattenCoordinates(feature2.geometry!.coordinates);

        for (const point1 of points1) {
            for (const point2 of points2) {
                const distance = Math.sqrt(
                    Math.pow(point1[0] - point2[0], 2) + 
                    Math.pow(point1[1] - point2[1], 2)
                );
                
                if (distance < this.options.tolerance) {
                    return true;
                }
            }
        }
        
        return false;
    }

    // 展平坐标数组
    private flattenCoordinates(coords: any[]): number[][] {
        const result: number[][] = [];
        
        const flatten = (arr: any[]) => {
            if (Array.isArray(arr[0]) && Array.isArray(arr[0][0])) {
                // 多边形或多线
                arr.forEach(ring => {
                    ring.forEach(point => {
                        if (Array.isArray(point) && typeof point[0] === 'number') {
                            result.push(point);
                        }
                    });
                });
            } else if (Array.isArray(arr[0]) && typeof arr[0][0] === 'number') {
                // 线或点
                arr.forEach(point => {
                    if (Array.isArray(point) && typeof point[0] === 'number') {
                        result.push(point);
                    }
                });
            }
        };
        
        flatten(coords);
        return result;
    }

    // 清空拓扑
    clearTopology(): void {
        this.currentTopo = null;
    }

    // 添加要素到拓扑
    addFeature(feature: GeoJSON.Feature): void {
        if (!this.currentTopo) {
            // 如果还没有拓扑，创建一个新的
            this.currentTopo = topology({ 
                collection: { 
                    type: 'FeatureCollection', 
                    features: [feature] 
                } 
            }, this.options.tolerance);
            return;
        }

        try {
            // 从当前拓扑获取要素
            const currentGeoJSON = feature(this.currentTopo, this.currentTopo.objects.collection);
            const currentFeatures = currentGeoJSON.features || [];
            
            // 检查要素是否已存在
            if (currentFeatures.some(f => f.id === feature.id)) {
                console.warn('要素已存在，跳过添加:', feature.id);
                return;
            }

            // 添加新要素
            const newFeatures = [...currentFeatures, feature];
            const newCollection = {
                type: 'FeatureCollection',
                features: newFeatures
            };

            // 重建拓扑 - 使用最小容差避免简化
            const minimalTolerance = 1e-10;
            this.currentTopo = topology(newCollection, minimalTolerance);
            console.log('要素添加到拓扑:', feature.id);
            
        } catch (error) {
            console.error('添加要素到拓扑失败:', error);
        }
    }

    // 删除要素并处理拓扑关系
    deleteFeatureWithTopology(featureId: string): GeoJSON.Feature[] {
        if (!this.currentTopo) {
            console.warn('没有拓扑数据，无法删除要素');
            return [];
        }

        try {
            // 从当前拓扑获取要素
            const currentGeoJSON = feature(this.currentTopo, this.currentTopo.objects.collection);
            const currentFeatures = currentGeoJSON.features || [];
            
            // 检查要素是否存在
            const featureToDelete = currentFeatures.find(f => f.id === featureId);
            if (!featureToDelete) {
                console.warn('要删除的要素不存在:', featureId);
                return [];
            }

            // 检测与删除要素相关的要素
            const connectedFeatures = this.detectConnectedFeatures(featureToDelete, currentFeatures);
            
            // 删除要素
            const remainingFeatures = currentFeatures.filter(f => f.id !== featureId);
            
            if (remainingFeatures.length === 0) {
                this.currentTopo = null;
                console.log('所有要素已删除，清空拓扑');
                return [];
            }

            // 重建拓扑
            const newCollection = {
                type: 'FeatureCollection',
                features: remainingFeatures
            };
            this.currentTopo = topology(newCollection, this.options.tolerance);
            
            console.log('要素从拓扑中删除:', featureId, '检测到', connectedFeatures.length, '个相关要素');
            return connectedFeatures;
            
        } catch (error) {
            console.error('删除要素失败:', error);
            return [];
        }
    }

    // 检测与指定要素相关的要素
    private detectConnectedFeatures(targetFeature: GeoJSON.Feature, allFeatures: GeoJSON.Feature[]): GeoJSON.Feature[] {
        const connectedFeatures: GeoJSON.Feature[] = [];

        allFeatures.forEach(otherFeature => {
            if (otherFeature.id === targetFeature.id || !otherFeature.geometry) return;
            
            // 检查是否共享节点
            if (this.haveSharedNodes(targetFeature, otherFeature)) {
                if (!connectedFeatures.some(f => f.id === otherFeature.id)) {
                    connectedFeatures.push(otherFeature);
                }
            }
        });

        return connectedFeatures;
    }

    // 设置要素（批量添加）
    setFeatures(features: GeoJSON.Feature[]): void {
        if (features.length === 0) {
            this.currentTopo = null;
            return;
        }

        try {
            const collection = {
                type: 'FeatureCollection',
                features: features
            };
            this.currentTopo = topology(collection, this.options.tolerance);
            console.log('批量设置要素到拓扑:', features.length, '个要素');
        } catch (error) {
            console.error('批量设置要素失败:', error);
        }
    }

    // 清空要素
    clearFeatures(): void {
        this.currentTopo = null;
        console.log('拓扑要素已清空');
    }

    // 设置程序化更新标志（用于避免循环触发）
    setProgrammaticUpdate(programmatic: boolean): void {
        // 这个方法主要用于兼容性，TopoJSON拓扑管理器不需要这个标志
        console.log('程序化更新标志设置:', programmatic);
    }
}