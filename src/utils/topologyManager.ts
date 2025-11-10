import { calculatePreciseFeatureCoordinateDiff, type FeatureCoordinateDiff, type CoordinateChange } from "./topo-diff"
import * as turf from '@turf/turf'
import { cloneDeep } from 'lodash-es'

// 拓扑编辑选项
export interface TopologyOptions {
  tolerance?: number                    // 拓扑容差，默认1e-12
}

// 拓扑编辑结果
export interface TopologyEditResult {
  updatedFeatures: GeoJSON.Feature[]
  warnings: string[]
}

// 共边关系接口  重叠的坐标段，每个段包含起点和终点
type OverlapCoordinates = number[][][];

// 批量更新记录
interface BatchUpdateRecord {
  featureId: string
  updatedFeature: GeoJSON.Feature
}

export class TopologyManager {
  private isProgrammaticUpdate: boolean = false
  private draw: any | null = null
  private options: Required<TopologyOptions>
  private oldFeaturesMap: Map<string, GeoJSON.Feature> = new Map()
  private overlapsMap: Map<string, Map<string, OverlapCoordinates>> = new Map()

  constructor(draw: any, options: TopologyOptions = {}) {
    this.draw = draw;
    this.isProgrammaticUpdate = false
    this.options = {
      ...options,
      tolerance: options.tolerance || 1e-12,
    }
  }

  // 判断两个点是否是同一个位置的点（考虑容差）
  isSamePoint(point1: any, point2: any): boolean {
    if (!point1 || !point2) return false;
    const dx = Math.abs(point1[0] - point2[0]);
    const dy = Math.abs(point1[1] - point2[1]);
    return dx < this.options.tolerance && dy < this.options.tolerance;
  }

  // 构建拓扑索引：计算所有要素之间的共边关系
  buildTopoIndex(features: GeoJSON.Feature[]) {
    features.forEach(f => {
      this.oldFeaturesMap.set(f.id, f);
    });

    // 计算所有要素之间的共边关系
    this.calculateOverlaps(features);
  }

  // 计算要素之间的重叠关系
  private calculateOverlaps(features: GeoJSON.Feature[]) {
    for (let i = 0; i < features.length; i++) {
      const feature1 = features[i];
      const feature1Id = feature1.id as string;

      for (let j = i + 1; j < features.length; j++) {
        const feature2 = features[j];
        const feature2Id = feature2.id as string;

        // 计算两个要素之间的重叠线段
        const overlaps = this.calculateFeatureOverlaps(feature1, feature2);

        if (overlaps.length > 0) {
          // 添加到feature1的共边关系
          const feature1Relations = this.overlapsMap.get(feature1Id) || new Map();
          feature1Relations.set(feature2Id, overlaps);
          this.overlapsMap.set(feature1Id, feature1Relations);

          // 添加到feature2的共边关系
          const feature2Relations = this.overlapsMap.get(feature2Id) || new Map();
          feature2Relations.set(feature1Id, overlaps);
          this.overlapsMap.set(feature2Id, feature2Relations);
        }
      }
    }
  }

  // 计算两个要素之间的重叠线段
  private calculateFeatureOverlaps(feature1: GeoJSON.Feature, feature2: GeoJSON.Feature): number[][][] {
    const overlaps: number[][][] = [];

    try {
      // 将要素转换为turf线要素
      const line1 = this.featureToLineString(feature1);
      const line2 = this.featureToLineString(feature2);

      if (!line1 || !line2) return overlaps;

      // 使用turf.lineOverlap计算重叠
      const overlapResult = turf.lineOverlap(line1, line2, { tolerance: this.options.tolerance });

      if (overlapResult.features.length > 0) {
        // 提取重叠线段的坐标
        overlapResult.features.forEach(overlapFeature => {
          const coords = overlapFeature.geometry.coordinates;
          if (coords.length >= 2) {
            // 将重叠线段分割为多个坐标段
            for (let k = 0; k < coords.length - 1; k++) {
              overlaps.push([coords[k], coords[k + 1]]);
            }
          }
        });
      }
    } catch (error) {
      console.warn('计算要素重叠时出错:', error);
    }

    return overlaps;
  }

