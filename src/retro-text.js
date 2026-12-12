export const RETRO_FONT = '"Courier New", monospace';

export function drawRetroText(context, text, x, y, size, color) {
  context.font = `bold ${size}px ${RETRO_FONT}`;
  context.fillStyle = "#10130f";
  context.fillText(text, x + 3, y + 3);
  context.fillStyle = color;
  context.fillText(text, x, y);
}

export function wrapText(text, maxCharacters) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + word.length + 1 > maxCharacters) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}
