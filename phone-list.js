(function (root) {
  "use strict";

  const defaultFolder = "Desktops/320x212x16";
  const maxEntries = 50;

  const escapeXml = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const getUrl = item => (/\sURL\s*=\s*(["'])(.*?)\1/.exec(item) || [])[2];

  // Comments are blanked (keeping offsets) so commented-out entries are ignored.
  const maskComments = xml => xml.replace(/<!--[\s\S]*?-->/g, comment => " ".repeat(comment.length));

  function findItems(masked) {
    return [...masked.matchAll(/<ImageItem\b(?:[^>"']|"[^"]*"|'[^']*')*?(?:\/>|>\s*<\/ImageItem>)/g)];
  }

  function getListFolder(xml) {
    const items = findItems(maskComments(xml));
    const last = items.length ? getUrl(items[items.length - 1][0]) : undefined;
    const match = /^TFTP:(.+)\/[^/]*$/.exec(last || "");
    return match ? match[1] : defaultFolder;
  }

  function addImageEntry(xml, folder, name) {
    const masked = maskComments(xml);
    const end = masked.lastIndexOf("</CiscoIPPhoneImageList>");
    if (end === -1) throw new Error("This is not a CiscoIPPhoneImageList file.");

    const path = folder.trim().replace(/^TFTP:/i, "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    const base = "TFTP:" + (path ? path + "/" : "");
    const url = escapeXml(base + name + ".png");
    const newline = xml.includes("\r\n") ? "\r\n" : "\n";
    const entry = '<ImageItem Image="' + escapeXml(base + "TN-" + name + ".png") + '"' + newline +
      'URL="' + url + '"/>';

    const items = findItems(masked);
    const existing = items.find(item => getUrl(item[0]) === url);
    if (existing) {
      return { xml: xml.slice(0, existing.index) + entry + xml.slice(existing.index + existing[0].length), replaced: true };
    }
    if (items.length >= maxEntries) throw new Error("The list already has " + maxEntries + " images, the phone's limit.");

    const before = xml.slice(0, end);
    return {
      xml: before + (before.endsWith("\n") ? "" : newline) + entry + newline + xml.slice(end),
      replaced: false
    };
  }

  const api = { getListFolder, addImageEntry };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PhoneList = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
