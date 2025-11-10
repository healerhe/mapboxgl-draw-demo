import distance from '@turf/distance';
import lineIntersect from '@turf/line-intersect';
import nearestPointOnLine from '@turf/nearest-point-on-line';
import booleanIntersects from '@turf/boolean-intersects';
import lineSlice from '@turf/line-slice';
import polygonToLine from '@turf/polygon-to-line';
import { point, polygon, lineString } from '@turf/helpers';
import { cloneDeep } from 'lodash-es';
// 公共工具

// 将多线分解为单线，岛洞polygon转线是多线
export function splitMultiLineToLineStrings(
    multiLineFeature: GeoJSON.Feature<GeoJSON.MultiLineString>
): GeoJSON.Feature<GeoJSON.LineString>[] {
    return multiLineFeature.geometry.coordinates.map((coords) => ({
        type: 'Feature',
        geometry: {
            type: 'LineString',
            coordinates: coords
        },
        properties: {
            ...multiLineFeature['properties']
        }
    }));
}

// 将2个交点之间的部分替换为画线交点之间的部分
export function replaceSegment(
    lineFeature: GeoJSON.Feature<GeoJSON.LineString>,
    a: number,
    b: number,
    newCoords: GeoJSON.Position[]
): GeoJSON.Position[] {
    lineFeature.geometry.coordinates.splice(a + 1, b - a - 1, ...newCoords);
    return lineFeature.geometry.coordinates;
}

// 获取修整交点在修整的面上边界线序号
function getStartBoundaryIndex(pt, lineFeature): number | null {
    const nearest = nearestPointOnLine(lineFeature, point(pt), {
        units: 'kilometers'
    });
    return nearest.properties?.index ?? null;
}

// 把交点排序
function sortIntersectsPoints(
    intersects: GeoJSON.FeatureCollection<GeoJSON.Point>,
    line: GeoJSON.Feature<GeoJSON.LineString>
): GeoJSON.Position[] {
    const sortedPts = intersects.features
        .slice()
        .sort(
            (a, b) =>
                (nearestPointOnLine(line, a).properties.location as number) -
                (nearestPointOnLine(line, b).properties.location as number)
        )
        .map((f) => f.geometry.coordinates);
    return sortedPts;
}

function getLastSegment(
    line: GeoJSON.Feature<GeoJSON.LineString>,
    currentLine: GeoJSON.Feature<GeoJSON.LineString>
): GeoJSON.Feature<GeoJSON.LineString> | null {
    // 添加空值检查
    if (!line?.geometry?.coordinates || line.geometry.coordinates.length < 2) {
        return null;
    }

    const coords = line.geometry.coordinates;

    for (let i = coords.length - 1; i > 0; i--) {
        const segmentCoords = [coords[i - 1], coords[i]];
        const segment = lineString(segmentCoords);

        if (booleanIntersects(segment, currentLine)) {
            return {
                ...line,
                geometry: {
                    ...line.geometry,
                    coordinates: segmentCoords
                }
            };
        }
    }

    return null; // No intersecting segment found
}

