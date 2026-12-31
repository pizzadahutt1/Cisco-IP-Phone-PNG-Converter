const test = require("node:test");
const assert = require("node:assert/strict");
const { crc32, inflateSync } = require("node:zlib");
const { getCrop, quantizeRgb565, encodeRgb24Png } = require("../image-processing.js");

const { getListFolder, addImageEntry } = require("../phone-list.js");

const list = '<CiscoIPPhoneImageList>\r\n<!-- <ImageItem URL="TFTP:old/a.png"/> -->\r\n' +
  '<ImageItem Image="TFTP:Desktops/320x212x12/b.png"\r\nURL="TFTP:Desktops/320x212x12/b.png"/>\r\n</CiscoIPPhoneImageList>\r\n';

test("list entry is appended with a TN- thumbnail and escaped name", () => {
  const { xml, replaced } = addImageEntry(list, "Desktops\\320x212x16\\", "A&B");
  assert.equal(replaced, false);
  assert.equal(xml, list.replace("</CiscoIPPhoneImageList>",
    '<ImageItem Image="TFTP:Desktops/320x212x16/TN-A&amp;B.png"\r\nURL="TFTP:Desktops/320x212x16/A&amp;B.png"/>\r\n</CiscoIPPhoneImageList>'));
});

test("list entry for an existing image is replaced, not duplicated", () => {
  assert.equal(getListFolder(list), "Desktops/320x212x12");
  const { xml, replaced } = addImageEntry(list, getListFolder(list), "b");
  assert.equal(replaced, true);
  assert.equal(xml, list.replace('Image="TFTP:Desktops/320x212x12/b.png"', 'Image="TFTP:Desktops/320x212x12/TN-b.png"'));
});

test("list rejects other files and more than 50 images", () => {
  assert.throws(() => addImageEntry("<Other></Other>", "x", "a"), /CiscoIPPhoneImageList/);
  const full = "<CiscoIPPhoneImageList>" + '<ImageItem URL="TFTP:x/y.png"/>'.repeat(50) + "</CiscoIPPhoneImageList>";
  assert.throws(() => addImageEntry(full, "x", "a"), /limit/);
});

test("crop fills the target ratio and centers landscape and portrait images", () => {
  const wide = getCrop(1200, 400, 1, 0, 0);
  assert.equal(wide.height, 400);
  assert.equal(wide.width / wide.height, 80 / 53);
  assert.equal(wide.x, (1200 - wide.width) / 2);
  const tall = getCrop(400, 1200, 1, 0, 0);
  assert.equal(tall.width, 400);
  assert.equal(tall.y, (1200 - tall.height) / 2);
});

test("zoomed crop respects position and image bounds", () => {
  const crop = getCrop(800, 600, 2, 1, -1);
  assert.equal(crop.width, 400);
  assert.equal(crop.x + crop.width, 800);
  assert.equal(crop.y, 0);
  assert.deepEqual(getCrop(800, 600, 2, 5, -5), crop);
});

test("quantization uses 5 red, 6 green and 5 blue bits", () => {
  const pixels = new Uint8ClampedArray([255, 255, 255, 255, 128, 128, 128, 255, 7, 3, 7, 255]);
  quantizeRgb565(pixels);
  assert.deepEqual([...pixels], [255, 255, 255, 255, 132, 130, 132, 255, 0, 0, 0, 255]);
});

test("PNG encoder splits large image data into IDAT chunks of at most 8192 bytes", async () => {
  const rgba = require("node:crypto").randomBytes(100 * 100 * 4);
  const png = Buffer.from(await (await encodeRgb24Png(100, 100, rgba)).arrayBuffer());
  const idat = [];
  for (let offset = 8; offset < png.length; offset += png.readUInt32BE(offset) + 12) {
    if (png.toString("ascii", offset + 4, offset + 8) === "IDAT") {
      idat.push(png.subarray(offset + 8, offset + 8 + png.readUInt32BE(offset)));
    }
  }
  assert.ok(idat.length > 1);
  assert.ok(idat.every(data => data.length <= 8192));
  assert.equal(inflateSync(Buffer.concat(idat)).length, (100 * 3 + 1) * 100);
});

test("PNG encoder produces valid 24-bit RGB chunks and pixels", async () => {
  const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255]);
  const blob = await encodeRgb24Png(2, 2, rgba);
  const png = Buffer.from(await blob.arrayBuffer());
  assert.equal(blob.type, "image/png");
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    assert.equal(png.readUInt32BE(offset + 8 + length), crc32(png.subarray(offset + 4, offset + 8 + length)));
    chunks.push({ type, data });
    offset += length + 12;
  }
  assert.deepEqual(chunks.map(chunk => chunk.type), ["IHDR", "IDAT", "IEND"]);
  assert.equal(chunks[0].data.readUInt32BE(0), 2);
  assert.equal(chunks[0].data.readUInt32BE(4), 2);
  assert.deepEqual([...chunks[0].data.subarray(8)], [8, 2, 0, 0, 0]);
  assert.deepEqual([...inflateSync(chunks[1].data)], [0, 10, 20, 30, 40, 50, 60, 0, 70, 80, 90, 100, 110, 120]);
});
