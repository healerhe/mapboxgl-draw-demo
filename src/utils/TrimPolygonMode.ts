import { multiPolygon } from '@turf/helpers';
import { getTrimedSinglePolygon } from './TrimModeUtil';


const TrimPolygonMode: any = {};

TrimPolygonMode.onSetup = function (opts): any {
    let main = this.getSelected()
        ?.filter((f) => f?.type === 'Polygon' || f?.type === 'MultiPolygon')
        .map((f) => f?.toGeoJSON());
    if (!main || main.length === 0) {
        if (opts && opts.featureId) {
            // 从opts参数中获取要素
            const feature = this.getFeature(opts.featureId);
            if (feature && (feature.type === 'Polygon' || feature.type === 'MultiPolygon')) {
                main = [feature.toGeoJSON()];
            }
        }
    }

    const currentPolygon = main && main.length > 0 ? main[0] : null;
    const selectedFeatureIds = currentPolygon ? [currentPolygon.id] : [];

    // onSetup执行完毕，辅助线模式才能工作。点击并应用
    // setTimeout用于在onSetup执行完毕后阻止模式更改。
    setTimeout(() => {
        if (!currentPolygon) {
            this.fireTrim(null, 'No Feature');
            return;
        }
        this.changeMode('trim_passing_mode_line_string', {
            featureId: currentPolygon.id, callBack: (line, completed: boolean) => {
                let newPoly;
                if (currentPolygon.geometry.type === 'Polygon') {
                    newPoly = getTrimedSinglePolygon(line, currentPolygon);
                }
                if (currentPolygon.geometry.type === 'MultiPolygon') {
                    const multiCoords = currentPolygon.geometry.coordinates;
                    const updatedPolyCoords: any[] = [];
                    multiCoords.forEach((singleCoords, idx) => {
                        const singlePoly = {
                            type: 'Feature',
                            properties: currentPolygon.properties,
                            geometry: {
                                type: 'Polygon',
                                coordinates: singleCoords
                            }
                        };
                        if (idx === 0) {
                            const newSinglePoly = getTrimedSinglePolygon(
                                line,
                                singlePoly as GeoJSON.Feature<GeoJSON.Polygon>
                            );
                            updatedPolyCoords.push(newSinglePoly ? newSinglePoly.geometry.coordinates : singleCoords);
                        } else {
                            updatedPolyCoords.push(singleCoords);
                        }
                    });

                    newPoly = multiPolygon(updatedPolyCoords);
                }
                if (newPoly === null) {
                    this.fireTrim(null, 'Less than 2 intersections');
                    return;
                }
                Object.assign(newPoly, {
                    id: currentPolygon.id,
                    properties: currentPolygon.properties
                });
                const newFeature = this.newFeature(newPoly);
                if (completed) {
                    this.fireTrim(newFeature);
                    // 绘制完成后自动切换回 trim_polygon 模式，实现连续绘制
                    setTimeout(() => {
                        this.changeMode('trim_polygon', { featureId: currentPolygon.id });
                    }, 0);
                }
            }
        });
    }, 0);

    return { main, currentPolygon, selectedFeatureIds };
};

TrimPolygonMode.toDisplayFeatures = function (state, geojson, display): void {
    display(geojson);
};

TrimPolygonMode.fireTrim = function (newF: any | null, error?: string): void {
    const trimedFeature = newF === null ? {} : newF.toGeoJSON();
    this.map.fire('draw.trim', {
        trimedFeature,
        error
    });
};

export default TrimPolygonMode;
