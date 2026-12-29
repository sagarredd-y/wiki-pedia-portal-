(() => {
  const upload = document.getElementById("imageUpload");
  const img = document.getElementById("browserImage");
  const canvas = document.getElementById("visionCanvas");
  const ctx = canvas.getContext("2d");
  const empty = document.getElementById("emptyState");
  const status = document.getElementById("systemStatus");
  const result = document.getElementById("ocrResult");
  const progressWrap = document.getElementById("progressWrap");
  const progressBar = document.getElementById("progressBar");
  const progressText = document.getElementById("progressText");
  const progressPercent = document.getElementById("progressPercent");

  let worker = null;
  let words = [];
  let overlayEnabled = true;
  let imageUrl = null;

  function setStatus(message) {
    status.textContent = message;
  }

  function drawOverlay() {
    if (!img.naturalWidth) return;

    const rect = img.getBoundingClientRect();
    const width = img.clientWidth;
    const height = img.clientHeight;

    canvas.width = width * devicePixelRatio;
    canvas.height = height * devicePixelRatio;
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (!overlayEnabled) return;

    const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
    const renderedWidth = img.naturalWidth * scale;
    const renderedHeight = img.naturalHeight * scale;
    const offsetX = (width - renderedWidth) / 2;
    const offsetY = (height - renderedHeight) / 2;

    words.forEach(word => {
      const b = word.bbox;
      const x = offsetX + b.x0 * scale;
      const y = offsetY + b.y0 * scale;
      const w = (b.x1 - b.x0) * scale;
      const h = (b.y1 - b.y0) * scale;

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.fillStyle = "rgba(56,189,248,0.10)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    });
  }

  upload.addEventListener("change", event => {
    const file = event.target.files[0];
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      alert("Please upload a PNG, JPG or WEBP image.");
      upload.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert("Please choose an image smaller than 10 MB.");
      upload.value = "";
      return;
    }

    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = URL.createObjectURL(file);
    words = [];
    result.textContent = "Image loaded. Select Run OCR Scan to extract text.";
    img.onload = () => {
      empty.style.display = "none";
      img.style.display = "block";
      document.getElementById("hudResolution").textContent =
        `${img.naturalWidth} × ${img.naturalHeight}`;
      document.getElementById("hudElementsFound").textContent = "Text regions: 0";
      document.getElementById("hudConfidence").textContent = "OCR: Ready";
      drawOverlay();
    };
    img.src = imageUrl;
    setStatus("IMAGE LOADED");
  });

  document.getElementById("toggleOverlay").addEventListener("click", event => {
    overlayEnabled = !overlayEnabled;
    event.currentTarget.classList.toggle("active", overlayEnabled);
    drawOverlay();
  });

  document.getElementById("btnTriggerOcr").addEventListener("click", async () => {
    if (!img.src || !img.naturalWidth) {
      alert("Upload an image first.");
      return;
    }

    if (!window.Tesseract) {
      alert("OCR library could not load. Check your internet connection and refresh.");
      return;
    }

    const button = document.getElementById("btnTriggerOcr");
    button.disabled = true;
    progressWrap.style.display = "block";
    result.textContent = "OCR processing started...";
    words = [];
    setStatus("OCR PROCESSING");

    try {
      if (!worker) {
        worker = await Tesseract.createWorker("eng", 1, {
          logger: message => {
            if (message.status === "recognizing text") {
              const percent = Math.round((message.progress || 0) * 100);
              progressBar.style.width = percent + "%";
              progressPercent.textContent = percent + "%";
              progressText.textContent = "Recognizing text...";
            }
          }
        });
      }

      const response = await worker.recognize(img);
      const data = response.data;
      words = (data.words || []).filter(w => w.text && w.text.trim());

      result.textContent = data.text && data.text.trim()
        ? data.text.trim()
        : "No readable text was detected in this image.";

      document.getElementById("hudElementsFound").textContent =
        `Text regions: ${words.length}`;
      document.getElementById("hudConfidence").textContent =
        `OCR: ${Math.round(data.confidence || 0)}%`;

      progressBar.style.width = "100%";
      progressPercent.textContent = "100%";
      progressText.textContent = "Recognition complete";
      drawOverlay();
      setStatus("ANALYSIS COMPLETE");
    } catch (error) {
      result.textContent = "OCR failed: " + error.message;
      setStatus("OCR ERROR");
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("btnCopy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(result.textContent);
      document.getElementById("btnCopy").textContent = "Copied!";
      setTimeout(() => {
        document.getElementById("btnCopy").textContent = "Copy Text";
      }, 1500);
    } catch {
      alert("Clipboard access is unavailable in this browser.");
    }
  });

  document.getElementById("btnReset").addEventListener("click", () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    img.removeAttribute("src");
    img.style.display = "none";
    empty.style.display = "flex";
    words = [];
    result.textContent = "Your OCR results will appear here after scanning an image.";
    progressWrap.style.display = "none";
    progressBar.style.width = "0%";
    document.getElementById("hudResolution").textContent = "Image: Not loaded";
    document.getElementById("hudElementsFound").textContent = "Text regions: 0";
    document.getElementById("hudConfidence").textContent = "OCR: Ready";
    upload.value = "";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setStatus("DEMO READY");
  });

  window.addEventListener("resize", drawOverlay);
  window.addEventListener("beforeunload", () => {
    if (worker) worker.terminate();
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  });
})();