  // 将要素转换为LineString（如果是面要素，取其边界）
  private featureToLineString(feature: GeoJSON.Feature): turf.Feature<turf.LineString> | null {
    try {
      if (feature.geometry.type === 'LineString') {
        return turf.lineString(feature.geometry.coordinates);
      } else if (feature.geometry.type === 'Polygon') {
        // 取多边形的外边界
        return turf.lineString(feature.geometry.coordinates[0]);
      }
    } catch (error) {
      console.warn('要素转换失败:', error);
    }
    return null;
  }
  // 同步拓扑 - 批量处理优化版本
  syncTopology(features: any[]): TopologyEditResult {
    if (this.isProgrammaticUpdate || !this.draw) return { updatedFeatures: [], warnings: [] };

    const batchUpdates: BatchUpdateRecord[] = [];
    const warnings: string[] = [];

    for (const updatedFeature of features) {
      const updatedFeatureId = updatedFeature.id;
      const oldFeature = cloneDeep(this.oldFeaturesMap.get(updatedFeatureId));
      this.oldFeaturesMap.set(updatedFeatureId, updatedFeature);
      if (!oldFeature) {
        continue;
      }

      // 1. 检测坐标变化点：新增、删除、更新
      const diff: FeatureCoordinateDiff = calculatePreciseFeatureCoordinateDiff(
        oldFeature,
        updatedFeature,
        this.options.tolerance
      );

      if (!diff.hasChanges) continue;

      console.log('检测到变化点:', updatedFeatureId, {
        added: diff.added,
        deleted: diff.deleted,
        updated: diff.updated
      });

      // 2. 从Map对象里找到对应共边的关系
      const overlapRelations = this.overlapsMap.get(updatedFeatureId) || new Map();

      // 3. 批量处理所有相关要素
      const relatedFeatures = this.getRelatedFeatures(overlapRelations);

      // 4. 对每个相关要素进行批量修改，并动态更新拓扑关系
      for (const feature of relatedFeatures) {
        const updatedFeature = this.batchProcessFeatureChanges(feature, diff, overlapRelations);

        if (updatedFeature) {
          batchUpdates.push({
            featureId: feature.id,
            updatedFeature: updatedFeature
          });

          // 立即更新拓扑关系，确保后续要素使用最新的关系
          this.updateRelationOverlapsMapForFeature(updatedFeature);
        }
      };
    }

    // 5. 批量更新所有要素到draw中（一次性操作）
    this.batchUpdateFeaturesInDraw(batchUpdates);
    return {
      updatedFeatures: batchUpdates.map(update => update.updatedFeature),
      warnings: warnings
    };
  }

  // 更新overlapsMap中指定要素的共边关系
  private updateRelationOverlapsMapForFeature(updatefeature: GeoJSON.Feature) {
    const updateFeatureId = updatefeature.id as string;

    // 重新计算该要素的共边关系
    const currentOverlapRelations = this.overlapsMap.get(updateFeatureId) || new Map();

    currentOverlapRelations.forEach((overlapsCoordinates, featureId) => {
      // 使用最新的要素坐标计算共边关系，而不是旧的坐标
      const relatedFeature = this.draw.get(featureId);
      if (!relatedFeature) return;

      const newOverlaps = this.calculateFeatureOverlaps(updatefeature, relatedFeature);
      // 更新updatefeature的共边关系
      currentOverlapRelations.set(featureId, newOverlaps);
      // 更新feature的共边关系
      const feature2Relations = this.overlapsMap.get(featureId) || new Map();
      feature2Relations.set(updateFeatureId, newOverlaps);
      this.overlapsMap.set(featureId, feature2Relations);
    });
    // 更新overlapsMap
    this.overlapsMap.set(updateFeatureId, currentOverlapRelations);
  }

  // 获取所有相关要素
  private getRelatedFeatures(overlapRelations: Map<string, OverlapCoordinates>): GeoJSON.Feature[] {
    const relatedFeatures: GeoJSON.Feature[] = [];

    [...overlapRelations.keys()].forEach(featureId => {
      const feature = this.draw.get(featureId);
      if (feature) {
        relatedFeatures.push(feature);
      }
    });
    return relatedFeatures;
  }

