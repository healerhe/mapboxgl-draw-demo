import * as turf from '@turf/turf';

// Turf.js 拓扑管理器接口
export interface TurfTopologyOptions {
    tolerance?: number                    // 拓扑容差，默认1e-6
    enableLineIntersect?: boolean         // 是否启用线段相交检测
    enablePointProximity?: boolean       // 是否启用点邻近检测
}

// 拓扑编辑结果
export interface TopologyEditResult {
    updatedFeatures: GeoJSON.Feature[]
    topologyErrors: string[]
}

// 拓扑关系类型
export enum TopologyRelation {
    INTERSECT = 'intersect',      // 相交
    TOUCH = 'touch',              // 接触
    CONTAIN = 'contain',          // 包含
    WITHIN = 'within',            // 被包含
    DISJOINT = 'disjoint'         // 不相交
}

// 拓扑关系记录
export interface TopologyRelationRecord {
    featureId1: string
    featureId2: string
    relation: TopologyRelation
    intersectionPoints?: turf.helpers.Position[] // 相交点
}

export class TopologyManagerTurf {
    private options: Required<TurfTopologyOptions>
    private features: Map<string, GeoJSON.Feature> = new Map()
    private topologyRelations: TopologyRelationRecord[] = []
    private isProgrammaticUpdate: boolean = false

    constructor(options: TurfTopologyOptions = {}) {
        this.options = {
            tolerance: options.tolerance || 1e-6,
            enableLineIntersect: options.enableLineIntersect !== false,
            enablePointProximity: options.enablePointProximity !== false
        }
    }

    // 加载要素并构建拓扑关系
    loadFeatures(geojsonData: GeoJSON.FeatureCollection): void {
        try {
            console.log('加载要素构建拓扑，原始要素数量:', geojsonData.features.length);
            
            // 清空现有数据
            this.features.clear();
            this.topologyRelations = [];
            
            // 添加所有要素
            geojsonData.features.forEach(feature => {
                if (feature.id) {
                    this.features.set(feature.id.toString(), feature);
                }
            });
            
            // 构建拓扑关系
            this.buildTopologyRelations();
            
            console.log('Turf.js 拓扑构建完成，要素数量:', this.features.size);
            console.log('检测到的拓扑关系数量:', this.topologyRelations.length);
            
        } catch (error) {
            console.error('Turf.js 拓扑构建失败:', error);
        }
    }

    // 获取所有要素
    getFeatures(): GeoJSON.Feature[] {
        return Array.from(this.features.values());
    }

    // 获取指定要素
    getFeature(featureId: string): GeoJSON.Feature | undefined {
        return this.features.get(featureId);
    }

    // 同步拓扑关系
    syncTopology(updatedFeatures: GeoJSON.Feature[]): TopologyEditResult {
        const result: TopologyEditResult = {
            updatedFeatures: [],
            topologyErrors: []
        };

        if (this.isProgrammaticUpdate) {
            console.log('程序化更新中，跳过拓扑同步');
            return result;
        }

        try {
            // 更新要素
            updatedFeatures.forEach(feature => {
                if (feature.id) {
                    this.features.set(feature.id.toString(), feature);
                }
            });

            // 重新构建拓扑关系
            this.buildTopologyRelations();

            // 检测需要更新的关联要素
            const affectedFeatures = this.detectAffectedFeatures(updatedFeatures);
            result.updatedFeatures = affectedFeatures;
            
            console.log('拓扑关系同步完成，检测到', affectedFeatures.length, '个需要更新的关联要素');
            
        } catch (error) {
            console.error('拓扑同步失败:', error);
            result.topologyErrors.push('拓扑同步失败: ' + error.message);
        }

        return result;
    }

    // 构建拓扑关系
    private buildTopologyRelations(): void {
        this.topologyRelations = [];
        const featureArray = Array.from(this.features.values());
        
        // 检测所有要素对之间的拓扑关系
        for (let i = 0; i < featureArray.length; i++) {
            for (let j = i + 1; j < featureArray.length; j++) {
                const feature1 = featureArray[i];
                const feature2 = featureArray[j];
                
                if (!feature1.id || !feature2.id) continue;
                
                const relations = this.detectFeatureRelations(feature1, feature2);
                relations.forEach(relation => {
                    this.topologyRelations.push(relation);
                });
            }
        }
    }

