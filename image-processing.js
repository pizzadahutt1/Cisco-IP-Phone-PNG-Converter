(function (root) {
  "use strict";

  const aspectRatio = 80 / 53;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function getCrop(width, height, zoom, x, y) {
    const cropWidth = Math.min(width, height * aspectRatio) / zoom;
    const cropHeight = cropWidth / aspectRatio;
    return {
      x: (width - cropWidth) * (clamp(x, -1, 1) + 1) / 2,
      y: (height - cropHeight) * (clamp(y, -1, 1) + 1) / 2,
      width: cropWidth,
      height: cropHeight
    };
  }

  function quantizeRgb565(data) {
    for (let i = 0; i < data.length; i += 4) {
      const red = data[i] >> 3;
      const green = data[i + 1] >> 2;
      const blue = data[i + 2] >> 3;
      data[i] = (red << 3) | (red >> 2);
      data[i + 1] = (green << 2) | (green >> 4);
      data[i + 2] = (blue << 3) | (blue >> 2);
    }
  }

  function pngChunk(type, data) {
    const chunk = new Uint8Array(data.length + 12);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
    chunk.set(data, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < data.length + 8; i++) {
      crc ^= chunk[i];
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
    }
    view.setUint32(data.length + 8, (crc ^ 0xffffffff) >>> 0);
    return chunk;
  }

  async function encodeRgb24Png(width, height, rgba) {
    const rows = new Uint8Array((width * 3 + 1) * height);
    let source = 0;
    let destination = 0;
    for (let y = 0; y < height; y++) {
      destination++; // PNG filter type 0: unfiltered scanline.
      for (let x = 0; x < width; x++) {
        rows[destination++] = rgba[source++];
        rows[destination++] = rgba[source++];
        rows[destination++] = rgba[source++];
        source++;
      }
    }

    const header = new Uint8Array(13);
    const headerView = new DataView(header.buffer);
    headerView.setUint32(0, width);
    headerView.setUint32(4, height);
    header[8] = 8;
    header[9] = 2;
    const stream = new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    // Small IDAT chunks, as in images known to display on the phone.
    const idatChunks = [];
    for (let offset = 0; offset < compressed.length; offset += 8192) {
      idatChunks.push(pngChunk("IDAT", compressed.subarray(offset, offset + 8192)));
    }
    return new Blob([
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      pngChunk("IHDR", header),
      ...idatChunks,
      pngChunk("IEND", new Uint8Array(0))
    ], { type: "image/png" });
  }

  const api = { aspectRatio, clamp, getCrop, quantizeRgb565, encodeRgb24Png };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ImageProcessing = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
