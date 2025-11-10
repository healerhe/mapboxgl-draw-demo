import { getTrimedSingleLineCoords, splitMultiLineToLineStrings } from './TrimModeUtil';

const TrimLineMode: any = {};

TrimLineMode.onSetup = function (): any {
    // 获取当前选中的要素
    const selectedFeatures = this.getSelected();
    const main = selectedFeatures
        ?.filter((f) => f?.type === 'LineString' || f?.type === 'MultiLineString')
        .map((f) => f?.toGeoJSON());

    const currentLine = main[0];

    setTimeout(() => {
        if (!currentLine) {
            this.fireTrim(null, 'No Feature');
            return;
        }
        this.changeMode('trim_passing_mode_line_string', {
            featureId: currentLine.id,
            callBack: (fixLine, completed) => {
                let newLine;
                if (currentLine.geometry.type === 'LineString') {
                    const newCoords = getTrimedSingleLineCoords(fixLine, currentLine);
                    if (newCoords === null) {
                        this.fireTrim(null, 'Less than 2 intersections');
                        return;
                    }
                    newLine = {
                        type: 'Feature',
                        geometry: {
                            type: 'LineString',
                            coordinates: newCoords
                        }
                    };
                }

                if (currentLine.geometry.type === 'MultiLineString') {
                    const lines = splitMultiLineToLineStrings(currentLine);
                    const firstLine = lines[0];
                    const firstNewCoords = getTrimedSingleLineCoords(fixLine, firstLine);
                    if (firstNewCoords === null) {
                        this.fireTrim(null, 'Less than 2 intersections');
                        return;
                    }
                    const newCoords = [...currentLine.geometry.coordinates];
                    newCoords[0] = firstNewCoords;
                    newLine = {
                        type: 'Feature',
                        geometry: {
                            type: 'MultiLineString',
                            coordinates: newCoords
                        }
                    };
                }

                Object.assign(newLine, {
                    id: currentLine.id,
                    properties: currentLine.properties
                });
                const newFeature = this.newFeature(newLine);
                completed && this.fireTrim(newFeature);

                // 修边完成后重新选择要素并保持在修边模式，允许继续修边
                if (completed && newLine) {
                    setTimeout(() => {
                        // 重新选择修边后的要素
                        this.setSelected(newLine.id);
                        // 保持在修边模式
                        this.changeMode('trim_line');
                    }, 10);
                }
            }
        });
    }, 0);

    return { main, currentLine };
};

TrimLineMode.toDisplayFeatures = function (state, geojson, display): void {
    display(geojson);
};

TrimLineMode.fireTrim = function (newF: any | null, error?: string): void {
    const trimedFeature = newF === null ? {} : newF.toGeoJSON();
    this.map.fire('draw.trim', {
        trimedFeature,
        error
    });
};
export default TrimLineMode;
