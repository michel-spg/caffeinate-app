function canvas(size) {
  const node = Object.assign(document.createElement('canvas'), { width: size, height: size });
  return [node, node.getContext('2d')];
}

// Tasse in einem 36er-Raster. filled: gefüllt oder nur Umriss.
function cup(ctx, filled, color) {
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(7, 14);
  ctx.lineTo(25, 14);
  ctx.lineTo(25, 22);
  ctx.quadraticCurveTo(25, 30, 16, 30);
  ctx.quadraticCurveTo(7, 30, 7, 22);
  ctx.closePath();
  if (filled) ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(26, 19.5, 4.5, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  for (const x of [12, 20]) {
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.quadraticCurveTo(x + 3, 7.5, x, 4);
    if (filled) ctx.stroke();
  }
}

export function drawAppIcon() {
  const [node, ctx] = canvas(256);
  ctx.fillStyle = '#5b3a29';
  ctx.beginPath();
  ctx.roundRect(24, 24, 208, 208, 46);
  ctx.fill();
  ctx.translate(38, 44);
  ctx.scale(5, 5);
  cup(ctx, true, '#f6e7d3');
  return node.toDataURL('image/png');
}

// Schwarz auf transparent: macOS färbt das Template-Bild selbst ein.
export function drawTrayIcon(state) {
  const [node, ctx] = canvas(36);
  cup(ctx, state === 'awake', '#000');
  if (state === 'paused') {
    ctx.beginPath();
    ctx.moveTo(4, 33);
    ctx.lineTo(32, 3);
    ctx.stroke();
  }
  return node.toDataURL('image/png');
}