  // 批量处理要素的所有变化
  private batchProcessFeatureChanges(
    feature: GeoJSON.Feature,
    diff: FeatureCoordinateDiff,
    overlapRelations: Map<string, OverlapCoordinates>
  ): GeoJSON.Feature | null {
    let currentFeature = { ...feature };
    let hasChanges = false;

    // 批量处理删除操作
    if (diff.deleted.length > 0) {
      const deletedPoints = this.getPointsToDelete(diff.deleted, overlapRelations);
      if (deletedPoints.length > 0) {
        const updated = this.batchDeleteFeatureCoordinates(currentFeature, deletedPoints);
        if (updated) {
          currentFeature = updated;
          hasChanges = true;
        }
      }
    }

    // 批量处理更新操作
    if (diff.updated.length > 0) {
      const updatePoints = this.getPointsToUpdate(diff.updated, overlapRelations);
      console.log('updatePoints', updatePoints);
      if (updatePoints.length > 0) {
        const updated = this.batchUpdateFeatureCoordinates(currentFeature, updatePoints);
        if (updated) {
          currentFeature = updated;
          hasChanges = true;
        }
      }
    }

    // 批量处理新增操作
    if (diff.added.length > 0) {
      const addPoints = this.getPointsToAdd(diff.added, overlapRelations);
      if (addPoints.length > 0) {
        const updated = this.batchAddFeatureCoordinates(currentFeature, addPoints);
        if (updated) {
          currentFeature = updated;
          hasChanges = true;
        }
      }
    }

    return hasChanges ? currentFeature : null;
  }

  // 获取需要删除的点
  private getPointsToDelete(deletedChanges: CoordinateChange[], overlapRelations: Map<string, OverlapCoordinates>): [number, number][] {
    const pointsToDelete: [number, number][] = [];

    deletedChanges.forEach(change => {
      if (change.oldCoord) {
        overlapRelations.forEach((overlapsCoordinates) => {
          const shouldDelete = overlapsCoordinates.some(segment =>
            this.isPointOnSegment(change.oldCoord!, segment[0], segment[1])
          );

          if (shouldDelete) {
            pointsToDelete.push(change.oldCoord!);
          }
        });
      }
    });

    return pointsToDelete;
  }

  // 获取需要更新的点
  private getPointsToUpdate(updatedChanges: CoordinateChange[], overlapRelations: Map<string, OverlapCoordinates>): Array<{ oldPoint: [number, number], newPoint: [number, number] }> {
    const pointsToUpdate: Array<{ oldPoint: [number, number], newPoint: [number, number] }> = [];

    updatedChanges.forEach(change => {
      if (change.oldCoord && change.newCoord) {
        overlapRelations.forEach((overlapsCoordinates) => {
          const shouldUpdate = overlapsCoordinates.some(segment =>
            this.isPointOnSegment(change.oldCoord!, segment[0], segment[1])
          );

          if (shouldUpdate) {
            pointsToUpdate.push({
              oldPoint: change.oldCoord,
              newPoint: change.newCoord
            });
          }
        });
      }
    });

    return pointsToUpdate;
  }

  // 获取需要新增的点
  private getPointsToAdd(addedChanges: CoordinateChange[], overlapRelations: Map<string, OverlapCoordinates>): [number, number][] {
    const pointsToAdd: [number, number][] = [];

    addedChanges.forEach(change => {
      if (change.newCoord) {
        // 检查新增的点是否在共边关系的线段上
        const shouldAdd = [...overlapRelations.values()].some(overlapsCoordinates =>
          overlapsCoordinates.some(segment =>
            this.isPointOnSegment(change.newCoord!, segment[0], segment[1])
          )
        );

        if (shouldAdd) {
          pointsToAdd.push(change.newCoord);
        }
      }
    });

    return pointsToAdd;
  }

  // 判断点是否在线段上
  private isPointOnSegment(point: number[], segmentStart: number[], segmentEnd: number[]): boolean {
    const distance = this.pointToSegmentDistance(point, segmentStart, segmentEnd);
    return distance < this.options.tolerance;
  }

