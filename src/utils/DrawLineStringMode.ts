import MapboxDraw from '@mapbox/mapbox-gl-draw';

const DrawLineStringMode = {
    ...MapboxDraw.modes['draw_line_string']
};
const click = DrawLineStringMode.clickAnywhere;
const onSetup = DrawLineStringMode.onSetup;

let self, state;

DrawLineStringMode.onSetup = function (startOpts: any): any {
    self = this;
    state = onSetup.call(this, startOpts);
    console.log('DrawLineStringMode', state, startOpts);
    return state;
};

DrawLineStringMode.addCoordinate = (v: [number, number]): void => {
    const e = {
        lngLat: { lng: v[0], lat: v[1] }
    };
    click.call(self, state, e);
};

export default DrawLineStringMode;
