/**
 * IntersectionAnalyzer - Widget for analyzing intersections between uploaded layer and map layers
 * Allows users to upload CSV/GeoJSON and find intersections with Hail region layers
 */

import { loadModule } from "../core/module-loader.js";
import { CONFIG } from "../core/config.js";
import { generateInteractiveReportHTML } from "./intersection-analyzer-report.js";

export class IntersectionAnalyzer {
  constructor(stateManager, notificationManager) {
    this.stateManager = stateManager;
    this.notificationManager = notificationManager;
    this.uploadedLayer = null;
    this.bufferLayer = null;
    this.selectedLayers = new Set();
    this.intersectionResults = [];
    this.isOpen = false;
  }

  /**
   * Initialize the intersection analyzer widget
   */
  initialize() {
    this.setupEventListeners();
    // Pre-select all Hail layers by default
    this.preselectHailLayers();
  }

  /**
   * Setup event listeners for the widget
   */
  setupEventListeners() {
    const analyzerBtn = document.getElementById("intersectionAnalyzerBtn");
    const closeBtn = document.getElementById("closeIntersectionAnalyzer");
    const uploadInput = document.getElementById("intersectionUploadInput");
    const uploadBtn = document.getElementById("intersectionUploadBtn");
    const applyBtn = document.getElementById("applyIntersectionBtn");
    const clearBtn = document.getElementById("clearIntersectionBtn");
    const selectAllBtn = document.getElementById("selectAllLayersBtn");

    if (analyzerBtn) {
      analyzerBtn.addEventListener("click", () => this.togglePanel());
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", () => this.closePanel());
    }

    if (uploadBtn && uploadInput) {
      uploadBtn.addEventListener("click", () => uploadInput.click());
      uploadInput.addEventListener("change", (e) => this.handleFileUpload(e));
    }

    if (applyBtn) {
      applyBtn.addEventListener("click", () => this.performIntersectionAnalysis());
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => this.clearAnalysis());
    }

    if (selectAllBtn) {
      selectAllBtn.addEventListener("click", () => this.toggleSelectAll());
    }