    // 检测两个要素之间的拓扑关系
    private detectFeatureRelations(feature1: GeoJSON.Feature, feature2: GeoJSON.Feature): TopologyRelationRecord[] {
        const relations: TopologyRelationRecord[] = [];
        
        if (!feature1.geometry || !feature2.geometry) return relations;
        
        const geom1 = turf.feature(feature1.geometry);
        const geom2 = turf.feature(feature2.geometry);
        
        // 检测相交关系
        if (this.options.enableLineIntersect) {
            const intersection = this.detectIntersection(geom1, geom2);
            if (intersection) {
                relations.push({
                    featureId1: feature1.id!.toString(),
                    featureId2: feature2.id!.toString(),
                    relation: TopologyRelation.INTERSECT,
                    intersectionPoints: intersection
                });
            }
        }
        
        // 检测接触关系 - 使用 booleanIntersects 替代 booleanTouches
        if (turf.booleanIntersects(geom1, geom2)) {
            relations.push({
                featureId1: feature1.id!.toString(),
                featureId2: feature2.id!.toString(),
                relation: TopologyRelation.TOUCH
            });
        }
        
        // 检测包含关系
        if (turf.booleanContains(geom1, geom2)) {
            relations.push({
                featureId1: feature1.id!.toString(),
                featureId2: feature2.id!.toString(),
                relation: TopologyRelation.CONTAIN
            });
        } else if (turf.booleanContains(geom2, geom1)) {
            relations.push({
                featureId1: feature1.id!.toString(),
                featureId2: feature2.id!.toString(),
                relation: TopologyRelation.WITHIN
            });
        }
        
        // 如果没有任何关系，标记为不相交
        if (relations.length === 0) {
            relations.push({
                featureId1: feature1.id!.toString(),
                featureId2: feature2.id!.toString(),
                relation: TopologyRelation.DISJOINT
            });
        }
        
        return relations;
    }

    // 检测几何体相交
    private detectIntersection(geom1: turf.Feature, geom2: turf.Feature): turf.helpers.Position[] | null {
        try {
            // 对于线要素，使用 line-intersect
            if (geom1.geometry.type === 'LineString' || geom1.geometry.type === 'MultiLineString' ||
                geom2.geometry.type === 'LineString' || geom2.geometry.type === 'MultiLineString') {
                
                const intersection = turf.lineIntersect(geom1, geom2);
                if (intersection.features.length > 0) {
                    return intersection.features.map(f => f.geometry.coordinates as turf.helpers.Position);
                }
            }
            
            // 对于多边形，使用 intersect
            if ((geom1.geometry.type === 'Polygon' || geom1.geometry.type === 'MultiPolygon') &&
                (geom2.geometry.type === 'Polygon' || geom2.geometry.type === 'MultiPolygon')) {
                
                const intersection = turf.intersect(geom1, geom2);
                if (intersection) {
                    // 提取相交多边形的顶点
                    const coordinates = this.extractCoordinates(intersection.geometry);
                    return coordinates;
                }
            }
            
            return null;
        } catch (error) {
            console.warn('相交检测失败:', error);
            return null;
        }
    }

    // 提取几何体坐标
    private extractCoordinates(geometry: turf.helpers.Geometry): turf.helpers.Position[] {
        const coordinates: turf.helpers.Position[] = [];
        
        const extract = (coords: any) => {
            if (Array.isArray(coords[0]) && typeof coords[0][0] === 'number') {
                // 点数组
                coords.forEach((point: number[]) => {
                    coordinates.push(point as turf.helpers.Position);
                });
            } else if (Array.isArray(coords[0])) {
                // 嵌套数组（线或多边形环）
                coords.forEach((ring: any) => extract(ring));
            }
        };
        
        extract(geometry.coordinates);
        return coordinates;
    }