function getFirstSegment(
    line: GeoJSON.Feature<GeoJSON.LineString>,
    currentLine: GeoJSON.Feature<GeoJSON.LineString>
): GeoJSON.Feature<GeoJSON.LineString> | null {
    // 添加空值检查
    if (!line || !line.geometry || !line.geometry.coordinates || line.geometry.coordinates.length < 2) {
        return null;
    }

    const coords = line.geometry.coordinates;

    for (let i = 0; i < coords.length - 1; i++) {
        const segmentCoords = [coords[i], coords[i + 1]];
        const segment = lineString(segmentCoords);

        if (booleanIntersects(segment, currentLine)) {
            return {
                ...line,
                geometry: {
                    ...line.geometry,
                    coordinates: segmentCoords
                }
            };
        }
    }

    return null; // No intersecting segment found
}
function isSameDirectionByVectors(originLine, fixedLine): boolean {
    const intersects = lineIntersect(originLine, fixedLine);
    const points = intersects.features;

    // 1 找出最靠近originLine起点和终点的两个点
    const projectionsOnOrigin = points.map((pt) => {
        const proj = nearestPointOnLine(originLine, pt);
        const { index, location } = proj.properties!;
        return {
            point: pt,
            index,
            location
        };
    }) as any;

    // 起点最近：index 最小 + location 最小
    const startProj = projectionsOnOrigin.reduce((min, curr) => {
        if (curr.index < min.index || (curr.index === min.index && curr.location < min.location)) {
            return curr;
        }
        return min;
    });

    // 终点最近：index 最大 + location 最大
    const endProj = projectionsOnOrigin.reduce((max, curr) => {
        if (curr.index > max.index || (curr.index === max.index && curr.location > max.location)) {
            return curr;
        }
        return max;
    });

    // 2 再将这两个点投射到 fixedLine 上，判断先后顺序
    const projStartOnFixed = nearestPointOnLine(fixedLine, startProj.point);
    const projEndOnFixed = nearestPointOnLine(fixedLine, endProj.point);

    const startIndex = projStartOnFixed.properties.index as number;
    const startLoc = projStartOnFixed.properties.location as number;
    const endIndex = projEndOnFixed.properties.index as number;
    const endLoc = projEndOnFixed.properties.location as number;

    // 3 判断顺序
    return startIndex < endIndex || (startIndex === endIndex && startLoc <= endLoc);
}

// 修整面逻辑

// 获得（1个完整面）完全替换线段后的边线坐标信息
function geTrimedBoundaryCoords(
    A: [number, number],
    B: [number, number],
    line: GeoJSON.Feature<GeoJSON.LineString>,
    boundary: GeoJSON.Feature<GeoJSON.LineString>
): GeoJSON.Position[] {
    let coords;
    const segment = lineSlice(point(A), point(B), line);
    if (segment.geometry.coordinates.length < 2) return [];

    const segmentCoords = [...segment.geometry.coordinates];
    segmentCoords[0] = A;
    segmentCoords[segmentCoords.length - 1] = B;
    segment.geometry.coordinates = segmentCoords;

    const startIndexA = getStartBoundaryIndex(A, boundary);
    const startIndexB = getStartBoundaryIndex(B, boundary);
    if (startIndexA === null || startIndexB === null) return [];

    if (startIndexA === startIndexB) {
        const pointC = point(boundary.geometry.coordinates[startIndexA]);
        const distA = distance(point(A), pointC);
        const distB = distance(point(B), pointC);
        if (distA > distB) segmentCoords.reverse();
        boundary.geometry.coordinates.splice(startIndexA + 1, 0, ...segmentCoords);
        coords = boundary.geometry.coordinates;
    } else {
        coords = replaceSegment(boundary, startIndexA, startIndexB + 1, segmentCoords);
    }
    return coords ?? [];
}

