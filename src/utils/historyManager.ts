import type { EditOperation, MapEditorState } from '@/types/mapEditor'

export class HistoryManager {
  private state: MapEditorState
  private maxHistorySize = 50

  constructor(state: MapEditorState) {
    this.state = state
  }

  addOperation(operation: EditOperation): void {
    // 截断历史记录到当前位置
    this.state.history = this.state.history.slice(0, this.state.historyIndex + 1)
    
    // 添加新操作
    this.state.history.push(operation)
    this.state.historyIndex = this.state.history.length - 1

    // 限制历史记录大小
    if (this.state.history.length > this.maxHistorySize) {
      this.state.history = this.state.history.slice(-this.maxHistorySize)
      this.state.historyIndex = this.state.history.length - 1
    }
  }

  undo(): EditOperation | null {
    if (this.state.historyIndex < 0) return null
    
    const operation = this.state.history[this.state.historyIndex]
    this.state.historyIndex--
    return operation
  }

  redo(): EditOperation | null {
    if (this.state.historyIndex >= this.state.history.length - 1) return null
    
    this.state.historyIndex++
    return this.state.history[this.state.historyIndex]
  }

  canUndo(): boolean {
    return this.state.historyIndex >= 0
  }

  canRedo(): boolean {
    return this.state.historyIndex < this.state.history.length - 1
  }

  clear(): void {
    this.state.history = []
    this.state.historyIndex = -1
  }
}