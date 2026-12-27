import { generateDeliveryPdf } from './lib/pdfGenerator';
import { buildListingZip } from './lib/packager';
import {
  PRINT_RATIOS,
  assessSourceQuality,
  type CropAnchor,
  type MarketplaceLimitReport,
} from './lib/printSpec';
import { renderRatioJpeg } from './lib/resizer';
import { generateSizeChartPng } from './lib/sizeChartGenerator';

const dropzone = document.getElementById('dropzone') as HTMLLabelElement;
const artworkInput = document.getElementById('artworkInput') as HTMLInputElement;
const dropPrompt = document.getElementById('dropPrompt') as HTMLDivElement;
const artworkPreviewWrap = document.getElementById('artworkPreviewWrap') as HTMLDivElement;
const artworkPreview = document.getElementById('artworkPreview') as HTMLImageElement;
const artworkMeta = document.getElementById('artworkMeta') as HTMLDivElement;
const baseSlugInput = document.getElementById('baseSlugInput') as HTMLInputElement;
const cropAnchorSelect = document.getElementById('cropAnchorSelect') as HTMLSelectElement;
const jpegQualityRange = document.getElementById('jpegQualityRange') as HTMLInputElement;
const qualityVal = document.getElementById('qualityVal') as HTMLSpanElement;
const scaleModeSelect = document.getElementById('scaleModeSelect') as HTMLSelectElement;
const ratioChecklist = document.getElementById('ratioChecklist') as HTMLDivElement;
const includePdfToggle = document.getElementById('includePdfToggle') as HTMLInputElement;
const includeChartToggle = document.getElementById('includeChartToggle') as HTMLInputElement;
const shopNameInput = document.getElementById('shopNameInput') as HTMLInputElement;
const accentColorInput = document.getElementById('accentColorInput') as HTMLInputElement;
const productTitleInput = document.getElementById('productTitleInput') as HTMLInputElement;
const downloadUrlInput = document.getElementById('downloadUrlInput') as HTMLInputElement;
const generateBtn = document.getElementById('generateBtn') as HTMLButtonElement;
const statusText = document.getElementById('statusText') as HTMLParagraphElement;
const limitReportBox = document.getElementById('limitReportBox') as HTMLDivElement;

let loadedImage: HTMLImageElement | null = null;
const selectedRatios = new Set<string>(PRINT_RATIOS.map((r) => r.id));

function renderRatioList(): void {
  ratioChecklist.innerHTML = '';
  for (const preset of PRINT_RATIOS) {
    const row = document.createElement('div');
    row.className = 'ratio-item';

    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = selectedRatios.has(preset.id);
    cb.addEventListener('change', () => {
      if (cb.checked) selectedRatios.add(preset.id);
      else selectedRatios.delete(preset.id);
      updateGenerateState();
    });

    const info = document.createElement('div');
    info.innerHTML = `<strong>${preset.label}</strong><span class="ratio-sizes">${preset.maxSizeLabel}</span>`;
    label.appendChild(cb);
    label.appendChild(info);
    row.appendChild(label);

    if (loadedImage) {
      const q = assessSourceQuality(loadedImage.naturalWidth, loadedImage.naturalHeight, preset);
      const badge = document.createElement('span');
      badge.className = `badge badge-${q.level}`;
      badge.title = q.message;
      badge.textContent = `${q.effectiveDpi} DPI`;
      row.appendChild(badge);
    }

    ratioChecklist.appendChild(row);
  }
}

function updateGenerateState(): void {
  const ready = Boolean(loadedImage && selectedRatios.size > 0);
  generateBtn.disabled = !ready;
  if (!loadedImage) {
    statusText.textContent = 'Drop an artwork above to unlock 1-click ZIP packaging.';
  } else if (selectedRatios.size === 0) {
    statusText.textContent = 'Select at least one print ratio to export.';
  } else {
    statusText.textContent = `Ready: ${selectedRatios.size} true-300-DPI ratios${includePdfToggle.checked ? ' + Delivery PDF' : ''}${includeChartToggle.checked ? ' + Size Chart PNG' : ''}.`;
  }
}

function loadArtworkFile(file: File): void {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      loadedImage = img;
      artworkPreview.src = img.src;
      dropPrompt.classList.add('hidden');
      artworkPreviewWrap.classList.remove('hidden');
      const orient = img.naturalWidth >= img.naturalHeight ? 'Landscape' : 'Portrait';
      artworkMeta.textContent = `${file.name} — ${img.naturalWidth} × ${img.naturalHeight} px (${orient})`;
      const cleanStem = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
      if (cleanStem) baseSlugInput.value = cleanStem;
      renderRatioList();
      updateGenerateState();
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
}

