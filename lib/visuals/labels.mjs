// Places player names beside their bubbles, in pixels. A name never covers another name or a mark.
// A player with no room for a name gets a number, which the chart lists underneath. With no room
// beside the mark either, the number sits on the player's own mark.
const HEIGHT = 16;
const CHARACTER_WIDTH = 7; // A wide estimate for 12px Inter, so real text never exceeds its box.
const GAP = 3;

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Only right beside the mark: a name further out reads as another player's.
function positions({x, y, r}, width) {
  const right = x + r + GAP, left = x - r - GAP - width, above = y - r - GAP - HEIGHT, below = y + r + GAP;
  return [
    {x: right, y: y - HEIGHT / 2},
    {x: left, y: y - HEIGHT / 2},
    {x: x - width / 2, y: above},
    {x: x - width / 2, y: below},
    {x: right, y: above},
    {x: left, y: above},
    {x: right, y: below},
    {x: left, y: below},
  ];
}

export function placeLabels(bubbles, {width, height}) {
  const top = [...bubbles].sort((a, b) => (b.gameScore ?? -Infinity) - (a.gameScore ?? -Infinity)).slice(0, 3);
  const ordered = [...top, ...bubbles.filter(bubble => !top.includes(bubble))
    .sort((a, b) => b.distance - a.distance || b.min - a.min)];
  const marks = bubbles.map(({x, y, r}) => ({x: x - r, y: y - r, width: 2 * r, height: 2 * r}));
  const labels = [];
  const find = (bubble, text, spots = positions, blocked = marks) => {
    const size = {width: text.length * CHARACTER_WIDTH, height: HEIGHT};
    const spot = spots(bubble, size.width).map(at => ({...at, ...size})).find(box =>
      box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height &&
      ![...labels, ...blocked].some(other => overlaps(box, other)));
    return spot ? {id: bubble.id, text, ...spot} : null;
  };
  // Centred on the mark, then toward each of its edges.
  const onMark = ({x, y, r}, w) => [[0, 0], [-r, 0], [r, 0], [0, -r], [0, r]]
    .map(([dx, dy]) => ({x: x + dx - w / 2, y: y + dy - HEIGHT / 2}));
  // Names first, so numbers never take a name's room.
  const unnamed = ordered.filter(bubble => {
    for (const text of [bubble.name, bubble.shortName].filter(Boolean)) {
      const label = find(bubble, text);
      if (label) { labels.push(label); return false; }
    }
    return true;
  });
  let number = 0;
  for (const bubble of unnamed) {
    const text = String(number + 1);
    const label = find(bubble, text) ?? find(bubble, text, onMark, []);
    if (label) labels.push({...label, number: ++number});
  }
  return labels;
}
