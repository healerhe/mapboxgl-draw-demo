import { cloneDeep } from 'lodash-es'

export interface CoordinateChange {
  type: 'added' | 'updated' | 'deleted';
  oldCoord?: [number, number];
  newCoord?: [number, number];
  index: number;
  oldIndex?: number;
  distance?: number; // 更新点的移动距离（米）
}

export interface FeatureCoordinateDiff {
  added: CoordinateChange[];
  updated: CoordinateChange[];
  deleted: CoordinateChange[];
  hasChanges: boolean;
  summary: {
    totalAdded: number;
    totalUpdated: number;
    totalDeleted: number;
    totalChanges: number;
  };
}

// 计算两点之间的距离（米）
function calculateDistance(coord1: [number, number], coord2: [number, number]): number {
  const R = 6371e3; // 地球半径（米）
  const φ1 = coord1[1] * Math.PI / 180;
  const φ2 = coord2[1] * Math.PI / 180;
  const Δφ = (coord2[1] - coord1[1]) * Math.PI / 180;
  const Δλ = (coord2[0] - coord1[0]) * Math.PI / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) *
    Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

// 高精度坐标是否相等（使用更严格的容差）
function preciseCoordinatesEqual(
  coord1: [number, number],
  coord2: [number, number],
  tolerance: number = 1e-12
): boolean {
  return Math.abs(coord1[0] - coord2[0]) < tolerance &&
    Math.abs(coord1[1] - coord2[1]) < tolerance;
}

// 生成高精度坐标 key（保留更多小数位）
function preciseCoordToKey(coord: [number, number], precision: number = 15): string {
  return `${coord[0].toFixed(precision)},${coord[1].toFixed(precision)}`;
}

// 使用哈希表快速匹配坐标
function createCoordinateIndex(coordinates: [number, number][], tolerance: number = 1e-10) {
  const index = new Map<string, Array<{ coord: [number, number]; index: number }>>();

  coordinates.forEach((coord, i) => {
    const key = preciseCoordToKey(coord, 10); // 使用10位精度作为索引
    if (!index.has(key)) {
      index.set(key, []);
    }
    index.get(key)!.push({ coord, index: i });
  });

  return index;
}

// 高精度坐标差异计算
export function calculatePreciseCoordinateChanges(
  oldCoordinates: [number, number][],
  newCoordinates: [number, number][],
  tolerance: number = 1e-12
): CoordinateChange[] {
  const changes: CoordinateChange[] = [];

  // 创建旧坐标的索引
  const oldIndex = createCoordinateIndex(oldCoordinates);
  const oldCoords = [...oldCoordinates];
  const newCoords = [...newCoordinates];

  // 使用动态规划算法（考虑高精度）
  const m = oldCoords.length;
  const n = newCoords.length;

  // 创建 DP 表
  const dp: number[][] = Array(m + 1).fill(0).map(() => Array(n + 1).fill(0));

  // 初始化 DP 表
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  // 填充 DP 表（使用高精度比较）
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (preciseCoordinatesEqual(oldCoords[i - 1], newCoords[j - 1], tolerance)) {
        dp[i][j] = dp[i - 1][j - 1]; // 相同，无操作
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,     // 删除
          dp[i][j - 1] + 1,     // 插入
          dp[i - 1][j - 1] + 1  // 替换
        );
      }
    }
  }

  // 回溯找出具体变化
  let i = m, j = n;
  const operations: Array<{
    type: 'delete' | 'insert' | 'match' | 'substitute';
    oldIndex?: number;
    newIndex?: number;
  }> = [];

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && preciseCoordinatesEqual(oldCoords[i - 1], newCoords[j - 1], tolerance)) {
      operations.unshift({ type: 'match', oldIndex: i - 1, newIndex: j - 1 });
      i--;
      j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      operations.unshift({ type: 'substitute', oldIndex: i - 1, newIndex: j - 1 });
      i--;
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      operations.unshift({ type: 'delete', oldIndex: i - 1 });
      i--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      operations.unshift({ type: 'insert', newIndex: j - 1 });
      j--;
    } else {
      operations.unshift({ type: 'match', oldIndex: i - 1, newIndex: j - 1 });
      i--;
      j--;
    }
  }

  // 转换操作为坐标变化
  let oldIndexCounter = 0;
  let newIndexCounter = 0;

  operations.forEach(op => {
    switch (op.type) {
      case 'insert':
        changes.push({
          type: 'added',
          newCoord: newCoords[op.newIndex!],
          index: op.newIndex!,
          oldIndex: undefined
        });
        newIndexCounter++;
        break;

      case 'delete':
        changes.push({
          type: 'deleted',
          oldCoord: oldCoords[op.oldIndex!],
          index: op.oldIndex!,
          oldIndex: op.oldIndex
        });
        oldIndexCounter++;
        break;

      case 'substitute':
        const distance = calculateDistance(oldCoords[op.oldIndex!], newCoords[op.newIndex!]);
        changes.push({
          type: 'updated',
          oldCoord: oldCoords[op.oldIndex!],
          newCoord: newCoords[op.newIndex!],
          index: op.newIndex!,
          oldIndex: op.oldIndex,
          distance // 添加移动距离
        });
        oldIndexCounter++;
        newIndexCounter++;
        break;

      case 'match':
        oldIndexCounter++;
        newIndexCounter++;
        break;
    }
  });

  return changes;
}