    // 检测受影响的要素
    private detectAffectedFeatures(updatedFeatures: GeoJSON.Feature[]): GeoJSON.Feature[] {
        const affectedFeatureIds = new Set<string>();
        const updatedFeatureIds = updatedFeatures.map(f => f.id!.toString());
        
        // 查找与更新要素有拓扑关系的要素
        this.topologyRelations.forEach(relation => {
            if (updatedFeatureIds.includes(relation.featureId1)) {
                affectedFeatureIds.add(relation.featureId2);
            }
            if (updatedFeatureIds.includes(relation.featureId2)) {
                affectedFeatureIds.add(relation.featureId1);
            }
        });
        
        // 排除已更新的要素
        updatedFeatureIds.forEach(id => affectedFeatureIds.delete(id));
        
        // 返回受影响的要素
        return Array.from(affectedFeatureIds).map(id => this.features.get(id)!).filter(Boolean);
    }

    // 添加要素
    addFeature(feature: GeoJSON.Feature): void {
        if (!feature.id) {
            console.warn('要素缺少ID，无法添加');
            return;
        }
        
        if (this.features.has(feature.id.toString())) {
            console.warn('要素已存在，跳过添加:', feature.id);
            return;
        }
        
        this.features.set(feature.id.toString(), feature);
        
        // 重新构建拓扑关系
        this.buildTopologyRelations();
        
        console.log('要素添加到拓扑:', feature.id);
    }

    // 删除要素
    deleteFeatureWithTopology(featureId: string): GeoJSON.Feature[] {
        if (!this.features.has(featureId)) {
            console.warn('要删除的要素不存在:', featureId);
            return [];
        }
        
        // 检测与删除要素相关的要素
        const connectedFeatures = this.getConnectedFeatures(featureId);
        
        // 删除要素
        this.features.delete(featureId);
        
        // 重新构建拓扑关系
        this.buildTopologyRelations();
        
        console.log('要素从拓扑中删除:', featureId, '检测到', connectedFeatures.length, '个相关要素');
        return connectedFeatures;
    }

    // 获取与指定要素相关的要素
    private getConnectedFeatures(featureId: string): GeoJSON.Feature[] {
        const connectedFeatureIds = new Set<string>();
        
        this.topologyRelations.forEach(relation => {
            if (relation.featureId1 === featureId) {
                connectedFeatureIds.add(relation.featureId2);
            }
            if (relation.featureId2 === featureId) {
                connectedFeatureIds.add(relation.featureId1);
            }
        });
        
        return Array.from(connectedFeatureIds).map(id => this.features.get(id)!).filter(Boolean);
    }

    // 批量设置要素
    setFeatures(features: GeoJSON.Feature[]): void {
        this.features.clear();
        
        features.forEach(feature => {
            if (feature.id) {
                this.features.set(feature.id.toString(), feature);
            }
        });
        
        this.buildTopologyRelations();
        console.log('批量设置要素到拓扑:', features.length, '个要素');
    }

    // 清空要素
    clearFeatures(): void {
        this.features.clear();
        this.topologyRelations = [];
        console.log('拓扑要素已清空');
    }

    // 获取拓扑关系
    getTopologyRelations(): TopologyRelationRecord[] {
        return [...this.topologyRelations];
    }

    // 获取与指定要素相关的拓扑关系
    getFeatureRelations(featureId: string): TopologyRelationRecord[] {
        return this.topologyRelations.filter(relation => 
            relation.featureId1 === featureId || relation.featureId2 === featureId
        );
    }

    // 设置程序化更新标志
    setProgrammaticUpdate(programmatic: boolean): void {
        this.isProgrammaticUpdate = programmatic;
        console.log('程序化更新标志设置:', programmatic);
    }

    // 获取要素数量
    getFeatureCount(): number {
        return this.features.size;
    }

    // 获取拓扑关系数量
    getRelationCount(): number {
        return this.topologyRelations.length;
    }
}