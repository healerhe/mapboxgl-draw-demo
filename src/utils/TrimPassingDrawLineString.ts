import mapboxGlDrawPassingMode from 'mapbox-gl-draw-passing-mode-v1';
import DrawLineStringMode from './DrawLineStringMode';
import * as Constants from "@mapbox/mapbox-gl-draw/src/constants";
import createVertex from "@mapbox/mapbox-gl-draw/src/lib/create_vertex";

const passingLineMode = mapboxGlDrawPassingMode(DrawLineStringMode);

const onStop = passingLineMode.onStop;
const onSetup = passingLineMode.onSetup;
const onClick = passingLineMode.onClick;
// const toDisplayFeatures = passingLineMode.toDisplayFeatures;

let lastClickTime = 0;
let lastClickPosition: { x: number; y: number } | null = null;

const TrimPassingDrawLineString = {
    ...passingLineMode
};
let state;

TrimPassingDrawLineString.onSetup = function (opts): any {
    state = onSetup.call(this, opts);
    state.completed = false;
    lastClickTime = 0;
    lastClickPosition = null;
    console.log('opts', opts, state)
    // 如果有选中的要素ID，保存到state中
    if (opts && opts.featureId) {
        state.selectedFeatureIds = [opts.featureId];
    }
    return state;
};

function isSamePosition(pos1: { x: number; y: number }, pos2: { x: number; y: number }, tolerance: number): boolean {
    return Math.abs(pos1.x - pos2.x) < tolerance && Math.abs(pos1.y - pos2.y) < tolerance;
}

TrimPassingDrawLineString.onClick = function (opts, e): void {
    const currentTime = Date.now();
    const currentPosition = { x: e.lngLat.lng, y: e.lngLat.lat };

    const isDoubleClick =
        currentTime - lastClickTime < 300 &&
        lastClickPosition &&
        isSamePosition(lastClickPosition, currentPosition, 0.0001);

    // 如果是右键点击，完成当前绘制
    if (e.originalEvent.button === 2) {
        state.completed = true;
        onClick.call(this, opts, e);
        this.changeMode('simple_select', { featureIds: [state.line.id] });
        return;
    }

    // 如果是双击，结束绘制
    if (isDoubleClick || e.originalEvent.button === 2) {
        state.completed = true;
    }

    lastClickTime = currentTime;
    lastClickPosition = currentPosition;

    onClick.call(this, opts, e);
};

TrimPassingDrawLineString.onStop = function (startOpts): any {
    console.log('startOpts', startOpts)

    // 防止递归调用 - 添加执行标志
    if (state && startOpts && typeof startOpts.callBack.callBack === 'function' && !startOpts._executing) {

        const originalCallback = startOpts.callBack.callBack;
        startOpts.callBack = (line): void => {
            originalCallback(line, state.completed ?? false);
            // 回调执行完成后清除标志
            startOpts._executing = false;
        };
    }
    // 只有在没有执行中的回调时才调用 onStop
    if (!startOpts || !startOpts._executing) {
        startOpts._executing = true;
        state = onStop.call(this, startOpts);
    }
    return state;
};

TrimPassingDrawLineString.toDisplayFeatures = function (state, geojson, display): void {
    // 只对当前绘制的元素和选中的要素进行高亮显示，其他情况不高亮
    geojson.properties.active = Constants.activeStates.INACTIVE;
    // 情况1：如果是当前正在绘制的线要素，设置为活动状态，下面if代码框来自 DrawLineString.toDisplayFeatures
    if (state.line && geojson.properties.id === state.line.id) {
        geojson.properties.active = Constants.activeStates.ACTIVE;
        if (geojson.geometry.coordinates.length < 2) return;
        geojson.properties.meta = Constants.meta.FEATURE;
        display(createVertex(
            state.line.id,
            geojson.geometry.coordinates[state.direction === 'forward' ? geojson.geometry.coordinates.length - 2 : 1],
            `${state.direction === 'forward' ? geojson.geometry.coordinates.length - 2 : 1}`,
            false
        ));
    }

    // 情况2：如果有从selectedFeatureIds传递过来的选中要素ID
    else if (state.selectedFeatureIds && state.selectedFeatureIds.includes(geojson.properties.id)) {
        geojson.properties.active = Constants.activeStates.ACTIVE;
    }

    display(geojson);
};

export default TrimPassingDrawLineString;
