import mapboxgl from 'mapbox-gl'

export class HintManager {
  private map: AnimationPlaybackEventInit
  private popup: any = null
  private currentMode: string = ''
  private clickHandler: any = null
  private moveHandler: any = null

  constructor(map: any) {
    this.map = map
    this.initialize()
  }

  private initialize(): void {

    // 监听地图鼠标移动事件
    this.moveHandler = (e: any) => {
      this.handleMapMove(e)
    }
    this.map.on('mousemove', this.moveHandler)
  }

  private handleMapMove(e: any): void {

    if (!this.shouldShowHint()) {
      this.hideHint()
      return
    }
    this.showHint(e.lngLat)
  }

  setCurrentMode(mode: string): void {
    this.currentMode = mode
    if (!this.shouldShowHint()) {
      this.hideHint()
    }
  }

  private shouldShowHint(): boolean {
    // 只有在trim模式下且有选中要素时才显示提示
    return (this.currentMode === 'trim_polygon' || this.currentMode === 'trim_line' || this.currentMode === 'trim_passing_mode_line_string')
  }

  private showHint(lngLat: any): void {
    const hintText = '请绘制一条线，至少有一个交点捕捉在待修改线上'

    // 先隐藏之前的提示
    this.hideHint()

    // 创建新的提示框
    this.popup = new mapboxgl.Popup({
      closeButton: false,
      closeOnClick: false,
      className: 'trim-mode-hint-popup',
      anchor: 'top-left',
      offset: [8, 8]
    })
      .setLngLat(lngLat)
      .setHTML(hintText)
      .addTo(this.map)

    // 5秒后自动关闭提示
    setTimeout(() => {
      this.hideHint()
    }, 5000)
  }

  private hideHint(): void {
    if (this.popup) {
      this.popup.remove()
      this.popup = null
    }
  }

  public destroy(): void {
    this.hideHint()

    // 移除事件监听
    if (this.moveHandler) {
      this.map.off('mousemove', this.moveHandler)
    }

    if (this.clickHandler) {
      this.map.off('click', this.clickHandler)
    }
  }
}