import fs from "node:fs";

export interface NpyArray {
  shape: [number, number];
  data: number[][];
}

export function parseNpy2D(filePath: string): NpyArray {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 10) {
    throw new Error(`Invalid NPY file (too small): ${filePath}`);
  }
  const magic = buf.subarray(0, 6).toString("latin1");
  if (magic !== "\x93NUMPY") {
    throw new Error(`Invalid NPY magic header in ${filePath}`);
  }

  const majorVersion = buf.readUInt8(6);
  let headerLen: number;
  let headerOffset: number;
  if (majorVersion === 1) {
    headerLen = buf.readUInt16LE(8);
    headerOffset = 10;
  } else if (majorVersion === 2 || majorVersion === 3) {
    headerLen = buf.readUInt32LE(8);
    headerOffset = 12;
  } else {
    throw new Error(`Unsupported NPY version ${majorVersion} in ${filePath}`);
  }

  const headerStr = buf.subarray(headerOffset, headerOffset + headerLen).toString("latin1");
  const descrMatch = headerStr.match(/'descr'\s*:\s*'([^']+)'/);
  const shapeMatch = headerStr.match(/'shape'\s*:\s*\(\s*(\d+)\s*,\s*(\d+)\s*,?\s*\)/);
  const fortranMatch = headerStr.match(/'fortran_order'\s*:\s*(True|False)/);

  if (!descrMatch || !shapeMatch) {
    throw new Error(`Could not parse NPY header in ${filePath}: ${headerStr}`);
  }

  const descr = descrMatch[1];
  const rows = Number.parseInt(shapeMatch[1], 10);
  const cols = Number.parseInt(shapeMatch[2], 10);
  const fortranOrder = fortranMatch?.[1] === "True";
  const dataOffset = headerOffset + headerLen;

  const littleEndian = descr.startsWith("<") || descr.startsWith("|");
  const typeCode = descr.slice(1);

  const readVal = (offset: number): number => {
    if (typeCode === "f4") {
      return littleEndian ? buf.readFloatLE(offset) : buf.readFloatBE(offset);
    }
    if (typeCode === "f8") {
      return littleEndian ? buf.readDoubleLE(offset) : buf.readDoubleBE(offset);
    }
    if (typeCode === "i4") {
      return littleEndian ? buf.readInt32LE(offset) : buf.readInt32BE(offset);
    }
    throw new Error(`Unsupported NPY dtype '${descr}' in ${filePath}`);
  };

  const elemBytes = typeCode === "f8" ? 8 : 4;
  const expectedBytes = rows * cols * elemBytes;
  if (buf.length < dataOffset + expectedBytes) {
    throw new Error(`Truncated NPY payload in ${filePath}`);
  }

  const matrix: number[][] = Array.from({ length: rows }, () => new Array<number>(cols));
  if (fortranOrder) {
    for (let c = 0; c < cols; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        matrix[r][c] = readVal(dataOffset + (c * rows + r) * elemBytes);
      }
    }
  } else {
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        matrix[r][c] = readVal(dataOffset + (r * cols + c) * elemBytes);
      }
    }
  }

  return { shape: [rows, cols], data: matrix };
}
