// Places player names beside their bubbles, in pixels. A name that would touch another
// name or bubble moves to another side, or is dropped.
const HEIGHT = 16;
const CHARACTER_WIDTH = 7; // A wide estimate for 12px Inter, so real text never exceeds its box.
const GAP = 3;

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function positions({x, y, r}, width) {
  return [
    {x: x + r + GAP, y: y - HEIGHT / 2},
    {x: x - r - GAP - width, y: y - HEIGHT / 2},
    {x: x - width / 2, y: y - r - GAP - HEIGHT},
    {x: x - width / 2, y: y + r + GAP},
  ];
}

export function placeLabels(bubbles, {width, height}) {
  const top = [...bubbles].sort((a, b) => (b.gameScore ?? -Infinity) - (a.gameScore ?? -Infinity)).slice(0, 3);
  const rest = bubbles.filter(bubble => !top.includes(bubble))
    .sort((a, b) => b.distance - a.distance || b.min - a.min);
  const labels = [];
  for (const bubble of [...top, ...rest]) {
    const taken = [...labels, ...bubbles.filter(other => other !== bubble)
      .map(({x, y, r}) => ({x: x - r, y: y - r, width: 2 * r, height: 2 * r}))];
    const fits = box => box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height &&
      !taken.some(other => overlaps(box, other));
    for (const text of [bubble.name, bubble.shortName].filter(Boolean)) {
      const size = {width: text.length * CHARACTER_WIDTH, height: HEIGHT};
      const spot = positions(bubble, size.width).map(at => ({...at, ...size})).find(fits);
      if (spot) { labels.push({id: bubble.id, text, ...spot}); break; }
    }
  }
  return labels;
}