function renderLimitReport(report: MarketplaceLimitReport): void {
  limitReportBox.classList.remove('hidden');
  const rows = report.files
    .map(
      (f) => `<tr>
        <td>${f.name}</td>
        <td>${f.sizeMb.toFixed(2)} MB</td>
        <td><span class="badge ${f.within20Mb ? 'badge-optimal' : 'badge-low'}">${f.within20Mb ? 'OK (<=20MB)' : 'OVER 20MB'}</span></td>
      </tr>`,
    )
    .join('');

  limitReportBox.innerHTML = `
    <strong>Marketplace 20 MB / 5-File Limit Check:</strong> ${report.summary}
    <table>
      <thead><tr><th>Print File</th><th>Exact Size</th><th>20 MB Status</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="hint-upsell" style="margin-top:12px;">
      Need to package 10–20 listings faster with a 2026 Fee/Profit Calculator &amp; Offline Bulk Edition?
      <a href="https://signalcraftlab.gumroad.com/l/digital-print-shop-launch-kit?utm_source=printkit_studio&amp;utm_medium=post_download&amp;utm_campaign=printkit_v1" target="_blank" rel="noopener noreferrer">
        Get the $12 Launch Kit on Gumroad &rarr;
      </a>
    </p>
  `;
}

function triggerDownload(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

artworkInput.addEventListener('change', () => {
  const file = artworkInput.files?.[0];
  if (file) loadArtworkFile(file);
});

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});

dropzone.addEventListener('dragleave', () => {
  dropzone.classList.remove('dragover');
});

dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) loadArtworkFile(file);
});

jpegQualityRange.addEventListener('input', () => {
  qualityVal.textContent = jpegQualityRange.value;
});

includePdfToggle.addEventListener('change', updateGenerateState);
includeChartToggle.addEventListener('change', updateGenerateState);

generateBtn.addEventListener('click', async () => {
  if (!loadedImage) return;
  generateBtn.disabled = true;
  const presets = PRINT_RATIOS.filter((r) => selectedRatios.has(r.id));
  const slug = baseSlugInput.value.trim() || 'artwork';
  const anchor = cropAnchorSelect.value as CropAnchor;
  const quality = Number(jpegQualityRange.value) / 100;
  const scaleCap = Number(scaleModeSelect.value) || 1;

  try {
    const ratioFiles: Array<{ filename: string; bytes: Uint8Array }> = [];
    for (let i = 0; i < presets.length; i++) {
      statusText.textContent = `Rendering true 300 DPI ratio ${i + 1}/${presets.length} (${presets[i].label})...`;
      const rendered = await renderRatioJpeg(loadedImage, presets[i], slug, anchor, quality, scaleCap);
      ratioFiles.push({ filename: rendered.filename, bytes: rendered.bytes });
    }

    let pdfBytes: Uint8Array | null = null;
    if (includePdfToggle.checked) {
      statusText.textContent = 'Generating clickable Thank You & Download Link PDF...';
      pdfBytes = await generateDeliveryPdf({
        shopName: shopNameInput.value,
        productTitle: productTitleInput.value,
        downloadUrl: downloadUrlInput.value,
        accentHex: accentColorInput.value,
        includedRatioIds: presets.map((p) => p.id),
      });
    }

    let chartBytes: Uint8Array | null = null;
    if (includeChartToggle.checked) {
      statusText.textContent = 'Rendering 2000×2000 Included Print Sizes chart...';
      chartBytes = await generateSizeChartPng({
        shopName: shopNameInput.value,
        productTitle: productTitleInput.value,
        accentHex: accentColorInput.value,
        includedRatioIds: presets.map((p) => p.id),
      });
    }

    statusText.textContent = 'Packing ZIP archive locally...';
    const pkg = await buildListingZip({
      baseSlug: slug,
      ratioFiles,
      deliveryPdfBytes: pdfBytes,
      sizeChartPngBytes: chartBytes,
    });

    renderLimitReport(pkg.limitReport);
    triggerDownload(pkg.zipBytes, pkg.zipFilename);
    statusText.textContent = `Done! Downloaded ${pkg.zipFilename} (${(pkg.zipBytes.byteLength / (1024 * 1024)).toFixed(2)} MB).`;
  } catch (err) {
    statusText.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    generateBtn.disabled = false;
  }
});

renderRatioList();
updateGenerateState();
