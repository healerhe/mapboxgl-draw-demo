import type { Feature } from 'geojson';

export interface TopoIndex {
  vertexToFeatures: Map<string, Set<string | number>>;
  vertexMap: Map<string, Array<{ featureId: string | number; coordIndex: number }>>;
}

export interface VertexChange {
  oldCoord: [number, number];
  newCoord: [number, number];
  featureId: string | number;
  coordIndex: number;
}

// 坐标是否相等（使用容差）
function coordinatesEqual(coord1: [number, number], coord2: [number, number], tolerance: number = 1e-10): boolean {
  return Math.abs(coord1[0] - coord2[0]) < tolerance && 
         Math.abs(coord1[1] - coord2[1]) < tolerance;
}

// 固定精度的坐标 key
function coordToKey(coord: [number, number], precision: number = 10): string {
  return `${coord[0].toFixed(precision)},${coord[1].toFixed(precision)}`;
}

// 获取要素坐标
export function getCoordinates(feat: any): [number, number][] | null {
  if (!feat?.geometry) return null;
  
  const { type, coordinates } = feat.geometry;
  
  if (type === 'LineString') {
    return coordinates as [number, number][];
  } else if (type === 'Polygon') {
    return coordinates[0] as [number, number][]; // 外环
  } else if (type === 'MultiLineString') {
    return coordinates.flat() as [number, number][];
  } else if (type === 'MultiPolygon') {
    return coordinates[0][0] as [number, number][];
  }
  
  return null;
}

// 构建拓扑索引
export function buildTopoIndex(features: any[]): TopoIndex {
  const vertexToFeatures = new Map<string, Set<string | number>>();
  const vertexMap = new Map<string, Array<{ featureId: string | number; coordIndex: number }>>();

  features.forEach(feat => {
    if (!feat.id) return;
    const coords = getCoordinates(feat);
    if (!coords) return;

    coords.forEach((coord, i) => {
      if (!Array.isArray(coord) || coord.length < 2) return;
      const key = coordToKey([coord[0], coord[1]], 8);
      
      if (!vertexToFeatures.has(key)) {
        vertexToFeatures.set(key, new Set());
        vertexMap.set(key, []);
      }
      
      vertexToFeatures.get(key)!.add(feat.id);
      vertexMap.get(key)!.push({ featureId: feat.id, coordIndex: i });
    });
  });

  return { vertexToFeatures, vertexMap };
}

// 更新共享顶点
export function updateSharedVertices(
  features: any[],
  oldCoord: [number, number],
  newCoord: [number, number],
  vertexToFeatures: Map<string, Set<string | number>>
): any[] {
  // 使用高精度 key 进行匹配
  const oldKey = coordToKey(oldCoord, 8);
  
  let featureIds: (string | number)[] = [];

  if (vertexToFeatures.has(oldKey)) {
    featureIds = Array.from(vertexToFeatures.get(oldKey)!);
  } else {
    // 如果精确匹配失败，使用容差匹配
    const matchedKey = findClosestVertexKey(vertexToFeatures, oldCoord, 1e-5);
    if (matchedKey) {
      featureIds = Array.from(vertexToFeatures.get(matchedKey)!);
    }
  }

  if (featureIds.length === 0) return features;

  return features.map(feat => {
    if (!featureIds.includes(feat.id)) return feat;

    const coords = getCoordinates(feat);
    if (!coords) return feat;

    // 查找匹配的顶点索引（使用容差）
    let matchedIndex = -1;
    const tolerance = 1e-6;

    for (let i = 0; i < coords.length; i++) {
      const coord = coords[i];
      if (coordinatesEqual([coord[0], coord[1]], oldCoord, tolerance)) {
        matchedIndex = i;
        break;
      }
    }

    if (matchedIndex === -1) return feat;

    const newCoords = coords.map((c, i) => i === matchedIndex ? newCoord : c);

    return {
      ...feat,
      geometry: {
        ...feat.geometry,
        coordinates: feat.geometry.type === 'Polygon' ? [newCoords] : newCoords
      }
    };
  });
}

function findClosestVertexKey(
  vertexToFeatures: Map<string, Set<string | number>>,
  targetCoord: [number, number],
  tolerance: number = 1e-5
): string | null {
  // 首先尝试精确匹配（使用高精度 key）
  const exactKey = coordToKey(targetCoord, 8);
  if (vertexToFeatures.has(exactKey)) {
    return exactKey;
  }
  
  // 然后使用容差匹配
  for (const [key, _] of vertexToFeatures) {
    const [lng, lat] = key.split(',').map(Number);
    if (coordinatesEqual([lng, lat], targetCoord, tolerance)) {
      return key;
    }
  }
  
  return null;
}

// 检测顶点变化
export function detectVertexChanges(
  oldFeatures: any[],
  newFeatures: any[]
): VertexChange[] {
  const changes: VertexChange[] = [];

  // 创建旧要素的索引映射
  const oldFeatureMap = new Map<string | number, any>();
  oldFeatures.forEach(feat => {
    if (feat.id) oldFeatureMap.set(feat.id, feat);
  });

  newFeatures.forEach(newFeat => {
    const oldFeat = oldFeatureMap.get(newFeat.id);
    if (!oldFeat) return; // 新增的要素

    const oldCoords = getCoordinates(oldFeat);
    const newCoords = getCoordinates(newFeat);

    if (!oldCoords || !newCoords) return;

    // 比较坐标数组
    for (let i = 0; i < Math.min(oldCoords.length, newCoords.length); i++) {
      const oldCoord = oldCoords[i];
      const newCoord = newCoords[i];
      
      // 检查坐标是否有显著变化
      if (!coordinatesEqual([oldCoord[0], oldCoord[1]], [newCoord[0], newCoord[1]], 1e-8)) {
        changes.push({
          oldCoord: [oldCoord[0], oldCoord[1]],
          newCoord: [newCoord[0], newCoord[1]],
          featureId: newFeat.id,
          coordIndex: i
        });
      }
    }
  });

  return changes;
}