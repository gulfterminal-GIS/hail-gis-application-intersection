/**
 * Generate interactive report HTML with map visualization
 * This function creates a split-screen report with:
 * - Interactive map on the left showing intersected features
 * - Report panel on the right (35% width)
 * - Highlighted intersection areas in red
 */
export async function generateInteractiveReportHTML(intersectionAnalyzer, groupedResults, geometryEngine) {
  const now = new Date();
  const dateStr = now.toLocaleDateString("ar-SA");
  const timeStr = now.toLocaleTimeString("ar-SA");

  // Calculate totals
  let totalArea = 0;
  let totalLength = 0;
  
  for (const layerId of Object.keys(groupedResults)) {
    const group = groupedResults[layerId];
    for (const result of group.intersections) {
      if (result.intersectionGeometry && result.intersectionGeometry.type === "polygon") {
        try {
          totalArea += geometryEngine.geodesicArea(result.intersectionGeometry, "square-meters");
        } catch (e) {}
      } else if (result.intersectionGeometry && result.intersectionGeometry.type === "polyline") {
        try {
          totalLength += geometryEngine.geodesicLength(result.intersectionGeometry, "meters");
        } catch (e) {}
      }
    }
  }

  const totalAreaKm = (totalArea / 1000000).toFixed(2);
  const totalLengthKm = (totalLength / 1000).toFixed(2);

  // Prepare map data - collect all intersected features and intersection geometries
  const mapData = {
    uploadedLayer: [],
    bufferLayer: [],
    intersectedFeatures: [],
    intersectionHighlights: []
  };

  // Add uploaded layer features - query from GeoJSONLayer
  if (intersectionAnalyzer.uploadedLayer) {
    try {
      const query = intersectionAnalyzer.uploadedLayer.createQuery();
      query.where = "1=1";
      query.outFields = ["*"];
      const results = await intersectionAnalyzer.uploadedLayer.queryFeatures(query);
      
      results.features.forEach(feature => {
        if (feature.geometry) {
          mapData.uploadedLayer.push({
            geometry: feature.geometry.toJSON(),
            attributes: feature.attributes || {}
          });
        }
      });
    } catch (error) {
      console.error("Error querying uploaded layer:", error);
    }
  }

  // Add buffer layer features if exists
  if (intersectionAnalyzer.bufferLayer && intersectionAnalyzer.bufferLayer.graphics) {
    intersectionAnalyzer.bufferLayer.graphics.forEach(graphic => {
      if (graphic.geometry) {
        mapData.bufferLayer.push({
          geometry: graphic.geometry.toJSON(),
          attributes: graphic.attributes || {}
        });
      }
    });
  }

  // Add intersected features and highlights
  for (const layerId of Object.keys(groupedResults)) {
    const group = groupedResults[layerId];
    for (const result of group.intersections) {
      // Add the target feature
      if (result.targetFeature && result.targetFeature.geometry) {
        const geom = result.targetFeature.geometry;
        const geomJSON = geom.toJSON ? geom.toJSON() : geom;
        mapData.intersectedFeatures.push({
          geometry: geomJSON,
          attributes: result.targetFeature.attributes || {},
          layerId: result.layerId
        });
      }
      
      // Add intersection highlight
      if (result.intersectionGeometry) {
        const geom = result.intersectionGeometry;
        const geomJSON = geom.toJSON ? geom.toJSON() : geom;
        mapData.intersectionHighlights.push({
          geometry: geomJSON
        });
      }
    }
  }

  const mapDataJSON = JSON.stringify(mapData);

  // Build report HTML
  let reportContent = '';
  let featureIndex = 0;
  
  for (const layerId of Object.keys(groupedResults)) {
    const group = groupedResults[layerId];
    const cardId = `layer-card-${layerId.replace(/[^a-zA-Z0-9]/g, '-')}`;
    reportContent += `<div class="layer-card">
<div class="layer-header" onclick="toggleLayerCard('${cardId}')" style="cursor:pointer">
<div class="layer-title">
<i class="fas fa-chevron-left collapse-icon" id="${cardId}-icon" style="transition:transform 0.3s;margin-left:8px"></i>
<i class="fas fa-layer-group"></i> ${group.title}
</div>
<div class="layer-badge">${group.count} تقاطع</div>
</div>
<div class="table-container collapsed" id="${cardId}" style="max-height:0;overflow:hidden;transition:max-height 0.3s ease">
<table>
<thead><tr>
<th style="width:60px;text-align:center">#</th>
<th>اسم التقاطع</th>
<th style="width:150px;text-align:center">المساحة / الطول</th>
<th style="width:100px;text-align:center">الإجراءات</th>
</tr></thead>
<tbody>`;

    for (let i = 0; i < group.intersections.length; i++) {
      const result = group.intersections[i];
      const featureName = intersectionAnalyzer.getFeatureName(result.targetFeature, result.layerId);
      
      let areaText = "غير متاح";
      let areaIcon = "fa-question";
      
      if (result.intersectionGeometry) {
        try {
          if (result.intersectionGeometry.type === "polygon") {
            const areaSqMeters = geometryEngine.geodesicArea(result.intersectionGeometry, "square-meters");
            areaText = areaSqMeters > 10000 ? `${(areaSqMeters / 1000000).toFixed(2)} كم²` : `${areaSqMeters.toFixed(2)} م²`;
            areaIcon = "fa-vector-square";
          } else if (result.intersectionGeometry.type === "polyline") {
            const lengthMeters = geometryEngine.geodesicLength(result.intersectionGeometry, "meters");
            areaText = lengthMeters > 1000 ? `${(lengthMeters / 1000).toFixed(2)} كم` : `${lengthMeters.toFixed(2)} م`;
            areaIcon = "fa-route";
          } else if (result.intersectionGeometry.type === "point") {
            areaText = "نقطة";
            areaIcon = "fa-map-marker-alt";
          }
        } catch (e) {}
      }

      reportContent += `<tr>
<td style="text-align:center"><span class="row-number">${i + 1}</span></td>
<td><span class="feature-name"><i class="fas fa-map-pin"></i> ${featureName}</span></td>
<td style="text-align:center"><span class="area-badge"><i class="fas ${areaIcon}"></i> ${areaText}</span></td>
<td style="text-align:center"><button class="zoom-btn" data-feature-index="${featureIndex}" onclick="zoomToFeature(${featureIndex})"><i class="fas fa-search-plus"></i> تكبير</button></td>
</tr>`;
      featureIndex++;
    }

    reportContent += `</tbody></table></div></div>`;
  }

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>تقرير تحليل التقاطعات</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
<link rel="stylesheet" href="https://js.arcgis.com/4.28/esri/themes/light/main.css">
<style>
@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Cairo','Arial',sans-serif;direction:rtl;overflow:hidden;height:100vh;width:100vw}
#mapView{position:fixed;top:0;right:0;width:100%;height:100%;z-index:1}
.report-panel{position:fixed;top:0;left:0;width:35%;height:100vh;background:#fff;box-shadow:5px 0 30px rgba(0,0,0,0.3);overflow-y:auto;z-index:2;animation:slideInLeft 0.6s cubic-bezier(0.34,1.56,0.64,1)}
@keyframes slideInLeft{from{opacity:0;transform:translateX(-100%)}to{opacity:1;transform:translateX(0)}}
.container{background:#fff}
.header{background:linear-gradient(135deg,#1976d2 0%,#1565c0 100%);color:#fff;padding:20px 25px;text-align:center;position:relative;overflow:hidden}
.header::before{content:'';position:absolute;top:-50%;right:-50%;width:200%;height:200%;background:radial-gradient(circle,rgba(255,255,255,0.1) 0%,transparent 70%);animation:pulse 3s ease-in-out infinite}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
.report-layer-item:hover{background:rgba(255,255,255,0.1)!important;border-color:rgba(255,255,255,0.2)!important;transform:translateX(-4px)}
.header-content{position:relative;z-index:1}
.header h1{font-size:24px;font-weight:700;margin-bottom:0px;text-shadow:2px 2px 4px rgba(0,0,0,0.2)}
.header .subtitle{font-size:13px;opacity:0.9;margin-bottom:6px}
.header .date{display:inline-block;background:rgba(255,255,255,0.2);padding:6px 15px;border-radius:20px;font-size:12px;backdrop-filter:blur(10px)}
.stats-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:15px;padding:15px 15px;background:#f8f9fa}
.stat-card{background:#fff;padding:10px;border-radius:12px;box-shadow:0 4px 15px rgba(0,0,0,0.1);text-align:center;transition:transform 0.3s,box-shadow 0.3s;border-top:3px solid}
.stat-card:nth-child(1){border-top-color:#1976d2}
.stat-card:nth-child(2){border-top-color:#4caf50}
.stat-card:nth-child(3){border-top-color:#ff9800}
.stat-card:nth-child(4){border-top-color:#e91e63}
.stat-card:hover{transform:translateY(-3px);box-shadow:0 8px 25px rgba(0,0,0,0.15)}
.stat-icon{font-size:28px;margin-bottom:10px}
.stat-card:nth-child(1) .stat-icon{color:#1976d2}
.stat-card:nth-child(2) .stat-icon{color:#4caf50}
.stat-card:nth-child(3) .stat-icon{color:#ff9800}
.stat-card:nth-child(4) .stat-icon{color:#e91e63}
.stat-value{font-size:28px;font-weight:700;margin-top: -19px;margin-bottom:0px;background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
.stat-label{color:#666;font-size:11px;font-weight:600}
.content{padding:9px 20px}
.section-title{font-size:18px;font-weight:700;color:#1976d2;margin-bottom:20px;padding-bottom:8px;border-bottom:2px solid #1976d2;display:flex;align-items:center;gap:8px}
.layer-card{background:#fff;border-radius:12px;box-shadow:0 4px 15px rgba(0,0,0,0.1);margin-bottom:15px;overflow:hidden;transition:transform 0.3s}
.layer-card:hover{transform:translateY(-2px);box-shadow:0 8px 25px rgba(0,0,0,0.15)}
.layer-header{background:linear-gradient(135deg,#1976d2 0%,#1565c0 100%);color:#fff;padding:15px 20px;display:flex;justify-content:space-between;align-items:center;transition:background 0.3s}
.layer-header:hover{background:linear-gradient(135deg,#1565c0 0%,#0d47a1 100%)}
.layer-title{font-size:16px;font-weight:700;display:flex;align-items:center;gap:8px}
.collapse-icon{font-size:14px}
.layer-badge{background:rgba(255,255,255,0.3);padding:4px 12px;border-radius:15px;font-size:12px;font-weight:600;backdrop-filter:blur(10px)}
.table-container{overflow-x:auto}
.table-container.collapsed{max-height:0!important}
table{width:100%;border-collapse:collapse}
thead{background:linear-gradient(135deg,#f5f5f5 0%,#e0e0e0 100%)}
th{padding:12px 10px;text-align:right;font-weight:700;color:#333;font-size:12px;text-transform:uppercase;letter-spacing:0.5px}
td{padding:12px 15px;border-bottom:1px solid #f0f0f0;color:#555;font-size:13px}
tbody tr{transition:background 0.2s}
tbody tr:hover{background:#f8f9fa}
.row-number{background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);color:#fff;width:30px;height:30px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:12px}
.feature-name{font-weight:600;color:#1976d2}
.area-badge{display:inline-block;background:linear-gradient(135deg,#4caf50 0%,#45a049 100%);color:#fff;padding:5px 12px;border-radius:15px;font-weight:600;font-size:11px}
.zoom-btn{background:linear-gradient(135deg,#1976d2 0%,#1565c0 100%);color:#fff;border:1px solid rgba(255,255,255,0.4);border-radius:10px;padding:6px 12px;cursor:pointer;font-size:12px;font-weight:600;transition:all 0.3s ease;font-family:'Cairo','Arial',sans-serif}
.zoom-btn:hover{transform:translateY(-2px);box-shadow:0 4px 12px rgba(25,118,210,0.4)}
.zoom-btn i{margin-left:5px}
.footer{background:linear-gradient(135deg,#2c3e50 0%,#34495e 100%);color:#fff;padding:20px;text-align:center}
.footer p{margin:8px 0;opacity:0.9;font-size:12px}
.footer-logo{font-size:18px;font-weight:700;margin-bottom:8px}
.legend{position:fixed;bottom:20px;right:20px;background:rgba(255,255,255,0.95);backdrop-filter:blur(10px);padding:15px;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.2);z-index:3;font-size:13px}
.legend-title{font-weight:700;margin-bottom:10px;color:#1976d2;display:flex;align-items:center;gap:8px}
.legend-item{display:flex;align-items:center;gap:10px;margin:8px 0}
.legend-color{width:20px;height:20px;border-radius:4px;border:2px solid rgba(0,0,0,0.2)}
#reportLayerList .esri-layer-list{background:transparent;color:rgba(255,255,255,0.95)}
#reportLayerList .esri-layer-list__item{background:transparent;border-bottom:1px solid rgba(255,255,255,0.1);padding:8px 0}
#reportLayerList .esri-layer-list__item:hover{background:rgba(255,255,255,0.08)}
#reportLayerList .esri-layer-list__item-title{color:rgba(255,255,255,0.95);font-weight:600;font-size:13px;text-shadow:0 1px 2px rgba(0,0,0,0.3)}
#reportLayerList .esri-layer-list__item-toggle{color:#11D0BC}
#reportLayerList .esri-layer-list__item-toggle:hover{background:rgba(17,208,188,0.2)}
#reportLayerList .esri-widget{background:transparent;color:rgba(255,255,255,0.95)}
#reportLayerList .esri-icon-check-mark{color:#4CAF50}
#reportLayerList .esri-layer-list__item-actions-menu-item{color:rgba(255,255,255,0.95)}
#reportLayerList .esri-layer-list__item-actions-menu-item:hover{background:rgba(255,255,255,0.1)}
@media (max-width:1200px){.report-panel{width:45%}}
@media (max-width:768px){.report-panel{width:100%}}
</style>
</head>
<body>
<div id="mapView"></div>
<div class="report-panel">
<div class="container">
<div class="header">
<div class="header-content">
<h1><i class="fas fa-chart-line"></i> تقرير تحليل التقاطعات المكانية</h1>
<div class="subtitle">تحليل شامل للتقاطعات المكانية بين الطبقات الجغرافية</div>
<div class="date"><i class="far fa-calendar-alt"></i> ${dateStr} | <i class="far fa-clock"></i> ${timeStr}</div>
</div>
</div>
<div class="stats-grid">
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-layer-group"></i></div>
<div class="stat-value">${intersectionAnalyzer.intersectionResults.length}</div>
<div class="stat-label">إجمالي التقاطعات</div>
</div>
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-map"></i></div>
<div class="stat-value">${Object.keys(groupedResults).length}</div>
<div class="stat-label">عدد الطبقات</div>
</div>
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-vector-square"></i></div>
<div class="stat-value">${totalAreaKm}</div>
<div class="stat-label">المساحة الكلية (كم²)</div>
</div>
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-route"></i></div>
<div class="stat-value">${totalLengthKm}</div>
<div class="stat-label">الطول الكلي (كم)</div>
</div>
</div>
<div class="content">
<h2 class="section-title"><i class="fas fa-list-ul"></i> التفاصيل الكاملة</h2>
${reportContent}
</div>
</div>
</div>
<div class="legend">
<div class="legend-title"><i class="fas fa-map-marked-alt"></i> دليل الخريطة</div>
<div class="legend-item">
<div class="legend-color" style="background:rgba(255,193,7,0.6);border-color:#FFC107"></div>
<span>الطبقة المرفوعة</span>
</div>
<div class="legend-item">
<div class="legend-color" style="background:rgba(0,255,255,0.2);border-color:#00FFFF;border-style:dashed"></div>
<span>منطقة البحث</span>
</div>
<div class="legend-item">
<div class="legend-color" style="background:rgba(33,150,243,0.5);border-color:#2196F3"></div>
<span>المعالم المتقاطعة</span>
</div>
<div class="legend-item">
<div class="legend-color" style="background:rgba(76,175,80,0.7);border-color:#4CAF50"></div>
<span>مناطق التقاطع</span>
</div>
</div>
<script>
const mapData = ${mapDataJSON};
let mapView = null; // Store view reference for zoom function
let highlightLayer = null; // Store highlight layer reference

// Global toggle function for layer cards
window.toggleLayerCard = function(cardId) {
  const container = document.getElementById(cardId);
  const icon = document.getElementById(cardId + '-icon');
  
  if (container.classList.contains('collapsed')) {
    // Expand
    container.classList.remove('collapsed');
    container.style.maxHeight = container.scrollHeight + 'px';
    icon.style.transform = 'rotate(90deg)';
  } else {
    // Collapse
    container.classList.add('collapsed');
    container.style.maxHeight = '0';
    icon.style.transform = 'rotate(0deg)';
  }
};

// Global zoom function
window.zoomToFeature = function(featureIndex) {
  if (!mapView || !highlightLayer) return;
  
  const geometry = mapData.intersectionHighlights[featureIndex]?.geometry;
  if (!geometry) return;
  
  // Create proper geometry object based on structure
  require([
    "esri/geometry/Polygon",
    "esri/geometry/Polyline",
    "esri/geometry/Point",
    "esri/Graphic"
  ], function(Polygon, Polyline, Point, Graphic) {
    let geomObj = null;
    
    if (geometry.rings) {
      geomObj = new Polygon({
        rings: geometry.rings,
        spatialReference: geometry.spatialReference || { wkid: 4326 }
      });
    } else if (geometry.paths) {
      geomObj = new Polyline({
        paths: geometry.paths,
        spatialReference: geometry.spatialReference || { wkid: 4326 }
      });
    } else if (geometry.x !== undefined) {
      geomObj = new Point({
        x: geometry.x,
        y: geometry.y,
        spatialReference: geometry.spatialReference || { wkid: 4326 }
      });
    }
    
    if (geomObj) {
      // Clear previous highlights
      highlightLayer.removeAll();
      
      // Create highlight graphic with yellow flash effect
      const highlightGraphic = new Graphic({
        geometry: geomObj,
        symbol: {
          type: geomObj.type === "polygon" ? "simple-fill" : 
                geomObj.type === "polyline" ? "simple-line" : "simple-marker",
          color: geomObj.type === "point" ? [255, 255, 0, 0.9] : [255, 255, 0, 0.5],
          outline: {
            color: [255, 255, 0, 1],
            width: 4
          },
          size: geomObj.type === "point" ? 16 : undefined,
          width: geomObj.type === "polyline" ? 5 : undefined
        }
      });
      
      highlightLayer.add(highlightGraphic);
      
      // Zoom to the geometry
      mapView.goTo({
        target: geomObj,
        zoom: geomObj.type === "point" ? 16 : 13
      }).catch(err => console.error("Zoom error:", err));
      
      // Remove highlight after 3 seconds
      setTimeout(() => {
        highlightLayer.remove(highlightGraphic);
      }, 3000);
    }
  });
};

// Load ArcGIS API dynamically to avoid document.write warning
const script = document.createElement('script');
script.src = 'https://js.arcgis.com/4.28/';
script.onload = function() {
  
  require([
    "esri/Map",
    "esri/views/MapView",
    "esri/Graphic",
    "esri/layers/GraphicsLayer",
    "esri/geometry/Polygon",
    "esri/geometry/Polyline",
    "esri/geometry/Point"
  ], function(Map, MapView, Graphic, GraphicsLayer, Polygon, Polyline, Point) {
    
    const map = new Map({
      basemap: "satellite"
    });

    const view = new MapView({
      container: "mapView",
      map: map,
      center: [41.69, 27.52], // Hail coordinates
      zoom: 10
    });
    
    mapView = view; // Store reference for zoom function

    // Create layers
    const uploadedLayerGL = new GraphicsLayer({ 
      title: "الطبقة المرفوعة (Uploaded Layer)",
      visible: true
    });
    const bufferLayerGL = new GraphicsLayer({ 
      title: "منطقة البحث (Buffer Zone)",
      visible: true
    });
    const intersectedFeaturesGL = new GraphicsLayer({ 
      title: "المعالم المتقاطعة (Intersected Features)",
      visible: true
    });
    const highlightsGL = new GraphicsLayer({ 
      title: "مناطق التقاطع (Intersection Highlights)",
      visible: true
    });
    
    // Create highlight layer for flash effect (not shown in layer list)
    highlightLayer = new GraphicsLayer({
      title: "Highlight Layer",
      listMode: "hide"
    });

    map.addMany([intersectedFeaturesGL, bufferLayerGL, uploadedLayerGL, highlightsGL, highlightLayer]);

    // Create custom layer list with liquid glass styling matching main map
    const customLayerList = document.createElement("div");
    customLayerList.id = "customLayerList";
    customLayerList.innerHTML = "<div style=\\"position: absolute; top: 15px; right: 15px; max-width: 320px; direction: rtl; border-radius: 18px; background: rgb(45 42 42 / 38%); font-family: Cairo, Segoe UI, Tahoma, sans-serif; z-index: 10;\\"><div style=\\"background: rgba(255, 255, 255, 0.12); backdrop-filter: blur(15px); border-radius: 18px; border: 1px solid rgba(255, 255, 255, 0.3); box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.4); padding: 16px;\\"><h3 style=\\"margin: 0 0 16px 0; color: rgba(255, 255, 255, 0.95); font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 8px; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);\\"><i class=\\"fas fa-layer-group\\" style=\\"color: #11D0BC;\\"></i>الطبقات</h3><div class=\\"report-layer-item\\" style=\\"display: flex; align-items: center; padding: 12px; border-radius: 8px; margin-bottom: 8px; background: rgba(255, 255, 255, 0.05); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.1); transition: all 0.15s ease; direction: rtl; gap: 8px;\\"><input type=\\"checkbox\\" id=\\"toggle-uploaded\\" checked style=\\"width: 18px; height: 18px; cursor: pointer; accent-color: #1976d2; margin: 0; flex-shrink: 0;\\"><label for=\\"toggle-uploaded\\" style=\\"flex: 1; cursor: pointer; color: rgba(255, 255, 255, 0.95); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 8px; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); margin: 0; text-align: right;\\"><i class=\\"fas fa-file-upload\\" style=\\"color: #FFC107; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));\\"></i>الطبقة المرفوعة</label></div><div class=\\"report-layer-item\\" style=\\"display: flex; align-items: center; padding: 12px; border-radius: 8px; margin-bottom: 8px; background: rgba(255, 255, 255, 0.05); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.1); transition: all 0.15s ease; direction: rtl; gap: 8px;\\"><input type=\\"checkbox\\" id=\\"toggle-buffer\\" checked style=\\"width: 18px; height: 18px; cursor: pointer; accent-color: #1976d2; margin: 0; flex-shrink: 0;\\"><label for=\\"toggle-buffer\\" style=\\"flex: 1; cursor: pointer; color: rgba(255, 255, 255, 0.95); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 8px; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); margin: 0; text-align: right;\\"><i class=\\"fas fa-circle-notch\\" style=\\"color: #00FFFF; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));\\"></i>منطقة البحث</label></div><div class=\\"report-layer-item\\" style=\\"display: flex; align-items: center; padding: 12px; border-radius: 8px; margin-bottom: 8px; background: rgba(255, 255, 255, 0.05); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.1); transition: all 0.15s ease; direction: rtl; gap: 8px;\\"><input type=\\"checkbox\\" id=\\"toggle-intersected\\" checked style=\\"width: 18px; height: 18px; cursor: pointer; accent-color: #1976d2; margin: 0; flex-shrink: 0;\\"><label for=\\"toggle-intersected\\" style=\\"flex: 1; cursor: pointer; color: rgba(255, 255, 255, 0.95); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 8px; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); margin: 0; text-align: right;\\"><i class=\\"fas fa-map\\" style=\\"color: #2196F3; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));\\"></i>المعالم المتقاطعة</label></div><div class=\\"report-layer-item\\" style=\\"display: flex; align-items: center; padding: 12px; border-radius: 8px; background: rgba(255, 255, 255, 0.05); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.1); transition: all 0.15s ease; direction: rtl; gap: 8px;\\"><input type=\\"checkbox\\" id=\\"toggle-highlights\\" checked style=\\"width: 18px; height: 18px; cursor: pointer; accent-color: #1976d2; margin: 0; flex-shrink: 0;\\"><label for=\\"toggle-highlights\\" style=\\"flex: 1; cursor: pointer; color: rgba(255, 255, 255, 0.95); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 8px; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); margin: 0; text-align: right;\\"><i class=\\"fas fa-draw-polygon\\" style=\\"color: #4CAF50; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));\\"></i>مناطق التقاطع</label></div></div></div>";
    
    document.body.appendChild(customLayerList);
    
    // Add event listeners for layer toggles
    document.getElementById("toggle-uploaded").addEventListener("change", (e) => {
      uploadedLayerGL.visible = e.target.checked;
    });
    
    document.getElementById("toggle-buffer").addEventListener("change", (e) => {
      bufferLayerGL.visible = e.target.checked;
    });
    
    document.getElementById("toggle-intersected").addEventListener("change", (e) => {
      intersectedFeaturesGL.visible = e.target.checked;
    });
    
    document.getElementById("toggle-highlights").addEventListener("change", (e) => {
      highlightsGL.visible = e.target.checked;
    });

    // Helper function to create geometry from JSON
    function createGeometry(geomJSON) {
      if (!geomJSON) return null;
      
      // Detect geometry type from structure
      let geometryType = null;
      if (geomJSON.rings) {
        geometryType = "polygon";
      } else if (geomJSON.paths) {
        geometryType = "polyline";
      } else if (geomJSON.x !== undefined && geomJSON.y !== undefined) {
        geometryType = "point";
      }
      
      try {
        if (geometryType === "polygon") {
          return new Polygon({
            rings: geomJSON.rings,
            spatialReference: geomJSON.spatialReference || { wkid: 4326 }
          });
        } else if (geometryType === "polyline") {
          return new Polyline({
            paths: geomJSON.paths,
            spatialReference: geomJSON.spatialReference || { wkid: 4326 }
          });
        } else if (geometryType === "point") {
          return new Point({
            x: geomJSON.x,
            y: geomJSON.y,
            spatialReference: geomJSON.spatialReference || { wkid: 4326 }
          });
        }
      } catch (error) {
        console.error("Error creating geometry:", error);
      }
      return null;
    }

    // Add uploaded layer features (yellow)
    mapData.uploadedLayer.forEach((feature) => {
      const geometry = createGeometry(feature.geometry);
      if (!geometry) return;
      
      const geometryType = geometry.type;
      const graphic = new Graphic({
        geometry: geometry,
        symbol: {
          type: geometryType === "polygon" ? "simple-fill" : 
                geometryType === "polyline" ? "simple-line" : "simple-marker",
          color: geometryType === "point" ? [255, 193, 7, 0.8] : [255, 193, 7, 0.6],
          outline: {
            color: [255, 193, 7, 1],
            width: 3
          },
          size: geometryType === "point" ? 12 : undefined,
          width: geometryType === "polyline" ? 3 : undefined
        },
        attributes: feature.attributes
      });
      uploadedLayerGL.add(graphic);
    });

    // Add buffer layer features (cyan with dashed outline)
    mapData.bufferLayer.forEach((feature) => {
      const geometry = createGeometry(feature.geometry);
      if (!geometry) return;
      
      const geometryType = geometry.type;
      const graphic = new Graphic({
        geometry: geometry,
        symbol: {
          type: geometryType === "polygon" ? "simple-fill" : 
                geometryType === "polyline" ? "simple-line" : "simple-marker",
          color: geometryType === "point" ? [0, 255, 255, 0.8] : [0, 255, 255, 0.2],
          outline: {
            color: [0, 255, 255, 1],
            width: 2,
            style: "dash"
          },
          size: geometryType === "point" ? 12 : undefined,
          width: geometryType === "polyline" ? 2 : undefined
        },
        attributes: feature.attributes
      });
      bufferLayerGL.add(graphic);
    });

    // Add intersected features (blue)
    mapData.intersectedFeatures.forEach((feature) => {
      const geometry = createGeometry(feature.geometry);
      if (!geometry) return;
      
      const geometryType = geometry.type;
      const graphic = new Graphic({
        geometry: geometry,
        symbol: {
          type: geometryType === "polygon" ? "simple-fill" : 
                geometryType === "polyline" ? "simple-line" : "simple-marker",
          color: geometryType === "point" ? [33, 150, 243, 0.7] : [33, 150, 243, 0.5],
          outline: {
            color: [33, 150, 243, 1],
            width: 2
          },
          size: geometryType === "point" ? 10 : undefined,
          width: geometryType === "polyline" ? 2 : undefined
        },
        attributes: feature.attributes
      });
      intersectedFeaturesGL.add(graphic);
    });

    // Add intersection highlights (green)
    mapData.intersectionHighlights.forEach((feature) => {
      const geometry = createGeometry(feature.geometry);
      if (!geometry) return;
      
      const geometryType = geometry.type;
      const graphic = new Graphic({
        geometry: geometry,
        symbol: {
          type: geometryType === "polygon" ? "simple-fill" : 
                geometryType === "polyline" ? "simple-line" : "simple-marker",
          color: geometryType === "point" ? [76, 175, 80, 0.9] : [76, 175, 80, 0.7],
          outline: {
            color: [76, 175, 80, 1],
            width: 3
          },
          size: geometryType === "point" ? 14 : undefined,
          width: geometryType === "polyline" ? 4 : undefined
        }
      });
      highlightsGL.add(graphic);
    });

    // Zoom to all graphics
    view.when(() => {
      const allGraphics = [
        ...uploadedLayerGL.graphics.toArray(),
        ...intersectedFeaturesGL.graphics.toArray(),
        ...highlightsGL.graphics.toArray()
      ];

      if (allGraphics.length > 0) {
        const geometries = allGraphics.map(g => g.geometry).filter(g => g && g.extent);
        
        if (geometries.length > 0) {
          let extent = geometries[0].extent.clone();
          geometries.forEach(geom => {
            if (geom.extent) {
              extent = extent.union(geom.extent);
            }
          });
          
          if (extent) {
            view.goTo(extent.expand(1.3)).catch(err => {
              console.error("GoTo error:", err);
            });
          }
        }
      }
    });
  });
};
script.onerror = function(error) {
  console.error("Failed to load ArcGIS API:", error);
};
document.head.appendChild(script);
</script>
</body>
</html>`;
}
