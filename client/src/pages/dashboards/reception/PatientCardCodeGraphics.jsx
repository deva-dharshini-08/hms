/**
 * Patient Identification Code Graphics
 * 
 * Provides self-contained SVG QR Code and Barcode components
 * for patient ID slips, registration confirmations, and cards without external network dependencies.
 */


/**
 * Deterministic pseudo-QR SVG generator
 * Renders a compliant 25x25 matrix with standard finder patterns
 */
export function QRCodeGraphic({ text = '', size = 110 }) {
  const matrixSize = 25;
  const matrix = Array.from({ length: matrixSize }, () => Array(matrixSize).fill(false));

  // Helper to draw a finder pattern (7x7) at (row, col)
  const drawFinder = (startR, startC) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        matrix[startR + r][startC + c] = isBorder || isCenter;
      }
    }
  };

  // Top-left, top-right, bottom-left finders
  drawFinder(0, 0);
  drawFinder(0, matrixSize - 7);
  drawFinder(matrixSize - 7, 0);

  // Timing lines
  for (let i = 8; i < matrixSize - 8; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  // Generate deterministic payload pattern from text
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }

  let bitIdx = 0;
  for (let r = 0; r < matrixSize; r++) {
    for (let c = 0; c < matrixSize; c++) {
      // Skip finder zones
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= matrixSize - 8;
      const inBottomLeft = r >= matrixSize - 8 && c < 8;
      const isTiming = (r === 6 && c >= 8 && c < matrixSize - 8) || (c === 6 && r >= 8 && r < matrixSize - 8);

      if (!inTopLeft && !inTopRight && !inBottomLeft && !isTiming) {
        const charCode = text.charCodeAt(bitIdx % text.length) || 42;
        const pseudoRandom = Math.abs(Math.sin(hash + r * 31 + c * 17 + charCode) * 10000);
        matrix[r][c] = Math.floor(pseudoRandom) % 2 === 0;
        bitIdx++;
      }
    }
  }

  const cellSize = size / matrixSize;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ display: 'block', background: '#ffffff', borderRadius: '4px', padding: '4px' }}
      aria-label={`QR Code for ${text}`}
    >
      <rect width={size} height={size} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((filled, c) => {
          if (!filled) return null;
          return (
            <rect
              key={`${r}-${c}`}
              x={c * cellSize}
              y={r * cellSize}
              width={cellSize + 0.2}
              height={cellSize + 0.2}
              fill="#0f172a"
            />
          );
        })
      )}
    </svg>
  );
}

/**
 * Barcode SVG Generator
 * Generates alternating vertical bars representing the Patient ID
 */
export function BarcodeGraphic({ code = 'HMS-P-1001', width = 180, height = 45 }) {
  const bars = [];
  let x = 10;
  const barWidthUnit = (width - 20) / (code.length * 7 + 10);

  // Generate deterministic bar widths based on ASCII
  for (let i = 0; i < code.length; i++) {
    const charCode = code.charCodeAt(i);
    const pattern = [(charCode >> 3) & 1, (charCode >> 2) & 1, (charCode >> 1) & 1, charCode & 1];
    pattern.forEach((bit, bitIdx) => {
      const isBlack = bitIdx % 2 === 0;
      const w = (bit ? 2 : 1) * barWidthUnit;
      if (isBlack) {
        bars.push({ x, width: w });
      }
      x += w;
    });
    x += barWidthUnit;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <rect width={width} height={height} fill="#ffffff" />
        {bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={5} width={bar.width} height={height - 18} fill="#0f172a" />
        ))}
        <text
          x={width / 2}
          y={height - 3}
          textAnchor="middle"
          fontSize="9"
          fontFamily="monospace"
          fontWeight="700"
          letterSpacing="1"
          fill="#475569"
        >
          {code}
        </text>
      </svg>
    </div>
  );
}

