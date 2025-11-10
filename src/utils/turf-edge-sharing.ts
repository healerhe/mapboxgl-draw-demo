import * as turf from '@turf/turf';

// 共边检测结果
export interface TurfEdgeSharingResult {
    hasSharedEdge: boolean;
    sharedLength: number; // 共边长度（米）
    sharedSegments: any[]; // 共边线段集合
    distance: number; // 最近距离（米）
    intersection: any | null; // 交集几何
}

// 使用 Turf.js 检测两个要素是否共边
export function detectEdgeSharingWithTurf(
    feature1: any,
    feature2: any
): TurfEdgeSharingResult {
    try {
        // 转换为 Turf.js 格式
        const turfFeature1 = turf.clone(feature1);
        const turfFeature2 = turf.clone(feature2);

        // 计算交集
        let intersection: any = null;
        try {
            intersection = turf.intersect(turfFeature1, turfFeature2);
        } catch (error) {
            // 如果相交计算失败，可能是要素不相交
            intersection = null;
        }

        // 计算距离
        let distance = Infinity;
        try {
            distance = turf.distance(
                turf.centerOfMass(turfFeature1),
                turf.centerOfMass(turfFeature2)
            ) * 1000; // 转换为米
        } catch (error) {
            // 如果距离计算失败，使用边界距离
            try {
                const bbox1 = turf.bbox(turfFeature1);
                const bbox2 = turf.bbox(turfFeature2);
                // 简单的边界框距离计算
                const center1 = turf.centerOfMass(turf.bboxPolygon(bbox1));
                const center2 = turf.centerOfMass(turf.bboxPolygon(bbox2));
                distance = turf.distance(center1, center2) * 1000;
            } catch (error) {
                distance = 1000; // 默认距离
            }
        }

        // 检测共边：通过计算边界线的交集
        let sharedLength = 0;
        let sharedSegments: any[] = [];
        let hasSharedEdge = false;

        try {
            // 获取两个要素的边界
            const boundary1 = getFeatureBoundary(turfFeature1);
            const boundary2 = getFeatureBoundary(turfFeature2);

            if (boundary1 && boundary2) {
                // 计算边界交集
                try {
                    const boundaryIntersection = turf.lineIntersect(boundary1, boundary2);

                    if (boundaryIntersection && boundaryIntersection.features.length > 0) {
                        // 计算交点构成的线段长度
                        for (const intersectionFeature of boundaryIntersection.features) {
                            if (intersectionFeature.geometry.type === 'Point') {
                                // 单个交点，检查是否在边界上
                                const point = intersectionFeature;
                                // 这种情况需要特殊处理
                            } else if (intersectionFeature.geometry.type === 'MultiPoint') {
                                // 多个交点
                                const points = intersectionFeature.geometry.coordinates;
                                if (points.length >= 2) {
                                    // 创建线段
                                    const segment = turf.lineString(points);
                                    const length = turf.length(segment) * 1000; // 转换为米
                                    sharedLength += length;
                                    sharedSegments.push(segment);
                                }
                            }
                        }
                    }

                    // 更精确的方法：使用 lineOverlap 计算线段重叠
                    const overlaps = turf.lineOverlap(boundary1, boundary2);
                    if (overlaps && overlaps.features.length > 0) {
                        for (const overlapFeature of overlaps.features) {
                            const length = turf.length(overlapFeature) * 1000; // 转换为米
                            sharedLength += length;
                            sharedSegments.push(overlapFeature);
                        }
                    }
                } catch (error) {
                    console.warn('边界交集计算失败:', error);
                }
            }
        } catch (error) {
            console.warn('边界提取失败:', error);
        }

        // 判断是否有共边（共享长度大于阈值）
        const lengthThreshold = 1; // 1米作为共边阈值
        hasSharedEdge = sharedLength > lengthThreshold;

        // 如果有交集且交集是线或点，也认为是共边
        if (intersection && intersection.geometry) {
            if (intersection.geometry.type === 'LineString' ||
                intersection.geometry.type === 'MultiLineString' ||
                intersection.geometry.type === 'Point' ||
                intersection.geometry.type === 'MultiPoint') {
                hasSharedEdge = true;
            }
        }

        return {
            hasSharedEdge,
            sharedLength,
            sharedSegments,
            distance,
            intersection
        };
    } catch (error) {
        console.error('Turf 共边检测出错:', error);
        return {
            hasSharedEdge: false,
            sharedLength: 0,
            sharedSegments: [],
            distance: Infinity,
            intersection: null
        };
    }
}

// 获取要素边界线
function getFeatureBoundary(feature: any): any {
    if (!feature?.geometry) return null;

    const { type, coordinates } = feature.geometry;

    if (type === 'Polygon') {
        // 面要素的边界是外环
        const ring = coordinates[0];
        return turf.lineString(ring);
    } else if (type === 'MultiPolygon') {
        // 多面要素的边界
        const boundaries = [];
        for (const polygon of coordinates) {
            const ring = polygon[0];
            boundaries.push(turf.lineString(ring));
        }
        if (boundaries.length === 1) {
            return boundaries[0];
        } else {
            return turf.multiLineString(boundaries.map(b => b.geometry.coordinates));
        }
    } else if (type === 'LineString') {
        // 线要素本身就是边界
        return feature;
    } else if (type === 'MultiLineString') {
        // 多线要素
        return turf.multiLineString(coordinates);
    }

    return null;
}

// 批量检测共边
export function detectMultipleEdgeSharingWithTurf(
    targetFeature: any,
    otherFeatures: any[]
): Array<{ feature: any; result: TurfEdgeSharingResult }> {
    return otherFeatures.map(feature => ({
        feature,
        result: detectEdgeSharingWithTurf(targetFeature, feature)
    }));
}

// 检测要素是否与集合中任何要素共边
export function hasEdgeSharingWithAnyUsingTurf(
    targetFeature: any,
    featureCollection: any[]
): { hasSharing: boolean; sharingFeatures: any[] } {
    const sharingFeatures: any[] = [];

    for (const feature of featureCollection) {
        if (feature.id !== targetFeature.id) {
            const result = detectEdgeSharingWithTurf(targetFeature, feature);
            if (result.hasSharedEdge) {
                sharingFeatures.push({
                    feature,
                    result
                });
            }
        }
    }

    return {
        hasSharing: sharingFeatures.length > 0,
        sharingFeatures
    };
}

// 计算要素集合中所有共边对
export function findAllEdgeSharingPairs(
    features: any[]
): Array<{ feature1: any; feature2: any; result: TurfEdgeSharingResult }> {
    const pairs: Array<{ feature1: any; feature2: any; result: TurfEdgeSharingResult }> = [];

    for (let i = 0; i < features.length; i++) {
        for (let j = i + 1; j < features.length; j++) {
            const result = detectEdgeSharingWithTurf(features[i], features[j]);
            if (result.hasSharedEdge) {
                pairs.push({
                    feature1: features[i],
                    feature2: features[j],
                    result
                });
            }
        }
    }

    return pairs;
}