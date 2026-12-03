const handLinks = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

export function drawHands(canvas, hands) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(rect.width * ratio) || canvas.height !== Math.round(rect.height * ratio)) {
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
  }
  const context = canvas.getContext('2d');
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  context?.clearRect(0, 0, rect.width, rect.height);
  if (!context || !hands?.length) return;
  context.lineWidth = Math.max(2, rect.width / 180);
  context.lineCap = 'round';
  for (const hand of hands) {
    context.strokeStyle = hand.handedness === 'Left' ? '#b8f36b' : '#76c9e8';
    context.fillStyle = '#f4ffd9';
    for (const [from, to] of handLinks) {
      context.beginPath();
      context.moveTo(hand.points[from][0] * rect.width, hand.points[from][1] * rect.height);
      context.lineTo(hand.points[to][0] * rect.width, hand.points[to][1] * rect.height);
      context.stroke();
    }
    for (const point of hand.points) {
      context.beginPath();
      context.arc(point[0] * rect.width, point[1] * rect.height, Math.max(2, rect.width / 150), 0, Math.PI * 2);
      context.fill();
    }
  }
}

