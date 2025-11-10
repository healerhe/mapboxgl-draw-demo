import { onMounted, onUnmounted, ref } from 'vue';

type KeyBinding = {
  key: string;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean; // Command key on Mac
  preventDefault?: boolean;
  handler: (event: KeyboardEvent) => void;
};

export function useKeyboardShortcuts(bindings: KeyBinding[]) {

  const handleKeydown = (event: KeyboardEvent) => {

    console.log('键盘事件触发:', event.key, 'Ctrl:', event.ctrlKey, 'Shift:', event.shiftKey);

    for (const binding of bindings) {
      const {
        key,
        ctrl = false,
        alt = false,
        shift = false,
        meta = false,
        preventDefault = true,
        handler,
      } = binding;

      // 检查修饰键是否匹配
      if (
        (ctrl && !event.ctrlKey) ||
        (alt && !event.altKey) ||
        (shift && !event.shiftKey) ||
        (meta && !event.metaKey)
      ) {
        continue;
      }

      // 检查主键是否匹配（忽略大小写）
      if (event.key.toLowerCase() !== key.toLowerCase()) {
        continue;
      }

      console.log('快捷键匹配:', binding);

      if (preventDefault) {
        event.preventDefault();
      }

      handler(event);
      break; // 找到匹配项后停止遍历
    }
  };

  onMounted(() => {
    console.log('注册键盘事件监听器');
    window.addEventListener('keydown', handleKeydown);
  });

  onUnmounted(() => {
    console.log('移除键盘事件监听器');
    window.removeEventListener('keydown', handleKeydown);
  });

  return {};
}