// 获得替换之后的面
export function getTrimedSinglePolygon(
    line: GeoJSON.Feature<GeoJSON.LineString>,
    poly: GeoJSON.Feature<GeoJSON.Polygon>
): GeoJSON.Feature<GeoJSON.Polygon> | null {
    let newPoly;
    const intersectPoly = cloneDeep(poly);
    // 只取面的第一层，岛洞内部不考虑
    intersectPoly.geometry.coordinates = [intersectPoly.geometry.coordinates[0]];
    const polyBoundaryOutline = polygonToLine(intersectPoly) as any;
    const intersects = lineIntersect(line, intersectPoly);
    if (intersects.features.length < 2) return null;
    const sortedPts = sortIntersectsPoints(intersects, line);
    const polyBoundary: GeoJSON.Feature<GeoJSON.MultiLineString> | GeoJSON.Feature<GeoJSON.LineString> = polygonToLine(
        poly
    ) as any;
    let startPoint = sortedPts[0];
    let endPoint = sortedPts[sortedPts.length - 1];

    const isReverse = !isSameDirectionByVectors(polyBoundaryOutline, line);
    isReverse && line.geometry.coordinates.reverse();

    const lastSegement = getLastSegment(line, polyBoundaryOutline as any);
    const firstSegement = getFirstSegment(line, polyBoundaryOutline as any);
    if (lastSegement === null || firstSegement === null) {
        return null;
    }
    const firstIntersects = lineIntersect(firstSegement, polyBoundaryOutline);
    const firstSortedPts = sortIntersectsPoints(firstIntersects, polyBoundaryOutline);
    startPoint = firstSortedPts[0];
    const lastIntersects = lineIntersect(lastSegement, polyBoundaryOutline);
    const lastSortedPts = sortIntersectsPoints(lastIntersects, polyBoundaryOutline);
    endPoint = lastSortedPts[lastSortedPts.length - 1];

    if (polyBoundary?.geometry?.type === 'LineString') {
        const coords = geTrimedBoundaryCoords(
            startPoint as [number, number],
            endPoint as [number, number],
            line,
            polyBoundary as GeoJSON.Feature<GeoJSON.LineString>
        );
        newPoly = polygon([coords]);
    }
    // 岛洞
    if (polyBoundary.geometry.type === 'MultiLineString') {
        const lines = splitMultiLineToLineStrings(polyBoundary as GeoJSON.Feature<GeoJSON.MultiLineString>);
        const polyCoords: any[] = [];
        lines.forEach((l, idx) => {
            if (idx === 0) {
                if (!sortedPts.length) {
                    polyCoords[idx] = l.geometry.coordinates;
                }
                const coords = geTrimedBoundaryCoords(
                    startPoint as [number, number],
                    endPoint as [number, number],
                    line,
                    l
                );
                polyCoords[idx] = coords;
            } else {
                polyCoords[idx] = l.geometry.coordinates;
            }
        });
        newPoly = polygon(polyCoords);
    }
    return newPoly;
}

// 修整线逻辑

export function getTrimedSingleLineCoords(
    fixLine: GeoJSON.Feature<GeoJSON.LineString>,
    currentLine: GeoJSON.Feature<GeoJSON.LineString>
): any[] | null {
    const intersects = lineIntersect(fixLine, currentLine);
    if (intersects.features.length < 2) {
        return null;
    }
    // 按在当前折线上出现的顺序排序

    const sortedPts = sortIntersectsPoints(intersects, fixLine);
    let A = sortedPts[0];
    let B = sortedPts[sortedPts.length - 1];

    const isReverse = !isSameDirectionByVectors(currentLine, fixLine);
    isReverse && fixLine.geometry.coordinates.reverse();

    const firstSegement = getFirstSegment(fixLine, currentLine);
    const lastSegement = getLastSegment(fixLine, currentLine);
    if (lastSegement === null || firstSegement === null) {
        return null;
    }
    const firstIntersects = lineIntersect(firstSegement, currentLine);
    const firstSortedPts = sortIntersectsPoints(firstIntersects, currentLine);
    A = firstSortedPts[0];
    const lastIntersects = lineIntersect(lastSegement, currentLine);
    const lastSortedPts = sortIntersectsPoints(lastIntersects, currentLine);
    B = lastSortedPts[lastSortedPts.length - 1];
    const segment = lineSlice(point(A), point(B), fixLine).geometry.coordinates;
    segment[0] = A;
    segment[segment.length - 1] = B;

    const startIndexA = getStartBoundaryIndex(A, currentLine);
    const startIndexB = getStartBoundaryIndex(B, currentLine);
    if (startIndexA === null || startIndexB === null) return null;

    // 新的坐标序列
    const newCoords = replaceSegment(currentLine, startIndexA, startIndexB + 1, segment);
    return newCoords;
}
