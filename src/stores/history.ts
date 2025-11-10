import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { EditOperation } from '@/types/mapEditor'

export const useHistoryStore = defineStore('history', () => {
  // 状态
  const undoStack = ref<EditOperation[]>([])
  const redoStack = ref<EditOperation[]>([])
  const maxHistorySize = ref(50)

  // Getters
  const canUndo = computed(() => undoStack.value.length > 0)
  const canRedo = computed(() => redoStack.value.length > 0)
  const historyCount = computed(() => undoStack.value.length + redoStack.value.length)

  // Actions
  const addOperation = (operation: EditOperation) => {
    // 添加新操作到撤销栈
    undoStack.value.push(operation)
    
    // 清空重做栈（当有新的操作时，重做栈应该被清空）
    redoStack.value = []
    
    // 限制历史记录大小
    if (undoStack.value.length > maxHistorySize.value) {
      undoStack.value = undoStack.value.slice(-maxHistorySize.value)
    }
    
    console.log('addOperation:', operation, 'undoStack:', undoStack.value.length, 'redoStack:', redoStack.value.length)
  }

  const undo = (): EditOperation | null => {
    if (!canUndo.value) return null
    
    const operation = undoStack.value.pop()!
    redoStack.value.push(operation)
    
    console.log('undo:', operation, 'undoStack:', undoStack.value.length, 'redoStack:', redoStack.value.length)
    return operation
  }

  const redo = (): EditOperation | null => {
    if (!canRedo.value) return null
    
    const operation = redoStack.value.pop()!
    undoStack.value.push(operation)
    
    console.log('undo:', operation, 'undoStack:', undoStack.value.length, 'redoStack:', redoStack.value.length)
    return operation
  }

  const clearHistory = () => {
    undoStack.value = []
    redoStack.value = []
  }

  const setMaxHistorySize = (size: number) => {
    maxHistorySize.value = size
    
    // 如果当前历史记录超过新的大小限制，截断
    if (undoStack.value.length > maxHistorySize.value) {
      undoStack.value = undoStack.value.slice(-maxHistorySize.value)
    }
  }

  const getHistoryState = () => {
    return {
      undoStack: [...undoStack.value],
      redoStack: [...redoStack.value],
      canUndo: canUndo.value,
      canRedo: canRedo.value,
      historyCount: historyCount.value
    }
  }

  return {
    // 状态
    undoStack,
    redoStack,
    maxHistorySize,

    // Getters
    canUndo,
    canRedo,
    historyCount,

    // Actions
    addOperation,
    undo,
    redo,
    clearHistory,
    setMaxHistorySize,
    getHistoryState
  }
})