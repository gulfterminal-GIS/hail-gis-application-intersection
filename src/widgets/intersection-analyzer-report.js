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
    reportContent += `<liquid-glass-effect><div class="layer-card">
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
<td style="text-align:center"><button class="zoom-btn" data-feature-index="${featureIndex}" onclick="zoomToFeature(${featureIndex})"><i class="fas fa-info-circle"></i></button></td>
</tr>`;
      featureIndex++;
    }

    reportContent += `</tbody></table></div></div></liquid-glass-effect>`;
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
/* Liquid Glass Styles */
:root {
  --shadow-liquid: 0 6px 6px rgba(0, 0, 0, 0.2), 0 0 20px rgba(0, 0, 0, 0.1);
}
.liquidGlass-wrapper {
  position: relative;
  display: flex;
  font-weight: 600;
  overflow: hidden;
  box-shadow: var(--shadow-liquid);
  transition: all 0.5s cubic-bezier(0.175, 0.885, 0.32, 2.2);
  border-radius: 1rem;
}
.liquidGlass-effect {
  position: absolute;
  z-index: 0;
  inset: 0;
  backdrop-filter: blur(4px);
  filter: url(#glass-distortion);
  overflow: hidden;
  pointer-events: none;
}
.liquidGlass-tint {
  position: absolute;
  z-index: 1;
  inset: 0;
  background: transparent;
  pointer-events: none;
}
.liquidGlass-shine {
  position: absolute;
  inset: 0;
  z-index: 2;
  overflow: hidden;
  box-shadow: inset 1px 1px 1px 0 rgba(255, 255, 255, 0.5), inset 0 0 1px 1px rgba(255, 255, 255, 0.5);
  pointer-events: none;
}
.liquidGlass-content {
  z-index: 3;
  overflow: auto;
  width: 100%;
  pointer-events: auto;
}
</style>
<style>
@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Cairo','Arial',sans-serif;direction:rtl;overflow:hidden;height:100vh;width:100vw;background:transparent}
#mapView{position:fixed;top:0;right:0;width:100%;height:100%;z-index:1}
.report-panel{position:fixed;top:0;left:0;width:27%;height:100vh;background:transparent;overflow-y:auto;z-index:2;animation:slideInLeft 0.6s cubic-bezier(0.34,1.56,0.64,1);padding:15px}
.report-panel > liquid-glass-effect{display:block;height:100%}
.report-panel > liquid-glass-effect > .liquidGlass-wrapper{border-radius:20px;border:1px solid rgba(255,255,255,0.25);backdrop-filter:blur(20px);height:100%;overflow-y:auto}
@keyframes slideInLeft{from{opacity:0;transform:translateX(-100%)}to{opacity:1;transform:translateX(0)}}
.container{background:transparent;display:flex;flex-direction:column;gap:15px;padding:15px}
.header liquid-glass-effect{display:block}
.header .liquidGlass-wrapper{border-radius:20px;border:1px solid rgba(255,255,255,0.25);backdrop-filter:blur(20px)}
.header{background:rgb(61 65 69 / 95%);color:#fff;padding:25px;text-align:center;position:relative;overflow:hidden}
.header::before{content:'';position:absolute;top:-50%;right:-50%;width:200%;height:200%;background:radial-gradient(circle,rgba(255,255,255,0.08) 0%,transparent 70%);animation:pulse 3s ease-in-out infinite}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
.report-layer-item:hover{background:rgba(255,255,255,0.1)!important;border-color:rgba(255,255,255,0.2)!important;transform:translateX(-4px)}
.header-content{position:relative;z-index:1}
.header h1{font-size:24px;font-weight:700;margin-bottom:8px;text-shadow:0 2px 8px rgba(0,0,0,0.5);color:#fff}
.header .subtitle{font-size:13px;opacity:0.9;margin-bottom:10px;color:rgba(255,255,255,0.9)}
.header .date{display:inline-block;background:rgba(255,255,255,0.15);padding:8px 18px;border-radius:20px;font-size:12px;backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.2);color:#fff}
.stats-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:15px;background:transparent}
.stats-grid liquid-glass-effect{display:block}
.stats-grid .liquidGlass-wrapper{border-radius:16px;border:1px solid rgba(255,255,255,0.25);backdrop-filter:blur(20px)}
.stat-card{padding:15px;text-align:center;transition:all 0.3s ease;position:relative;overflow:hidden}
.stat-card::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.5),transparent)}
.stat-card:nth-child(1)::before{background:linear-gradient(90deg,transparent,#1976d2,transparent)}
.stat-card:nth-child(2)::before{background:linear-gradient(90deg,transparent,#4caf50,transparent)}
.stat-card:nth-child(3)::before{background:linear-gradient(90deg,transparent,#ff9800,transparent)}
.stat-card:nth-child(4)::before{background:linear-gradient(90deg,transparent,#e91e63,transparent)}
.stats-grid liquid-glass-effect:hover .liquidGlass-wrapper{transform:translateY(-5px)}
.stat-icon{font-size:32px;margin-bottom:12px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3))}
.stat-card:nth-child(1) .stat-icon{color:rgb(61 65 69 / 95%)}
.stat-card:nth-child(2) .stat-icon{color:#66bb6a}
.stat-card:nth-child(3) .stat-icon{color:#ffa726}
.stat-card:nth-child(4) .stat-icon{color:#ec407a}
.stat-value{font-size:32px;font-weight:700;margin-top:-10px;margin-bottom:5px;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,0.5)}
.stat-label{color:rgba(255,255,255,0.8);font-size:12px;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,0.3)}
.content{padding:0}
.content > liquid-glass-effect{display:block;margin-bottom:15px}
.content > liquid-glass-effect .liquidGlass-wrapper{border-radius:12px;border:1px solid rgba(255,255,255,0.25);backdrop-filter:blur(20px)}
.section-title{font-size:18px;font-weight:700;color:#fff;padding:15px;display:flex;align-items:center;gap:10px}
.section-title i{color:rgb(61 65 69 / 95%);filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3))}
.content liquid-glass-effect{display:block;margin-bottom:15px}
.content liquid-glass-effect .liquidGlass-wrapper{border-radius:16px;border:1px solid rgba(255,255,255,0.25);backdrop-filter:blur(20px)}
.layer-card{overflow:hidden;transition:all 0.3s ease}
.content liquid-glass-effect:hover .liquidGlass-wrapper{transform:translateY(-3px)}
.layer-header{background:rgba(25,118,210,0.1);backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,0.1);color:#fff;padding:15px 20px;display:flex;justify-content:space-between;align-items:center;transition:all 0.3s ease}
.layer-header:hover{background:rgba(25,118,210,0.2)}
.layer-title{font-size:16px;font-weight:700;display:flex;align-items:center;gap:8px;color:#fff;text-shadow:0 2px 4px rgba(0,0,0,0.3)}
.collapse-icon{font-size:14px;transition:transform 0.3s ease}
.collapse-icon i {color: rgb(61 65 69 / 95%)}
.layer-badge{background:rgb(61 65 69 / 95%);padding:6px 14px;border-radius:20px;font-size:12px;font-weight:600;backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.2);color:#fff}
.table-container{overflow-x:auto;background:transparent}
.table-container.collapsed{max-height:0!important}
table{width:100%;border-collapse:collapse}
thead{background:rgba(255,255,255,0.02);backdrop-filter:blur(10px)}
th{padding:14px 12px;text-align:right;font-weight:700;color:rgba(255,255,255,0.9);font-size:12px;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid rgba(255,255,255,0.1)}
td{padding:14px 7px;border-bottom:1px solid rgba(255,255,255,0.05);color:rgba(255,255,255,0.85);font-size:13px}
tbody tr{transition:all 0.2s ease}
tbody tr:hover{background:rgba(255,255,255,0.08)}
tbody tr.highlighted{background:rgba(255,193,7,0.25)!important;border-left:4px solid #FFC107;box-shadow:inset 0 0 20px rgba(255,193,7,0.2)}
tbody tr.highlighted .row-number{background:linear-gradient(135deg,#FFC107 0%,#FFB300 100%);animation:pulse 2s ease-in-out infinite}
@keyframes pulse{0%,100%{box-shadow:0 2px 8px rgba(255,193,7,0.5)}50%{box-shadow:0 4px 16px rgba(255,193,7,0.8)}}
.row-number{background:linear-gradient(135deg,rgb(61 65 69 / 95%) 0%,rgb(61 65 69 / 95%) 100%);color:#fff;width:32px;height:32px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,0.3)}
.feature-name{text-shadow: 0 1px 2px #000, 0 0 6px #000;font-weight:600;color:#fffffff2;}
.feature-name i{color:rgb(61 65 69 / 95%);margin-left:5px}
.area-badge{display:inline-block;background:linear-gradient(135deg,rgb(61 65 69 / 95%) 0%,rgb(61 65 69 / 95%) 100%);color:#fff;padding:6px 14px;border-radius:20px;font-weight:600;font-size:11px;box-shadow:0 2px 8px rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.2)}
.zoom-btn{background:linear-gradient(135deg,rgb(61 65 69 / 95%) 0%, rgb(61 65 69 / 95%) 100%);color:#fff;border:1px solid rgba(255,255,255,0.3);border-radius:12px;padding:6px 12px 3px 12px;cursor:pointer;font-size:12px;font-weight:600;transition:all 0.3s ease;font-family:'Cairo','Arial',sans-serif;box-shadow:0 2px 8px rgba(0,0,0,0.3)}
.zoom-btn:hover{transform:translateY(-2px);box-shadow:0 4px 15px rgba(25,118,210,0.5);background:linear-gradient(135deg,#1565c0 0%,#0d47a1 100%)}
.zoom-btn i{font-size:19px;}
.footer{background:rgba(44,62,80,0.3);backdrop-filter:blur(15px);border-top:1px solid rgba(255,255,255,0.1);color:#fff;padding:20px;text-align:center;margin-top:20px}
.footer p{margin:8px 0;opacity:0.9;font-size:12px;color:rgba(255,255,255,0.8)}
.footer-logo{font-size:18px;font-weight:700;margin-bottom:8px;color:#fff}
.legend{position:fixed;bottom:20px;right:20px;z-index:3;font-size:13px;max-width:calc(100% - 40px)}
.legend liquid-glass-effect{display:block}
.legend .liquidGlass-wrapper{border-radius:16px;border:1px solid rgba(255,255,255,0.25);backdrop-filter:blur(20px)}
.legend-content{padding:18px}
.legend-title{font-weight:700;margin-bottom:12px;color:#fff;display:flex;align-items:center;gap:8px;text-shadow:0 2px 4px rgba(0,0,0,0.3)}
.legend-title i{color:rgb(61 65 69 / 95%)}
.legend-items-container{display:flex;flex-wrap:wrap;gap:15px;align-items:center}
.legend-item{display:flex;align-items:center;gap:8px;margin:0;color:rgba(255,255,255,0.9);white-space:nowrap}
.legend-color{width:20px;height:20px;border-radius:6px;border:2px solid rgba(255,255,255,0.3);box-shadow:0 2px 8px rgba(0,0,0,0.3);flex-shrink:0}
.layer-list-panel{position:fixed;top:20px;right:20px;z-index:3;font-size:13px;max-width:calc(100% - 40px)}
.layer-list-panel liquid-glass-effect{display:block}
.layer-list-panel .liquidGlass-wrapper{border-radius:16px;border:1px solid rgba(255,255,255,0.25);backdrop-filter:blur(20px)}
.layer-list-content{padding:7px}
.layer-list-title{font-weight:700;margin-bottom:12px;color:#fff;display:flex;align-items:center;gap:10px;text-shadow:0 2px 4px rgba(0,0,0,0.3);font-size:16px}
.layer-list-title i{color:rgb(61 65 69 / 95%)}
.layer-toggles-container{margin-bottom:-7px;display:flex;flex-wrap:wrap;gap:15px;align-items:center}
.layer-toggle-item{display:flex;align-items:center;gap:10px;padding:0;margin:0;background:transparent;border-radius:0;border:none;transition:all 0.2s ease}
.layer-toggle-item:hover{background:transparent;border:none;transform:none}
.layer-toggle-item{display:flex;align-items:center;gap:10px;padding:12px;margin-bottom:8px;background:rgba(255,255,255,0.05);border-radius:10px;border:1px solid rgba(255,255,255,0.1);transition:all 0.2s ease}
.layer-toggle-item:hover{background:rgba(255,255,255,0.1);border-color:rgba(255,255,255,0.2);transform:translateX(-3px)}
.layer-toggle-item input[type="checkbox"]{width:18px;height:18px;cursor:pointer;accent-color:rgb(61 65 69 / 95%);flex-shrink:0}
.layer-toggle-item label{cursor:pointer;color:#fff;font-size:13px;font-weight:600;display:flex;align-items:center;gap:8px;text-shadow:0 1px 3px rgba(0,0,0,0.3);white-space:nowrap}
.layer-toggle-item label i{filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3))}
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
@media (max-width:768px){.report-panel{width:100%}.legend,.layer-list-panel{max-width:calc(100% - 20px);right:10px}.legend{bottom:10px}.layer-list-panel{top:10px}.legend-items-container,.layer-toggles-container{gap:10px}.legend-item,.layer-toggle-item{font-size:12px}.legend-color{width:18px;height:18px}.custom-popup{width:90%;max-width:90%;right:5%;left:5%;transform:translateY(-50%)}}
@media (max-width:480px){.legend-items-container,.layer-toggles-container{flex-direction:column;align-items:flex-start}.legend-item,.layer-toggle-item{width:100%}}
::-webkit-scrollbar{width:8px;height:8px}
::-webkit-scrollbar-track{background:transparent;border-radius:10px}
::-webkit-scrollbar-thumb{background:rgb(61 65 69 / 95%);border-radius:10px}
::-webkit-scrollbar-thumb:hover{background:rgb(81 85 89 / 95%)}
.report-panel > liquid-glass-effect > .liquidGlass-wrapper::-webkit-scrollbar{width:6px}
.report-panel > liquid-glass-effect > .liquidGlass-wrapper::-webkit-scrollbar-track{background:transparent;margin:10px}
.report-panel > liquid-glass-effect > .liquidGlass-wrapper::-webkit-scrollbar-thumb{background:rgb(61 65 69 / 95%);border-radius:10px}
.report-panel > liquid-glass-effect > .liquidGlass-wrapper::-webkit-scrollbar-thumb:hover{background:rgb(81 85 89 / 95%)}
.esri-ui-corner .esri-component,.esri-zoom,.esri-ui-top-left,.esri-attribution{display:none!important}
.esri-view .esri-attribution{display:none!important}
.custom-popup{position:fixed;top:52%;right:20px;transform:translateY(-50%);z-index:1000;max-width:350px;width:350px;display:none}
.custom-popup.show{display:block;animation:popupSlideIn 1.1s ease}
@keyframes popupSlideIn{from{opacity:0;transform:translateY(-50%) translateX(100%)}to{opacity:1;transform:translateY(-50%) translateX(0)}}
.custom-popup liquid-glass-effect{display:block}
.custom-popup .liquidGlass-wrapper{border-radius:20px;border:1px solid rgba(255,255,255,0.3);backdrop-filter:blur(20px);box-shadow:0 10px 40px rgba(0,0,0,0.5);display:flex;flex-direction:column}
.popup-header{background:linear-gradient(135deg,rgb(61 65 69 / 95%) 0%,rgb(61 65 69 / 95%) 100%);color:#fff;padding:20px;display:flex;justify-content:space-between;align-items:center;border-radius:20px 20px 0 0;border-bottom:1px solid rgba(255,255,255,0.2);flex-shrink:0}
.popup-header h3{font-size:18px;font-weight:700;margin:0;display:flex;align-items:center;gap:10px}
.popup-header h3 i{color:#FFC107}
.popup-close-btn{background:rgba(255,255,255,0.2);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all 0.3s ease;font-size:16px}
.popup-close-btn:hover{background:rgba(255,59,48,0.8);transform:rotate(90deg)}
.popup-content{padding:20px;overflow-y:scroll;overflow-x:hidden;color:#fff;max-height:60vh;height:auto}
.popup-content::-webkit-scrollbar{width:10px}
.popup-content::-webkit-scrollbar-track{background:rgba(255,255,255,0.08);border-radius:10px;margin:8px 0;border:1px solid rgba(255,255,255,0.1)}
.popup-content::-webkit-scrollbar-thumb{background:linear-gradient(180deg,rgb(61 65 69 / 95%),rgb(81 85 89 / 95%));border-radius:10px;border:2px solid rgba(255,255,255,0.15);box-shadow:0 2px 8px rgba(0,0,0,0.3)}
.popup-content::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,rgb(81 85 89 / 95%),rgb(101 105 109 / 95%));border-color:rgba(255,255,255,0.25);box-shadow:0 2px 12px rgba(0,0,0,0.4)}
.attribute-row{display:flex;padding:12px;margin-bottom:8px;background:rgba(255,255,255,0.05);border-radius:10px;border:1px solid rgba(255,255,255,0.1);transition:all 0.2s ease}
.attribute-row:hover{background:rgba(255,255,255,0.1);border-color:rgba(255,255,255,0.2);transform:translateX(-3px)}
.attribute-row:last-child{margin-bottom:0}
.attribute-label{font-weight:700;color:rgba(255,255,255,0.9);min-width:140px;flex-shrink:0;display:flex;align-items:center;gap:8px;font-size:13px}
.attribute-label i{color:rgb(61 65 69 / 95%);font-size:14px}
.attribute-value{color:rgba(255,255,255,0.85);flex:1;word-break:break-word;font-size:13px;text-shadow:0 1px 2px rgba(0,0,0,0.3)}
.popup-overlay{position:fixed;top:0;left:0;z-index:999;display:none}
.popup-overlay.show{display:block;animation:overlayFadeIn 0.3s ease}
@keyframes overlayFadeIn{from{opacity:0}to{opacity:1}}
</style>
</head>
<body>
<!-- SVG Filter for Glass Distortion -->
<svg style="position: absolute; width: 0; height: 0;">
  <defs>
    <filter id="glass-distortion">
      <feTurbulence type="fractalNoise" baseFrequency="0.01" numOctaves="3" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </defs>
</svg>

<!-- Custom Popup -->
<div class="popup-overlay" id="popupOverlay" onclick="closeCustomPopup()"></div>
<div class="custom-popup" id="customPopup">
<liquid-glass-effect>
<div class="popup-header">
<h3><i class="fas fa-info-circle"></i> البيانات الوصفية</h3>
<button class="popup-close-btn" onclick="closeCustomPopup()">
<i class="fas fa-times"></i>
</button>
</div>
<div class="popup-content" id="popupContent">
<!-- Attributes will be dynamically inserted here -->
</div>
</liquid-glass-effect>
</div>

<div id="mapView"></div>
<div class="report-panel">
<liquid-glass-effect>
<div class="container">
<liquid-glass-effect>
<div class="header">
<div class="header-content">
<h1><i class="fas fa-chart-line"></i> تقرير تحليل التقاطعات المكانية</h1>
<div class="subtitle">تحليل شامل للتقاطعات المكانية بين الطبقات الجغرافية</div>
<div class="date"><i class="far fa-calendar-alt"></i> ${dateStr} | <i class="far fa-clock"></i> ${timeStr}</div>
</div>
</div>
</liquid-glass-effect>
<div class="stats-grid">
<liquid-glass-effect>
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-layer-group"></i></div>
<div class="stat-value">${intersectionAnalyzer.intersectionResults.length}</div>
<div class="stat-label">إجمالي التقاطعات</div>
</div>
</liquid-glass-effect>
<liquid-glass-effect>
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-map"></i></div>
<div class="stat-value">${Object.keys(groupedResults).length}</div>
<div class="stat-label">عدد الطبقات</div>
</div>
</liquid-glass-effect>
<liquid-glass-effect>
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-vector-square"></i></div>
<div class="stat-value">${totalAreaKm}</div>
<div class="stat-label">المساحة الكلية (كم²)</div>
</div>
</liquid-glass-effect>
<liquid-glass-effect>
<div class="stat-card">
<div class="stat-icon"><i class="fas fa-route"></i></div>
<div class="stat-value">${totalLengthKm}</div>
<div class="stat-label">الطول الكلي (كم)</div>
</div>
</liquid-glass-effect>
</div>
<div class="content">
<liquid-glass-effect>
<h2 class="section-title"><i class="fas fa-list-ul"></i> التفاصيل الكاملة</h2>
</liquid-glass-effect>
${reportContent}
</div>
</div>
</liquid-glass-effect>
</div>
<div class="legend">
<liquid-glass-effect>
<div class="legend-content">
<div class="legend-items-container">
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
</div>
</liquid-glass-effect>
</div>
<div class="layer-list-panel">
<liquid-glass-effect>
<div class="layer-list-content">
<div class="layer-toggles-container">
<div class="layer-toggle-item">
<input type="checkbox" id="toggle-uploaded" checked>
<label for="toggle-uploaded"><i class="fas fa-file-upload" style="color:#FFC107"></i> الطبقة المرفوعة</label>
</div>
<div class="layer-toggle-item">
<input type="checkbox" id="toggle-buffer" checked>
<label for="toggle-buffer"><i class="fas fa-circle-notch" style="color:#00FFFF"></i> منطقة البحث</label>
</div>
<div class="layer-toggle-item">
<input type="checkbox" id="toggle-intersected" checked>
<label for="toggle-intersected"><i class="fas fa-map" style="color:#42a5f5"></i> المعالم المتقاطعة</label>
</div>
<div class="layer-toggle-item">
<input type="checkbox" id="toggle-highlights" checked>
<label for="toggle-highlights"><i class="fas fa-draw-polygon" style="color:#66bb6a"></i> مناطق التقاطع</label>
</div>
</div>
</div>
</liquid-glass-effect>
</div>
<script>
// Define liquid-glass-effect custom element
class LiquidGlassEffect extends HTMLElement {
  connectedCallback() {
    const content = this.innerHTML;
    this.innerHTML = \`
      <div class="liquidGlass-wrapper">
        <div class="liquidGlass-effect"></div>
        <div class="liquidGlass-tint"></div>
        <div class="liquidGlass-shine"></div>
        <div class="liquidGlass-content">\${content}</div>
      </div>
    \`;
  }
}
customElements.define('liquid-glass-effect', LiquidGlassEffect);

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
  const featureData = mapData.intersectedFeatures[featureIndex];
  
  if (!geometry) return;
  
  // Remove highlight from all table rows
  document.querySelectorAll('tbody tr.highlighted').forEach(row => {
    row.classList.remove('highlighted');
  });
  
  // Add highlight to the clicked row
  const clickedButton = document.querySelector('button[data-feature-index="' + featureIndex + '"]');
  if (clickedButton) {
    const row = clickedButton.closest('tr');
    if (row) {
      row.classList.add('highlighted');
      // Scroll the row into view if needed
      row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
  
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
      // Clear previous highlights (this removes the old highlight when clicking a new feature)
      highlightLayer.removeAll();
      
      // Create persistent highlight graphic with yellow color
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
      
      // Add highlight - it will stay until another feature is clicked
      highlightLayer.add(highlightGraphic);
      
      // Zoom to the geometry
      mapView.goTo({
        target: geomObj,
        zoom: geomObj.type === "point" ? 16 : 10
      }).then(() => {
        // Show custom popup with feature attributes
        showCustomPopup(featureData);
      }).catch(err => console.error("Zoom error:", err));
      
      // Note: Highlight is now persistent - it will only be removed when another feature is clicked
      // The highlightLayer.removeAll() at the beginning of this function handles that
    }
  });
};

// Function to show custom popup with feature attributes
window.showCustomPopup = function(featureData) {
  if (!featureData || !featureData.attributes) return;
  
  const popupContent = document.getElementById('popupContent');
  const popup = document.getElementById('customPopup');
  const overlay = document.getElementById('popupOverlay');
  
  // Build attributes HTML
  let attributesHTML = '';
  const attributes = featureData.attributes;
  
  // Icon mapping for common attribute types
  const iconMap = {
    'name': 'fa-tag',
    'اسم': 'fa-tag',
    'الاسم': 'fa-tag',
    'type': 'fa-shapes',
    'نوع': 'fa-shapes',
    'النوع': 'fa-shapes',
    'area': 'fa-vector-square',
    'مساحة': 'fa-vector-square',
    'المساحة': 'fa-vector-square',
    'length': 'fa-ruler-horizontal',
    'طول': 'fa-ruler-horizontal',
    'الطول': 'fa-ruler-horizontal',
    'id': 'fa-hashtag',
    'objectid': 'fa-hashtag',
    'fid': 'fa-hashtag',
    'date': 'fa-calendar',
    'تاريخ': 'fa-calendar',
    'التاريخ': 'fa-calendar',
    'status': 'fa-info-circle',
    'حالة': 'fa-info-circle',
    'الحالة': 'fa-info-circle',
    'description': 'fa-align-left',
    'وصف': 'fa-align-left',
    'الوصف': 'fa-align-left'
  };
  
  // Get icon for attribute
  function getIcon(key) {
    const lowerKey = key.toLowerCase();
    for (const [keyword, icon] of Object.entries(iconMap)) {
      if (lowerKey.includes(keyword)) {
        return icon;
      }
    }
    return 'fa-circle';
  }
  
  // Format attribute value
  function formatValue(value) {
    if (value === null || value === undefined || value === '') {
      return '<span style="color:rgba(255,255,255,0.5);font-style:italic">غير متوفر</span>';
    }
    if (typeof value === 'number') {
      return value.toLocaleString('ar-SA');
    }
    return value;
  }
  
  // Build attributes rows
  for (const [key, value] of Object.entries(attributes)) {
    // Skip internal/system fields
    if (key.toLowerCase().startsWith('shape') || 
        key.toLowerCase().startsWith('objectid') ||
        key.toLowerCase() === 'fid') {
      continue;
    }
    
    const icon = getIcon(key);
    attributesHTML += \`
      <div class="attribute-row">
        <div class="attribute-label">
          <i class="fas \${icon}"></i>
          <span>\${key}</span>
        </div>
        <div class="attribute-value">\${formatValue(value)}</div>
      </div>
    \`;
  }
  
  // If no attributes to show
  if (attributesHTML === '') {
    attributesHTML = '<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.7)"><i class="fas fa-info-circle" style="font-size:32px;margin-bottom:10px"></i><p>لا توجد معلومات متاحة لهذا المعلم</p></div>';
  }
  
  popupContent.innerHTML = attributesHTML;
  
  // Show popup with animation
  overlay.classList.add('show');
  popup.classList.add('show');
};

// Function to close custom popup
window.closeCustomPopup = function() {
  const popup = document.getElementById('customPopup');
  const overlay = document.getElementById('popupOverlay');
  
  popup.classList.remove('show');
  overlay.classList.remove('show');
};

// Add keyboard support (ESC to close popup)
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    const popup = document.getElementById('customPopup');
    if (popup && popup.classList.contains('show')) {
      closeCustomPopup();
    }
  }
});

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
      zoom: 10,
      ui: {
        components: [] // Remove all default UI components (zoom, attribution, etc.)
      }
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

    // Add event listeners for layer toggles (using the HTML layer list panel)
    setTimeout(() => {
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
    }, 200);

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
