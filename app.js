(function () {
  "use strict";

  const { clamp, getCrop, quantizeRgb565, encodeRgb24Png } = window.ImageProcessing;
  const fileInput = document.getElementById("image-file");
  const previewContainer = document.getElementById("preview-container");
  const emptyState = document.getElementById("empty-state");
  const preview = document.getElementById("preview");
  const imageName = document.getElementById("image-name");
  const zoomInput = document.getElementById("zoom");
  const zoomValue = document.getElementById("zoom-value");
  const bothButton = document.getElementById("download-both");
  const backgroundButton = document.getElementById("download-background");
  const thumbnailButton = document.getElementById("download-thumbnail");
  const status = document.getElementById("status");
  const { getListFolder, addImageEntry } = window.PhoneList;
  const listInput = document.getElementById("list-file");
  const listName = document.getElementById("list-name");
  const folderInput = document.getElementById("list-folder");
  const listButton = document.getElementById("download-list");
  let list = null;

  let image = null;
  let filename = "background";
  let position = { x: 0, y: 0 };
  let drag = null;
  let loadId = 0;

  function crop() {
    return getCrop(image.naturalWidth, image.naturalHeight, Number(zoomInput.value), position.x, position.y);
  }

  function draw(canvas, reduceColor) {
    const context = canvas.getContext("2d", { alpha: !reduceColor });
    const source = crop();
    context.fillStyle = "#000";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, source.x, source.y, source.width, source.height, 0, 0, canvas.width, canvas.height);
    if (reduceColor) {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      quantizeRgb565(pixels.data);
      return pixels.data;
    }
  }

  function setImage(file) {
    if (!file) return;
    const currentLoad = ++loadId;
    const url = URL.createObjectURL(file);
    const nextImage = new Image();
    status.textContent = "Loading image…";
    nextImage.onload = function () {
      URL.revokeObjectURL(url);
      if (currentLoad !== loadId) return;
      image = nextImage;
      filename = file.name.replace(/\.[^.]+$/, "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_") || "background";
      imageName.textContent = file.name;
      position = { x: 0, y: 0 };
      zoomInput.value = "1";
      zoomValue.textContent = "1.00×";
      zoomInput.disabled = false;
      bothButton.disabled = false;
      backgroundButton.disabled = false;
      thumbnailButton.disabled = false;
      listButton.disabled = !list;
      emptyState.hidden = true;
      preview.hidden = false;
      status.textContent = "";
      draw(preview, false);
    };
    nextImage.onerror = function () {
      URL.revokeObjectURL(url);
      if (currentLoad === loadId) status.textContent = "Could not open this image. Try a format supported by your browser.";
    };
    nextImage.src = url;
  }

  function moveBy(dx, dy) {
    const source = crop();
    const bounds = preview.getBoundingClientRect();
    const availableX = image.naturalWidth - source.width;
    const availableY = image.naturalHeight - source.height;
    if (availableX > 0) position.x = clamp(position.x - 2 * dx / bounds.width * source.width / availableX, -1, 1);
    if (availableY > 0) position.y = clamp(position.y - 2 * dy / bounds.height * source.height / availableY, -1, 1);
    draw(preview, false);
  }

  function saveFile(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function loadList(file) {
    if (!file) return;
    list = null;
    listButton.disabled = true;
    listName.textContent = "No list selected";
    try {
      const xml = await file.text();
      const parsed = new DOMParser().parseFromString(xml, "application/xml");
      if (parsed.getElementsByTagName("parsererror").length || parsed.documentElement.nodeName !== "CiscoIPPhoneImageList") {
        throw new Error("This is not a valid CiscoIPPhoneImageList file.");
      }
      list = { name: file.name, xml };
      listName.textContent = file.name;
      folderInput.value = getListFolder(xml);
      listButton.disabled = !image;
      status.textContent = "";
    } catch (error) {
      status.textContent = "Could not open the list: " + error.message;
    }
  }

  function downloadList() {
    try {
      const result = addImageEntry(list.xml, folderInput.value, filename);
      // Keep the result so the next image is added to the same list.
      list.xml = result.xml;
      saveFile(new Blob([result.xml], { type: "application/xml" }), list.name);
      status.textContent = (result.replaced ? "Updated " : "Added ") + filename + ".png in " + list.name + ".";
    } catch (error) {
      status.textContent = "Could not update the list: " + error.message;
    }
  }

  async function download(outputs) {
    if (!image) return;
    status.textContent = "Creating PNGs…";
    try {
      const files = await Promise.all(outputs.map(async function (output) {
        const canvas = document.createElement("canvas");
        canvas.width = output.width;
        canvas.height = output.height;
        const name = output.prefix + filename + ".png";
        const pixels = draw(canvas, true);
        const blob = await encodeRgb24Png(canvas.width, canvas.height, pixels);
        return { blob, name };
      }));
      for (const { blob, name } of files) saveFile(blob, name);
      status.textContent = "Your PNG download" + (files.length > 1 ? "s are" : " is") + " ready.";
    } catch (error) {
      status.textContent = "Could not create the PNG: " + error.message;
    }
  }

  fileInput.addEventListener("change", function () {
    setImage(fileInput.files[0]);
    fileInput.value = "";
  });
  listInput.addEventListener("change", function () {
    loadList(listInput.files[0]);
    listInput.value = "";
  });
  listButton.addEventListener("click", downloadList);
  for (const eventName of ["dragenter", "dragover"]) {
    previewContainer.addEventListener(eventName, function (event) {
      event.preventDefault();
      previewContainer.classList.add("drag-over");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    previewContainer.addEventListener(eventName, function (event) {
      event.preventDefault();
      previewContainer.classList.remove("drag-over");
    });
  }
  previewContainer.addEventListener("drop", event => setImage(event.dataTransfer.files[0]));
  zoomInput.addEventListener("input", function () {
    zoomValue.textContent = Number(zoomInput.value).toFixed(2) + "×";
    if (image) draw(preview, false);
  });
  preview.addEventListener("pointerdown", function (event) {
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
    preview.setPointerCapture(event.pointerId);
    preview.classList.add("dragging");
  });
  preview.addEventListener("pointermove", function (event) {
    if (!drag || event.pointerId !== drag.id) return;
    moveBy(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  function stopDragging(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    preview.classList.remove("dragging");
  }
  preview.addEventListener("pointerup", stopDragging);
  preview.addEventListener("pointercancel", stopDragging);
  preview.addEventListener("lostpointercapture", stopDragging);
  preview.addEventListener("keydown", function (event) {
    const movements = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
    if (!movements[event.key]) return;
    event.preventDefault();
    moveBy(...movements[event.key]);
  });
  const background = { width: 320, height: 212, prefix: "" };
  const thumbnail = { width: 80, height: 53, prefix: "TN-" };
  bothButton.addEventListener("click", () => download([background, thumbnail]));
  backgroundButton.addEventListener("click", () => download([background]));
  thumbnailButton.addEventListener("click", () => download([thumbnail]));
})();
