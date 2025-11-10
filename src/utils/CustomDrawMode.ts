import MapboxDraw from '@mapbox/mapbox-gl-draw';
import TrimPolygonMode from './TrimPolygonMode';
import TrimLineMode from './TrimLineMode';
import TrimPassingDrawLineString from './TrimPassingDrawLineString';

// 编辑功能使用的绘制模式
const CustomDrawMode = {
  ...MapboxDraw.modes,
  simple_select: MapboxDraw.modes.simple_select,
  direct_select: MapboxDraw.modes.direct_select,
  // 修整面
  trim_polygon: TrimPolygonMode,
  trim_line: TrimLineMode,
  trim_passing_mode_line_string: TrimPassingDrawLineString
};

export default CustomDrawMode;