  // 计算点到线段的距离
  pointToSegmentDistance(point: any, segmentStart: any, segmentEnd: any) {
    const A = point[0] - segmentStart[0];
    const B = point[1] - segmentStart[1];
    const C = segmentEnd[0] - segmentStart[0];
    const D = segmentEnd[1] - segmentStart[1];

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;

    if (lenSq !== 0) {
      param = dot / lenSq;
    }

    let xx, yy;

    if (param < 0) {
      xx = segmentStart[0];
      yy = segmentStart[1];
    } else if (param > 1) {
      xx = segmentEnd[0];
      yy = segmentEnd[1];
    } else {
      xx = segmentStart[0] + param * C;
      yy = segmentStart[1] + param * D;
    }

    const dx = point[0] - xx;
    const dy = point[1] - yy;
    return Math.sqrt(dx * dx + dy * dy);
  }

  setProgrammaticUpdate(isProgrammaticUpdate: boolean) {
    this.isProgrammaticUpdate = isProgrammaticUpdate;
  }
  clear() {
    this.isProgrammaticUpdate = false;
    this.oldFeaturesMap = new Map();
    this.overlapsMap = new Map();
  }

  // 批量更新要素坐标
  private batchUpdateFeatureCoordinates(feature: GeoJSON.Feature, updatePoints: Array<{ oldPoint: [number, number], newPoint: [number, number] }>): GeoJSON.Feature | null {
    if (updatePoints.length === 0) return null;

    let modified = false;
    const newCoords = feature.geometry.coordinates.map(ring => {
      return ring.map(point => {
        const update = updatePoints.find(up =>
          this.isSamePoint(point, up.oldPoint)
        );
        if (update) {
          modified = true;
          return [update.newPoint[0], update.newPoint[1]];
        }
        return point;
      });
    });

    return modified
      ? {
        ...feature,
        geometry: {
          ...feature.geometry,
          coordinates: newCoords
        }
      }
      : null;
  }

  // 批量删除要素坐标
  private batchDeleteFeatureCoordinates(feature: GeoJSON.Feature, deletePoints: [number, number][]): GeoJSON.Feature | null {
    if (deletePoints.length === 0) return null;

    let modified = false;
    const newCoords = feature.geometry.coordinates.map(ring => {
      return ring.filter(point => {
        const shouldDelete = deletePoints.some(dp =>
          point[0] === dp[0] && point[1] === dp[1]
        );
        if (shouldDelete) {
          modified = true;
          return false;
        }
        return true;
      });
    });

    return modified
      ? {
        ...feature,
        geometry: {
          ...feature.geometry,
          coordinates: newCoords
        }
      }
      : null;
  }

  // 批量添加要素坐标
  private batchAddFeatureCoordinates(feature: GeoJSON.Feature, addPoints: [number, number][]): GeoJSON.Feature | null {
    if (addPoints.length === 0) return null;

    let modified = false;
    const newCoords = feature.geometry.coordinates.map(ring => {
      const newRing = [...ring];

      addPoints.forEach(newPoint => {
        // 查找最近的线段并插入节点
        const insertIndex = this.findBestInsertIndex(newRing, newPoint);
        if (insertIndex !== -1) {
          newRing.splice(insertIndex, 0, newPoint);
          modified = true;
        }
      });

      return newRing;
    });

    return modified
      ? {
        ...feature,
        geometry: {
          ...feature.geometry,
          coordinates: newCoords
        }
      }
      : null;
  }

  // 查找最佳插入位置
  private findBestInsertIndex(coords: [number, number][], newPoint: [number, number]): number {
    let minDistance = Infinity;
    let bestInsertIndex = -1;

    for (let i = 0; i < coords.length - 1; i++) {
      const point1 = coords[i];
      const point2 = coords[i + 1];
      const distance = this.pointToSegmentDistance(newPoint, point1, point2);

      if (distance < minDistance && distance < this.options.tolerance) {
        minDistance = distance;
        bestInsertIndex = i + 1;
      }
    }

    return bestInsertIndex;
  }

  // 批量更新要素到draw中
  private batchUpdateFeaturesInDraw(batchUpdates: BatchUpdateRecord[]) {
    if (batchUpdates.length === 0) return;

    this.isProgrammaticUpdate = true;

    // 批量删除旧要素, 添加新要素
    batchUpdates.forEach(update => {
      this.draw.delete(update.featureId);
      this.draw.add(update.updatedFeature);
      this.oldFeaturesMap.set(update.featureId, update.updatedFeature)
    });
    this.isProgrammaticUpdate = false;
  }

}