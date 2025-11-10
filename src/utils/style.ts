/**
 * 此文件参考：https://github.com/mapbox/mapbox-gl-draw/blob/main/src/lib/theme.js
 */

/**
 * @description 拖动节点时，点击节点，点的是这个图层上的点
 * @param {number} value
 * @return {number | Express} number or Express
 */
const getVertexStyle = (): any[] => {
    return [
        {
            id: 'gl-draw-vertex-active',
            type: 'circle',
            filter: ['all', ['==', 'meta', 'vertex'], ['==', 'active', 'true']],
            paint: {
                'circle-radius': 8,
                'circle-color': '#ff6b6b',
                'circle-stroke-width': 3,
                'circle-stroke-color': '#ffffff'
            }
        },
        {
            id: 'gl-draw-vertex-inactive',
            type: 'circle',
            filter: ['all', ['==', 'meta', 'vertex'], ['==', 'active', 'false']],
            paint: {
                'circle-radius': 6,
                'circle-color': '#3bb2d0',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff'
            }
        }
    ];
}

/**
 * @description 拖动节点时，点击中间点，点的是这个图层上的点
 * @param {number} value
 * @return {number | Express} number or Express
 */
const getMidpointStyle = (): any[] => {
    return [
        {
            id: 'gl-draw-midpoint-active',
            type: 'circle',
            filter: ['all', ['==', 'meta', 'midpoint'], ['==', 'active', 'true']],
            paint: {
                'circle-radius': 6,
                'circle-color': '#ff6b6b',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff'
            }
        },
        {
            id: 'gl-draw-midpoint-inactive',
            type: 'circle',
            filter: ['all', ['==', 'meta', 'midpoint'], ['==', 'active', 'false']],
            paint: {
                'circle-radius': 4,
                'circle-color': '#3bb2d0',
                'circle-stroke-width': 1,
                'circle-stroke-color': '#ffffff'
            }
        }
    ];
};

/**
 * @description 面要素样式
 * @param {number} value
 * @return {number | Express} number or Express
 */
const getPolygonStyle = (): any[] => {
    return [
        {
            id: 'gl-draw-polygon-fill',
            type: 'fill',
            filter: ['all', ['==', '$type', 'Polygon']],
            paint: {
                'fill-color': '#fbb03b',
                'fill-opacity': 0 // 完全透明，只用于点击检测
            }
        },
        {
            id: 'gl-draw-polygon-fill-active',
            type: 'fill',
            filter: ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'true']],
            paint: {
                'fill-color': '#ff6b6b',
                'fill-opacity': 0 // 完全透明，只用于点击检测
            }
        },
        {
            id: 'gl-draw-polygon-stroke',
            type: 'line',
            filter: ['all', ['==', '$type', 'Polygon']],
            paint: {
                'line-color': '#fbb03b',
                'line-width': 3, // 增加线宽，提高选择灵敏度
                'line-opacity': 0.9
            }
        },
        {
            id: 'gl-draw-polygon-stroke-active',
            type: 'line',
            filter: ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'true']],
            paint: {
                'line-color': '#ff6b6b',
                'line-width': 4,
                'line-opacity': 1
            }
        }
    ];
};

/**
 * @description 线要素样式
 * @param {number} value
 * @return {number | Express} number or Express
 */
const getLineStyle = (): any[] => {
    return [
        {
            id: 'gl-draw-line-fill',
            type: 'fill',
            filter: ['all', ['==', '$type', 'LineString']],
            paint: {
                'fill-color': '#3bb2d0',
                'fill-opacity': 0 // 完全透明，只用于点击检测
            }
        },
        {
            id: 'gl-draw-line-fill-active',
            type: 'fill',
            filter: ['all', ['==', '$type', 'LineString'], ['==', 'active', 'true']],
            paint: {
                'fill-color': '#ff6b6b',
                'fill-opacity': 0 // 完全透明，只用于点击检测
            }
        },
        {
            id: 'gl-draw-line',
            type: 'line',
            filter: ['all', ['==', '$type', 'LineString']],
            paint: {
                'line-color': '#3bb2d0',
                'line-width': 4, // 增加线宽，提高选择灵敏度
                'line-opacity': 0.9
            }
        },
        {
            id: 'gl-draw-line-active',
            type: 'line',
            filter: ['all', ['==', '$type', 'LineString'], ['==', 'active', 'true']],
            paint: {
                'line-color': '#ff6b6b',
                'line-width': 5,
                'line-opacity': 1
            }
        }
    ];
};

/**
 * @description 点要素显示为circle图层选中状态样式
 * @param {number} value
 * @return {number | Express} number or Express
 */
const getCircleStyle = (): any[] => {
    return [
        {
            id: 'gl-draw-point',
            type: 'circle',
            filter: ['all', ['==', '$type', 'Point']],
            paint: {
                'circle-radius': 6, // 增加点半径
                'circle-color': '#3bb2d0',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff'
            }
        },
        {
            id: 'gl-draw-point-active',
            type: 'circle',
            filter: ['all', ['==', '$type', 'Point']],
            paint: {
                'circle-radius': 6, // 增加点半径
                'circle-color': '#3bb2d0',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff'
            }
        }
    ];
};

export const DrawStyles = [...getPolygonStyle(), ...getLineStyle(), ...getCircleStyle(), ...getMidpointStyle(), ...getVertexStyle()];