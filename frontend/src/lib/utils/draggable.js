export function draggable(node) {
  let startX, startY, isDragging = false;

  function handlePointerDown(e) {
    if (e.target.closest('iframe')) return;
    isDragging = true;
    startX = e.clientX - node.offsetLeft;
    startY = e.clientY - node.offsetTop;
    // Clear right positioning so left-based dragging works
    node.style.right = 'auto';
    node.style.left = node.offsetLeft + 'px';
    node.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!isDragging) return;
    let x = e.clientX - startX;
    let y = e.clientY - startY;
    x = Math.max(0, Math.min(x, window.innerWidth - node.offsetWidth));
    y = Math.max(0, Math.min(y, window.innerHeight - node.offsetHeight));
    node.style.left = x + 'px';
    node.style.top = y + 'px';
  }

  function handlePointerUp() {
    isDragging = false;
  }

  node.addEventListener('pointerdown', handlePointerDown);
  node.addEventListener('pointermove', handlePointerMove);
  node.addEventListener('pointerup', handlePointerUp);

  return {
    destroy() {
      node.removeEventListener('pointerdown', handlePointerDown);
      node.removeEventListener('pointermove', handlePointerMove);
      node.removeEventListener('pointerup', handlePointerUp);
    }
  };
}
