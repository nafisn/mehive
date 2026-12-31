// Draws a hexagon's title/subtitle onto the export canvas so it matches the editor.
// Line breaks and font styles are read from the rendered DOM element, so the CSS
// stays the single source of truth and the export can't drift from what users see.

const EDGE_MARGIN = 4;
const MIN_TEXT_SCALE = 0.4;

// Returns the lines of text exactly as the browser wrapped them
const getRenderedLines = (element) => {
    const node = element.firstChild;
    if (!node) return [];

    const range = document.createRange();
    const lines = [];
    let current = '';
    let lineTop = null;
    let offset = 0;

    // Iterating a string yields whole code points, so emoji aren't split
    for (const char of node.data) {
        range.setStart(node, offset);
        offset += char.length;
        range.setEnd(node, offset);

        const rect = range.getBoundingClientRect();
        if (rect.height > 0 && char.trim()) {
            if (lineTop !== null && rect.top - lineTop > rect.height / 2) {
                lines.push(current.trim());
                current = '';
            }
            lineTop = rect.top;
        }
        current += char;
    }
    lines.push(current.trim());
    return lines.filter(Boolean);
};

const readTextBlock = (element) => {
    const css = getComputedStyle(element);
    const uppercase = css.textTransform === 'uppercase';
    return {
        lines: getRenderedLines(element).map(line => uppercase ? line.toUpperCase() : line),
        color: css.color,
        weight: css.fontWeight,
        family: css.fontFamily,
        fontSize: parseFloat(css.fontSize),
        lineHeight: parseFloat(css.lineHeight),
        letterSpacing: parseFloat(css.letterSpacing) || 0,
        marginTop: parseFloat(css.marginTop) || 0,
        marginBottom: parseFloat(css.marginBottom) || 0
    };
};

const applyFont = (ctx, block, scale) => {
    ctx.font = `${block.weight} ${block.fontSize * scale}px ${block.family}`;
    // Not supported by older Safari, where text just renders slightly tighter
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${block.letterSpacing * scale}px`;
};

// Stack the blocks vertically around the hexagon's center, like the flex column in the CSS
const layout = (ctx, blocks, scale) => {
    const totalHeight = blocks.reduce((sum, b) =>
        sum + b.marginTop + b.lines.length * b.lineHeight + b.marginBottom, 0) * scale;

    const placed = [];
    let y = -totalHeight / 2;
    blocks.forEach(block => {
        applyFont(ctx, block, scale);
        y += block.marginTop * scale;
        block.lines.forEach(text => {
            placed.push({
                block,
                text,
                y: y + (block.lineHeight * scale) / 2,
                halfWidth: ctx.measureText(text).width / 2,
                halfHeight: block.fontSize * scale * 0.4
            });
            y += block.lineHeight * scale;
        });
        y += block.marginBottom * scale;
    });
    return placed;
};

const fitsHexagon = (lines, width, height) => lines.every(line => {
    // The hexagon is full width in its middle half, then tapers to a point
    const distance = Math.abs(line.y) + line.halfHeight;
    const available = (width / 2) * Math.min(1, (height / 2 - distance) / (height / 4));
    return line.halfWidth <= available - EDGE_MARGIN;
});

export const drawHexagonText = (ctx, hexElement, centerX, centerY, width, height) => {
    const blocks = [...hexElement.querySelectorAll('[data-hex-text]')].map(readTextBlock);

    // Shrink only when the text would spill past the hexagon's edges
    let scale = 1;
    let lines = layout(ctx, blocks, scale);
    while (!fitsHexagon(lines, width, height) && scale > MIN_TEXT_SCALE) {
        scale -= 0.02;
        lines = layout(ctx, blocks, scale);
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    lines.forEach(({ block, text, y }) => {
        applyFont(ctx, block, scale);
        ctx.fillStyle = block.color;
        ctx.fillText(text, centerX, centerY + y);
    });
    ctx.restore();
};