    // Setup collapsible sections
    this.setupCollapsibleSections();
  }

  /**
   * Setup collapsible section functionality
   */
  setupCollapsibleSections() {
    const headers = document.querySelectorAll('.collapsible-header');
    
    headers.forEach(header => {
      header.addEventListener('click', () => {
        const section = header.dataset.section;
        const content = document.getElementById(`${section}Section`);
        
        if (content) {
          const isCollapsed = content.classList.contains('collapsed');
          
          if (isCollapsed) {
            // Expand
            content.classList.remove('collapsed');
            header.classList.remove('collapsed');
          } else {
            // Collapse
            content.classList.add('collapsed');
            header.classList.add('collapsed');
          }
        }
      });
    });
  }

  /**
   * Pre-select all Hail layers
   */
  preselectHailLayers() {
    const map = this.stateManager.getMap();
    if (!map) return;

    // Find all Hail layers
    map.layers.forEach(layer => {
      if (layer.type === "group") {
        layer.layers.forEach(subLayer => {
          if (subLayer.layerId && subLayer.layerId.startsWith("hail-")) {
            this.selectedLayers.add(subLayer.layerId);
          }
        });
      }
    });

    this.updateLayerCheckboxes();
  }

  /**
   * Update layer checkboxes UI
   */
  updateLayerCheckboxes() {
    const container = document.getElementById("intersectionLayersList");
    if (!container) return;

    container.innerHTML = "";
    const map = this.stateManager.getMap();
    if (!map) return;

    // Get all Hail layers
    map.layers.forEach(layer => {
      if (layer.type === "group") {
        layer.layers.forEach(subLayer => {
          if (subLayer.layerId && subLayer.layerId.startsWith("hail-")) {
            const checkbox = this.createLayerCheckbox(subLayer);
            container.appendChild(checkbox);
          }
        });
      }
    });
  }

  /**
   * Toggle select all / deselect all layers
   */
  toggleSelectAll() {
    const container = document.getElementById("intersectionLayersList");
    if (!container) return;

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    const allChecked = Array.from(checkboxes).every(cb => cb.checked);
    
    // If all are checked, uncheck all. Otherwise, check all
    const newState = !allChecked;
    
    checkboxes.forEach(checkbox => {
      if (checkbox.checked !== newState) {
        checkbox.checked = newState;
        // Trigger change event to update selectedLayers and layer visibility
        checkbox.dispatchEvent(new Event('change'));
      }
    });

    // Update button text
    const selectAllBtn = document.getElementById("selectAllLayersBtn");
    if (selectAllBtn) {
      if (newState) {
        selectAllBtn.innerHTML = '<i class="fas fa-times-circle"></i> إلغاء تحديد الكل';
      } else {
        selectAllBtn.innerHTML = '<i class="fas fa-check-double"></i> تحديد الكل';
      }
    }
  }

  /**
   * Create checkbox for layer selection
   */
  createLayerCheckbox(layer) {
    const div = document.createElement("div");
    div.className = "layer-checkbox-item";
    div.style.cssText = "padding: 8px; display: flex; align-items: center; gap: 8px;";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = `layer-${layer.layerId}`;
    checkbox.checked = this.selectedLayers.has(layer.layerId);
    checkbox.addEventListener("change", (e) => {
      if (e.target.checked) {
        this.selectedLayers.add(layer.layerId);
        // Show layer on map
        this.setLayerVisibility(layer.layerId, true);
      } else {
        this.selectedLayers.delete(layer.layerId);
        // Hide layer on map
        this.setLayerVisibility(layer.layerId, false);
      }
      
      // Update select all button text
      this.updateSelectAllButtonText();
    });

    const label = document.createElement("label");
    label.htmlFor = `layer-${layer.layerId}`;
    label.textContent = layer.title;
    label.style.cursor = "pointer";

    div.appendChild(checkbox);
    div.appendChild(label);

    return div;
  }

  /**
   * Set layer visibility on the map
   */
  setLayerVisibility(layerId, visible) {
    const layer = this.findLayerById(layerId);
    if (layer) {
      layer.visible = visible;
    }
  }

  /**
   * Update select all button text based on current selection
   */
  updateSelectAllButtonText() {
    const container = document.getElementById("intersectionLayersList");
    const selectAllBtn = document.getElementById("selectAllLayersBtn");
    
    if (!container || !selectAllBtn) return;

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    const allChecked = Array.from(checkboxes).every(cb => cb.checked);
    
    if (allChecked) {
      selectAllBtn.innerHTML = '<i class="fas fa-times-circle"></i> إلغاء تحديد الكل';
    } else {
      selectAllBtn.innerHTML = '<i class="fas fa-check-double"></i> تحديد الكل';
    }
  }

  /**
   * Toggle panel visibility
   */
  togglePanel() {
    const panel = document.getElementById("intersectionAnalyzerPanel");
    if (!panel) return;

    this.isOpen = !this.isOpen;
    panel.style.display = this.isOpen ? "flex" : "none";

    if (this.isOpen) {
      this.updateLayerCheckboxes();
    }
  }

  /**
   * Close panel
   */
  closePanel() {
    const panel = document.getElementById("intersectionAnalyzerPanel");
    if (panel) {
      panel.style.display = "none";
      this.isOpen = false;
    }
  }

  /**
   * Handle file upload (CSV or GeoJSON)
   */
  async handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    const fileExtension = fileName.split(".").pop();

    try {
      if (fileExtension === "geojson" || fileExtension === "json") {
        await this.loadGeoJSON(file);
      } else if (fileExtension === "csv") {
        await this.loadCSV(file);
      } else {
        this.notificationManager.showNotification(
          "نوع الملف غير مدعوم. يرجى تحميل CSV أو GeoJSON",
          "error"
        );
      }
    } catch (error) {
      console.error("Error loading file:", error);
      this.notificationManager.showNotification(
        "خطأ في تحميل الملف",
        "error"
      );
    }
  }

  /**
   * Load GeoJSON file
   */
  async loadGeoJSON(file) {
    const [GeoJSONLayer, Graphic] = await Promise.all([
      loadModule("esri/layers/GeoJSONLayer"),
      loadModule("esri/Graphic"),
    ]);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const geojsonData = JSON.parse(e.target.result);
        const blob = new Blob([JSON.stringify(geojsonData)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);

        // Remove previous uploaded layer
        if (this.uploadedLayer) {
          const map = this.stateManager.getMap();
          map.remove(this.uploadedLayer);
        }

        this.uploadedLayer = new GeoJSONLayer({
          url: url,
          title: `تحليل: ${file.name}`,
          outFields: ["*"],
          renderer: {
            type: "simple",
            symbol: {
              type: "simple-fill",
              color: [255, 0, 0, 0.3],
              outline: {
                color: [255, 0, 0, 1],
                width: 2,
              },
            },
          },
        });

        await this.uploadedLayer.load();
        const map = this.stateManager.getMap();
        map.add(this.uploadedLayer);

        // Zoom to uploaded layer
        const view = this.stateManager.getView();
        if (view && this.uploadedLayer.fullExtent) {
          await view.goTo(this.uploadedLayer.fullExtent.expand(1.5), {
            duration: 1000,
            easing: "ease-in-out"
          }).catch(err => console.error("Error zooming to uploaded layer:", err));
        }

        // Update UI - change button text to show filename
        const uploadBtnText = document.getElementById("uploadBtnText");
        if (uploadBtnText) {
          uploadBtnText.textContent = file.name;
        }
        document.getElementById("applyIntersectionBtn").disabled = false;

        this.notificationManager.showNotification(
          `تم تحميل ${file.name} بنجاح`,
          "success"
        );
      } catch (error) {
        console.error("Error parsing GeoJSON:", error);
        this.notificationManager.showNotification(
          "خطأ في قراءة ملف GeoJSON",
          "error"
        );
      }
    };
    reader.readAsText(file);
  }

  /**
   * Add buffered layer to map for visualization
   */
  async addBufferedLayerToMap(bufferedFeatures, bufferDistance) {
    const [GraphicsLayer, Graphic] = await Promise.all([
      loadModule("esri/layers/GraphicsLayer"),
      loadModule("esri/Graphic"),
    ]);

    const map = this.stateManager.getMap();
    
    // Remove previous buffer layer if exists
    if (this.bufferLayer) {
      map.remove(this.bufferLayer);
    }

    // Create new buffer layer
    this.bufferLayer = new GraphicsLayer({
      title: `Buffer Zone (${bufferDistance}m)`,
      listMode: "show"
    });

    // Add buffered geometries as graphics
    bufferedFeatures.forEach(feature => {
      const graphic = new Graphic({
        geometry: feature.geometry,
        symbol: {
          type: "simple-fill",
          color: [0, 255, 255, 0.2], // Cyan with transparency
          outline: {
            color: [0, 255, 255, 1],
            width: 2,
            style: "dash"
          }
        },
        attributes: feature.attributes
      });
      this.bufferLayer.add(graphic);
    });

    map.add(this.bufferLayer);
  }

  /**
   * Load CSV file and convert to points
   */
  async loadCSV(file) {
    const [CSVLayer] = await Promise.all([loadModule("esri/layers/CSVLayer")]);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const csvText = e.target.result;
        const blob = new Blob([csvText], { type: "text/csv" });
        const url = URL.createObjectURL(blob);

        // Remove previous uploaded layer
        if (this.uploadedLayer) {
          const map = this.stateManager.getMap();
          map.remove(this.uploadedLayer);
        }

        this.uploadedLayer = new CSVLayer({
          url: url,
          title: `تحليل: ${file.name}`,
          outFields: ["*"],
          renderer: {
            type: "simple",
            symbol: {
              type: "simple-marker",
              color: [255, 0, 0, 0.8],
              size: 8,
              outline: {
                color: [255, 255, 255, 1],
                width: 1,
              },
            },
          },
        });

        await this.uploadedLayer.load();
        const map = this.stateManager.getMap();
        map.add(this.uploadedLayer);

        // Zoom to uploaded layer
        const view = this.stateManager.getView();
        if (view && this.uploadedLayer.fullExtent) {
          await view.goTo(this.uploadedLayer.fullExtent.expand(1.5), {
            duration: 1000,
            easing: "ease-in-out"
          }).catch(err => console.error("Error zooming to uploaded layer:", err));
        }

        // Update UI - change button text to show filename
        const uploadBtnText = document.getElementById("uploadBtnText");
        if (uploadBtnText) {
          uploadBtnText.textContent = file.name;
        }
        document.getElementById("applyIntersectionBtn").disabled = false;

        this.notificationManager.showNotification(
          `تم تحميل ${file.name} بنجاح`,
          "success"
        );
      } catch (error) {
        console.error("Error parsing CSV:", error);
        this.notificationManager.showNotification(
          "خطأ في قراءة ملف CSV",
          "error"
        );
      }
    };
    reader.readAsText(file);
  }

  /**
   * Perform intersection analysis
   */
  async performIntersectionAnalysis() {
    if (!this.uploadedLayer) {
      this.notificationManager.showNotification(
        "يرجى تحميل طبقة أولاً",
        "warning"
      );
      return;
    }

    if (this.selectedLayers.size === 0) {
      this.notificationManager.showNotification(
        "يرجى اختيار طبقة واحدة على الأقل",
        "warning"
      );
      return;
    }

    try {
      // Collapse all steps
      this.collapseAllSteps();
      
      const [geometryEngine] = await Promise.all([
        loadModule("esri/geometry/geometryEngine"),
      ]);

      this.intersectionResults = [];
      const map = this.stateManager.getMap();

      // Get buffer distance from input
      const bufferInput = document.getElementById("intersectionBufferDistance");
      const bufferDistance = bufferInput ? parseFloat(bufferInput.value) || 0 : 0;
      
      console.log("Buffer input element:", bufferInput);
      console.log("Buffer input value:", bufferInput?.value);
      console.log("Parsed buffer distance:", bufferDistance);

      // Show loading with progress
      this.showLoading(true);
      this.updateLoadingProgress("جاري تحميل المعالم...", 0, 0);

      // Query uploaded layer features
      const uploadedQuery = this.uploadedLayer.createQuery();
      uploadedQuery.returnGeometry = true;
      uploadedQuery.outFields = ["*"];
      const uploadedFeatures = await this.uploadedLayer.queryFeatures(uploadedQuery);

      // Apply buffer if distance > 0
      let processedFeatures = uploadedFeatures.features;
      if (bufferDistance > 0) {
        const totalFeatures = uploadedFeatures.features.length;
        this.updateLoadingProgress(`جاري إنشاء Buffer بمسافة ${bufferDistance} متر...`, 0, totalFeatures);
        
        processedFeatures = [];
        
        // Process in batches for better performance
        const batchSize = Math.max(1, Math.floor(totalFeatures / 20)); // Update progress 20 times max
        
        for (let i = 0; i < uploadedFeatures.features.length; i++) {
          const feature = uploadedFeatures.features[i];
          
          const bufferedGeometry = geometryEngine.geodesicBuffer(feature.geometry, bufferDistance, "meters");
          processedFeatures.push({
            ...feature,
            geometry: bufferedGeometry,
            originalGeometry: feature.geometry
          });
          
          // Update progress only at batch intervals
          if ((i + 1) % batchSize === 0 || i === totalFeatures - 1) {
            this.updateLoadingProgress(`جاري إنشاء Buffer...`, i + 1, totalFeatures);
            await new Promise(resolve => setTimeout(resolve, 0));
          }
        }
        
        // Add buffered layer to map for visualization
        await this.addBufferedLayerToMap(processedFeatures, bufferDistance);
        
        this.notificationManager.showNotification(
          `تم تطبيق Buffer بمسافة ${bufferDistance} متر`,
          "success"
        );
      }

      // Calculate total operations for progress
      let totalOperations = 0;
      for (const layerId of this.selectedLayers) {
        const targetLayer = this.findLayerById(layerId);
        if (targetLayer) {
          const targetQuery = targetLayer.createQuery();
          targetQuery.returnGeometry = true;
          targetQuery.where = "1=1";
          const targetFeatures = await targetLayer.queryFeatures(targetQuery);
          totalOperations += processedFeatures.length * targetFeatures.features.length;
        }
      }

      // Process each selected layer
      let currentOperation = 0;
      const updateInterval = Math.max(1, Math.floor(totalOperations / 50)); // Update progress 50 times max
      
      for (const layerId of this.selectedLayers) {
        const targetLayer = this.findLayerById(layerId);
        if (!targetLayer) continue;

        this.updateLoadingProgress(`جاري تحليل التقاطعات مع ${targetLayer.title}...`, currentOperation, totalOperations);

        const targetQuery = targetLayer.createQuery();
        targetQuery.returnGeometry = true;
        targetQuery.outFields = ["*"];
        const targetFeatures = await targetLayer.queryFeatures(targetQuery);

        // Find intersections
        for (const uploadedFeature of processedFeatures) {
          for (const targetFeature of targetFeatures.features) {
            currentOperation++;
            
            // Check intersection
            if (
              geometryEngine.intersects(
                uploadedFeature.geometry,
                targetFeature.geometry
              )
            ) {
              const intersection = geometryEngine.intersect(
                uploadedFeature.geometry,
                targetFeature.geometry
              );

              if (intersection) {
                this.intersectionResults.push({
                  layerId: layerId,
                  layerTitle: targetLayer.title,
                  uploadedFeature: uploadedFeature,
                  targetFeature: targetFeature,
                  intersectionGeometry: intersection,
                });
              }
            }
            
            // Update progress only at intervals
            if (currentOperation % updateInterval === 0 || currentOperation === totalOperations) {
              this.updateLoadingProgress(`جاري تحليل التقاطعات مع ${targetLayer.title}...`, currentOperation, totalOperations);
              await new Promise(resolve => setTimeout(resolve, 0));
            }
          }
        }
      }

      this.showLoading(false);
      this.displayResults();
    } catch (error) {
      console.error("Error performing intersection analysis:", error);
      this.showLoading(false);
      this.notificationManager.showNotification(
        "خطأ في تحليل التقاطعات",
        "error"
      );
    }
  }

  /**
   * Find layer by ID
   */
  findLayerById(layerId) {
    const map = this.stateManager.getMap();
    let foundLayer = null;

    map.layers.forEach(layer => {
      if (layer.type === "group") {
        layer.layers.forEach(subLayer => {
          if (subLayer.layerId === layerId) {
            foundLayer = subLayer;
          }
        });
      }
    });

    return foundLayer;
  }

  /**
   * Display intersection results
   */
  displayResults() {
    const resultsContainer = document.getElementById("intersectionResults");
    if (!resultsContainer) return;

    resultsContainer.innerHTML = "";

    if (this.intersectionResults.length === 0) {
      resultsContainer.innerHTML = `
        <div style="padding: 20px; text-align: center; color: #666;">
          <p>لم يتم العثور على تقاطعات</p>
        </div>
      `;
      return;
    }

    // Group by layer
    const groupedResults = {};
    this.intersectionResults.forEach(result => {
      if (!groupedResults[result.layerId]) {
        groupedResults[result.layerId] = {
          title: result.layerTitle,
          count: 0,
          intersections: [],
        };
      }
      groupedResults[result.layerId].count++;
      groupedResults[result.layerId].intersections.push(result);
    });

    // Create summary with download and view buttons
    const summary = document.createElement("div");
    summary.className = "intersection-summary";
    summary.innerHTML = `
      <div class="summary-header" id="analysis-summary-header">
        <i class="fas fa-chart-pie"></i>
        <h4>ملخص التحليل</h4>
      </div>
      <div class="summary-stats">
        <div class="stat-item">
          <span class="stat-label">إجمالي التقاطعات</span>
          <span class="stat-value">${this.intersectionResults.length}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">عدد الطبقات</span>
          <span class="stat-value">${Object.keys(groupedResults).length}</span>
        </div>
      </div>
      <div class="summary-actions">
        <button id="viewReportBtn" class="icon-btn view-btn" title="عرض التقرير">
          <i class="fas fa-eye"></i>
        </button>
        <button id="downloadReportBtn" class="icon-btn download-btn" title="تحميل التقرير">
          <i class="fas fa-download"></i>
        </button>
      </div>
    `;
    resultsContainer.appendChild(summary);

    // Add button event listeners
    const viewBtn = summary.querySelector("#viewReportBtn");
    const downloadBtn = summary.querySelector("#downloadReportBtn");
    
    if (viewBtn) {
      viewBtn.addEventListener("click", () => this.viewReport(groupedResults));
    }
    
    if (downloadBtn) {
      downloadBtn.addEventListener("click", () => this.downloadReport(groupedResults));
    }

    // Create results for each layer
    Object.keys(groupedResults).forEach((layerId, index) => {
      const group = groupedResults[layerId];
      const groupDiv = this.createResultGroup(group, index);
      resultsContainer.appendChild(groupDiv);
    });

    // Auto-collapse the steps after showing results
    this.collapseAllSteps();
  }

  /**
   * Collapse all step sections to show results better
   */
  collapseAllSteps() {
    const sections = ['upload', 'layers', 'actions'];
    
    sections.forEach(section => {
      const content = document.getElementById(`${section}Section`);
      const header = document.querySelector(`[data-section="${section}"]`);
      
      if (content && header) {
        content.classList.add('collapsed');
        header.classList.add('collapsed');
      }
    });
  }

  /**
   * Get a display name for a feature
   * @param {Object} feature - The feature object
   * @param {string} layerId - The layer ID
   * @returns {string} Display name
   */
  getFeatureName(feature, layerId) {
    if (!feature || !feature.attributes) return "غير معروف";

    const attrs = feature.attributes;
    
    // Try common name fields based on layer type
    const nameFields = [
      // Arabic names
      "AMANAARNAME", "MUNICIPALITYARNAME", "DISTRICTARNAME", 
      "PLANARNAME", "NAME", "Name", "name",
      // English names
      "AMANAENAME", "MUNICIPALITYENAME", "DISTRICTENAME",
      "PLANENAME", "NAME_EN", "Name_EN",
      // Codes as fallback
      "AMANACODE", "MUNICIPALITYCODE", "DISTRICTCODE", 
      "PLANNUMBER", "CODE", "ID", "OBJECTID"
    ];

    // Try each field
    for (const field of nameFields) {
      if (attrs[field] && attrs[field] !== null && attrs[field] !== "") {
        return String(attrs[field]);
      }
    }

    // If no name found, return object ID or unknown
    return attrs.OBJECTID ? `معرف ${attrs.OBJECTID}` : "غير معروف";
  }

  /**
   * Generate report HTML with creative design
   */
  async generateReportHTML(groupedResults) {
    try {
      const [geometryEngine] = await Promise.all([
        loadModule("esri/geometry/geometryEngine"),
      ]);

      // Get current date and time
      const now = new Date();
      const dateStr = now.toLocaleDateString("ar-SA");
      const timeStr = now.toLocaleTimeString("ar-SA");

      // Build HTML report
      let reportHTML = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>تقرير تحليل التقاطعات</title>
  <style>
    body {
      font-family: 'Arial', 'Tahoma', sans-serif;
      direction: rtl;
      padding: 40px;
      background: #f5f5f5;
    }
    .report-container {
      max-width: 1000px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      border-radius: 8px;
    }
    .header {
      text-align: center;
      border-bottom: 3px solid #1976d2;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #1976d2;
      margin: 0 0 10px 0;
      font-size: 28px;
    }
    .header .date {
      color: #666;
      font-size: 14px;
    }
    .summary {
      background: #e3f2fd;
      padding: 20px;
      border-radius: 8px;
      margin-bottom: 30px;
      border-right: 4px solid #1976d2;
    }
    .summary h2 {
      color: #1976d2;
      margin: 0 0 15px 0;
      font-size: 20px;
    }
    .summary-item {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid #bbdefb;
    }
    .summary-item:last-child {
      border-bottom: none;
    }
    .summary-label {
      font-weight: bold;
      color: #333;
    }
    .summary-value {
      color: #1976d2;
      font-weight: bold;
      font-size: 18px;
    }
    .layer-section {
      margin-bottom: 30px;
      border: 1px solid #ddd;
      border-radius: 8px;
      overflow: hidden;
    }
    .layer-header {
      background: #1976d2;
      color: white;
      padding: 15px 20px;
      font-size: 18px;
      font-weight: bold;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .layer-count {
      background: white;
      color: #1976d2;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 14px;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
    }
    .details-table th {
      background: #f5f5f5;
      padding: 12px;
      text-align: right;
      font-weight: bold;
      border-bottom: 2px solid #ddd;
      color: #333;
    }
    .details-table td {
      padding: 12px;
      border-bottom: 1px solid #eee;
      color: #555;
    }
    .details-table tr:hover {
      background: #f9f9f9;
    }
    .area-value {
      color: #4caf50;
      font-weight: bold;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 2px solid #ddd;
      text-align: center;
      color: #999;
      font-size: 12px;
    }
    @media print {
      body {
        padding: 0;
        background: white;
      }
      .report-container {
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="report-container">
    <div class="header">
      <h1>تقرير تحليل التقاطعات المكانية</h1>
      <div class="date">تاريخ التقرير: ${dateStr} - ${timeStr}</div>
    </div>

    <div class="summary">
      <h2>ملخص التحليل</h2>
      <div class="summary-item">
        <span class="summary-label">إجمالي عدد التقاطعات:</span>
        <span class="summary-value">${this.intersectionResults.length}</span>
      </div>
      <div class="summary-item">
        <span class="summary-label">عدد الطبقات المتقاطعة:</span>
        <span class="summary-value">${Object.keys(groupedResults).length}</span>
      </div>
      <div class="summary-item">
        <span class="summary-label">اسم الطبقة المحملة:</span>
        <span class="summary-value">${this.uploadedLayer ? this.uploadedLayer.title : "غير معروف"}</span>
      </div>
    </div>

    <h2 style="color: #1976d2; margin-bottom: 20px;">التفاصيل</h2>
`;

      // Add details for each layer
      for (const layerId of Object.keys(groupedResults)) {
        const group = groupedResults[layerId];
        
        reportHTML += `
    <div class="layer-section">
      <div class="layer-header">
        <span>${group.title}</span>
        <span class="layer-count">${group.count} تقاطع</span>
      </div>
      <table class="details-table">
        <thead>
          <tr>
            <th style="width: 50px;">#</th>
            <th>اسم التقاطع</th>
            <th style="width: 150px;">المساحة المتقاطعة</th>
          </tr>
        </thead>
        <tbody>
`;

        // Add each intersection
        for (let i = 0; i < group.intersections.length; i++) {
          const result = group.intersections[i];
          const featureName = this.getFeatureName(result.targetFeature, result.layerId);
          
          // Calculate area if polygon
          let areaText = "غير متاح";
          if (result.intersectionGeometry && result.intersectionGeometry.type === "polygon") {
            try {
              const areaSqMeters = geometryEngine.geodesicArea(result.intersectionGeometry, "square-meters");
              if (areaSqMeters > 10000) {
                const areaSqKm = (areaSqMeters / 1000000).toFixed(2);
                areaText = `${areaSqKm} كم²`;
              } else {
                areaText = `${areaSqMeters.toFixed(2)} م²`;
              }
            } catch (error) {
              console.warn("Error calculating area:", error);
            }
          } else if (result.intersectionGeometry && result.intersectionGeometry.type === "polyline") {
            try {
              const lengthMeters = geometryEngine.geodesicLength(result.intersectionGeometry, "meters");
              if (lengthMeters > 1000) {
                const lengthKm = (lengthMeters / 1000).toFixed(2);
                areaText = `${lengthKm} كم (طول)`;
              } else {
                areaText = `${lengthMeters.toFixed(2)} م (طول)`;
              }
            } catch (error) {
              console.warn("Error calculating length:", error);
            }
          } else if (result.intersectionGeometry && result.intersectionGeometry.type === "point") {
            areaText = "نقطة";
          }

          reportHTML += `
          <tr>
            <td>${i + 1}</td>
            <td>${featureName}</td>
            <td class="area-value">${areaText}</td>
          </tr>
`;
        }

        reportHTML += `
        </tbody>
      </table>
    </div>
`;
      }

      // Add footer
      reportHTML += `
    <div class="footer">
      <p>تم إنشاء هذا التقرير بواسطة نظام تحليل التقاطعات المكانية</p>
      <p>© ${now.getFullYear()} - جميع الحقوق محفوظة</p>
    </div>
  </div>
</body>
</html>
`;

      // Create and download the report
      const blob = new Blob([reportHTML], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `تقرير_التقاطعات_${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      this.notificationManager.showNotification(
        "تم تحميل التقرير بنجاح",
        "success"
      );
    } catch (error) {
      console.error("Error generating report:", error);
      this.notificationManager.showNotification(
        "خطأ في إنشاء التقرير",
        "error"
      );
    }
  }

  /**
   * Create result group for a layer
   */
  createResultGroup(group, index) {
    const div = document.createElement("div");
    div.style.cssText = "margin-bottom: 15px; border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 12px; overflow: hidden; background: rgba(255, 255, 255, 0.08);";

    const header = document.createElement("div");
    header.style.cssText = "padding: 12px 15px; background: rgba(25, 118, 210, 0.2); cursor: pointer; display: flex; justify-content: space-between; align-items: center; color: rgba(255, 255, 255, 0.95);";
    header.innerHTML = `
      <span><strong>${group.title}</strong></span>
      <span style="background: rgb(61 65 69 / 95%); color: white; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: bold;">${group.count}</span>
    `;

    const content = document.createElement("div");
    content.style.cssText = "display: none;";
    content.id = `result-group-${index}`;

    // Add intersections
    group.intersections.forEach((result, i) => {
      // Get names for both features
      const targetFeatureName = this.getFeatureName(result.targetFeature, result.layerId);
      
      const item = document.createElement("div");
      item.style.cssText = "padding: 12px 15px; border-bottom: 1px solid rgba(255, 255, 255, 0.1); display: flex; justify-content: space-between; align-items: center; background: rgba(0, 0, 0, 0.1);";
      
      item.innerHTML = `
        <div style="flex: 1;">
          <span class="intersection-label"><strong style="color: rgb(255 255 255 / 95%);font-weight: normal; text-shadow: 0 1px 2px #000, 0 0 6px #000;
">${targetFeatureName}</strong></span>
        </div>
        <button class="zoom-to-intersection" data-index="${i}" data-group="${index}" style="padding: 6px 16px; background: linear-gradient(135deg, rgb(61 65 69 / 95%), rgb(61 65 69 / 95%)); color: white; border: 1px solid rgba(255, 255, 255, 0.4); border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 13px; margin-right: 10px;">
          تكبير
        </button>
      `;

      const btn = item.querySelector(".zoom-to-intersection");
      btn.addEventListener("click", () => this.zoomToIntersection(result));

      content.appendChild(item);
    });

    header.addEventListener("click", () => {
      const isVisible = content.style.display === "block";
      content.style.display = isVisible ? "none" : "block";
    });

    div.appendChild(header);
    div.appendChild(content);

    return div;
  }

  /**
   * Zoom to intersection
   */
  async zoomToIntersection(result) {
    const view = this.stateManager.getView();
    if (!view || !result.intersectionGeometry) return;

    try {
      await view.goTo({
        target: result.intersectionGeometry,
        zoom: 13,
      });

      // Highlight the intersection
      this.highlightIntersection(result.intersectionGeometry);
    } catch (error) {
      console.error("Error zooming to intersection:", error);
    }
  }

  /**
   * Highlight intersection geometry
   */
  async highlightIntersection(geometry) {
    const [Graphic] = await Promise.all([loadModule("esri/Graphic")]);

    const view = this.stateManager.getView();
    const flashLayer = this.stateManager.getFlashGraphicsLayer();

    if (!flashLayer) return;

    // Clear previous highlights
    flashLayer.removeAll();

    // Create highlight graphic
    const highlightGraphic = new Graphic({
      geometry: geometry,
      symbol: {
        type: "simple-fill",
        color: [255, 255, 0, 0.5],
        outline: {
          color: [255, 255, 0, 1],
          width: 3,
        },
      },
    });

    flashLayer.add(highlightGraphic);

    // Remove after 3 seconds
    setTimeout(() => {
      flashLayer.remove(highlightGraphic);
    }, 3000);
  }

  /**
   * Clear analysis
   */
  clearAnalysis() {
    // Remove uploaded layer
    if (this.uploadedLayer) {
      const map = this.stateManager.getMap();
      map.remove(this.uploadedLayer);
      this.uploadedLayer = null;
    }

    // Clear results
    this.intersectionResults = [];
    const resultsContainer = document.getElementById("intersectionResults");
    if (resultsContainer) {
      resultsContainer.innerHTML = "";
    }

    // Reset UI
    const uploadBtnText = document.getElementById("uploadBtnText");
    if (uploadBtnText) {
      uploadBtnText.textContent = "اختر ملف (CSV أو GeoJSON)";
    }
    document.getElementById("applyIntersectionBtn").disabled = true;
    document.getElementById("intersectionUploadInput").value = "";

    this.notificationManager.showNotification("تم مسح التحليل", "success");
  }

  /**
   * Show/hide loading indicator
   */
  showLoading(show) {
    const loadingDiv = document.getElementById("intersectionLoading");
    if (loadingDiv) {
      loadingDiv.style.display = show ? "flex" : "none";
    }
  }

  /**
   * Update loading progress with detailed information
   */
  updateLoadingProgress(message, current, total) {
    const loadingDiv = document.getElementById("intersectionLoading");
    if (loadingDiv) {
      const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
      loadingDiv.innerHTML = `
        <i class="fas fa-spinner fa-spin"></i>
        <p>${message}</p>
        ${total > 0 ? `<p style="font-size: 14px; margin-top: 5px;">معالجة ${current} من ${total} (${percentage}%)</p>` : ''}
      `;
    }
  }

  /**
   * View report in a new tab/window
   */
  async viewReport(groupedResults) {
    try {
      const reportHTML = await this.generateCreativeReportHTML(groupedResults);
      
      // Open in new window
      const reportWindow = window.open("", "_blank");
      if (reportWindow) {
        reportWindow.document.write(reportHTML);
        reportWindow.document.close();
        
        this.notificationManager.showNotification(
          "تم فتح التقرير في نافذة جديدة",
          "success"
        );
      } else {
        this.notificationManager.showNotification(
          "يرجى السماح بفتح النوافذ المنبثقة",
          "warning"
        );
      }
    } catch (error) {
      console.error("Error viewing report:", error);
      this.notificationManager.showNotification(
        "خطأ في عرض التقرير",
        "error"
      );
    }
  }

  /**
   * Download report as HTML file
   */
  async downloadReport(groupedResults) {
    try {
      const reportHTML = await this.generateCreativeReportHTML(groupedResults);
      
      // Create and download the report
      const now = new Date();
      const blob = new Blob([reportHTML], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `تقرير_التقاطعات_${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      this.notificationManager.showNotification(
        "تم تحميل التقرير بنجاح",
        "success"
      );
    } catch (error) {
      console.error("Error downloading report:", error);
      this.notificationManager.showNotification(
        "خطأ في تحميل التقرير",
        "error"
      );
    }
  }

  /**
   * Generate creative report HTML
   */
  async generateCreativeReportHTML(groupedResults) {
    const [geometryEngine] = await Promise.all([
      loadModule("esri/geometry/geometryEngine"),
    ]);

    return await generateInteractiveReportHTML(this, groupedResults, geometryEngine);
  }


}