// 简化版本 - 适用于高精度坐标
export function simplePreciseCoordinateDiff(
  oldCoordinates: [number, number][],
  newCoordinates: [number, number][]
): CoordinateChange[] {
  const changes: CoordinateChange[] = [];

  // 使用 Map 存储坐标及其索引
  const oldCoordMap = new Map<string, { coord: [number, number]; index: number; key: string }>();
  oldCoordinates.forEach((coord, index) => {
    const key = preciseCoordToKey(coord, 10);
    oldCoordMap.set(key, { coord, index, key });
  });

  const newCoordMap = new Map<string, { coord: [number, number]; index: number; key: string }>();
  newCoordinates.forEach((coord, index) => {
    const key = preciseCoordToKey(coord, 10);
    newCoordMap.set(key, { coord, index, key });
  });

  // 检测删除的坐标
  for (const [key, oldItem] of oldCoordMap) {
    if (!newCoordMap.has(key)) {
      changes.push({
        type: 'deleted',
        oldCoord: oldItem.coord,
        index: oldItem.index,
        oldIndex: oldItem.index
      });
    }
  }

  // 检测新增和更新的坐标
  for (const [key, newItem] of newCoordMap) {
    const oldItem = oldCoordMap.get(key);
    if (!oldItem) {
      // 新增坐标
      changes.push({
        type: 'added',
        newCoord: newItem.coord,
        index: newItem.index,
        oldIndex: undefined
      });
    } else if (oldItem.index !== newItem.index) {
      // 坐标位置改变
      const distance = calculateDistance(oldItem.coord, newItem.coord);
      changes.push({
        type: 'updated',
        oldCoord: oldItem.coord,
        newCoord: newItem.coord,
        index: newItem.index,
        oldIndex: oldItem.index,
        distance
      });
    }
  }

  // 处理位置未变但坐标值有微小差异的情况（超出了容差范围）
  for (let i = 0; i < Math.min(oldCoordinates.length, newCoordinates.length); i++) {
    if (!preciseCoordinatesEqual(oldCoordinates[i], newCoordinates[i], 1e-10)) {
      // 检查这个变化是否已经在结果中
      const existingUpdate = changes.find(change =>
        change.type === 'updated' &&
        change.oldIndex === i &&
        change.index === i
      );

      if (!existingUpdate) {
        const distance = calculateDistance(oldCoordinates[i], newCoordinates[i]);
        changes.push({
          type: 'updated',
          oldCoord: oldCoordinates[i],
          newCoord: newCoordinates[i],
          index: i,
          oldIndex: i,
          distance
        });
      }
    }
  }

  return changes;
}

// 计算要素坐标差异（高精度版本）
export function calculatePreciseFeatureCoordinateDiff(
  oldFeature: any,
  newFeature: any,
  tolerance: number = 1e-12
): FeatureCoordinateDiff {
  // 获取旧要素的坐标
  const oldCoords = getFeatureCoordinates(oldFeature);
  // 获取新要素的坐标
  const newCoords = getFeatureCoordinates(newFeature);

  if (!oldCoords || !newCoords) {
    const emptyResult: FeatureCoordinateDiff = {
      added: [],
      updated: [],
      deleted: [],
      hasChanges: false,
      summary: {
        totalAdded: 0,
        totalUpdated: 0,
        totalDeleted: 0,
        totalChanges: 0
      }
    };
    return emptyResult;
  }

  // 计算坐标变化
  const changes = calculatePreciseCoordinateChanges(oldCoords, newCoords, tolerance);

  // 分类变化类型
  const added = changes.filter(change => change.type === 'added');
  const updated = changes.filter(change => change.type === 'updated');
  const deleted = changes.filter(change => change.type === 'deleted');

  return {
    added,
    updated,
    deleted,
    hasChanges: changes.length > 0,
    summary: {
      totalAdded: added.length,
      totalUpdated: updated.length,
      totalDeleted: deleted.length,
      totalChanges: changes.length
    }
  };
}

// 获取要素坐标（支持多种几何类型）
function getFeatureCoordinates(feature: any): [number, number][] | null {
  if (!feature?.geometry) return null;

  const { type, coordinates } = feature.geometry;

  if (type === 'Point') {
    return [coordinates as [number, number]];
  } else if (type === 'LineString') {
    return coordinates as [number, number][];
  } else if (type === 'Polygon') {
    // 返回外环坐标
    return coordinates[0] as [number, number][];
  } else if (type === 'MultiPoint') {
    return coordinates as [number, number][];
  } else if (type === 'MultiLineString') {
    // 返回第一个线串的坐标
    return coordinates[0] as [number, number][];
  } else if (type === 'MultiPolygon') {
    // 返回第一个多边形的外环坐标
    return coordinates[0][0] as [number, number][];
  }

  return null;
}