/**
 * MapInitializer - Handles map setup, loading screen, and initial layer loading
 * Dependencies: StateManager, NotificationManager, module-loader
 */

import { loadModule } from "./module-loader.js";
import { CONFIG } from "./config.js";

export class MapInitializer {
  constructor(stateManager, notificationManager, tourManager = null, layerManager = null, classificationManager = null, visualizationManager = null, widgetManager = null) {
    this.stateManager = stateManager;
    this.notificationManager = notificationManager;
    this.tourManager = tourManager;
    this.layerManager = layerManager;
    this.classificationManager = classificationManager;
    this.visualizationManager = visualizationManager;
    this.widgetManager = widgetManager;
  }

  /**
   * Initialize the ArcGIS map and view
   * @returns {Promise<Array>} [view, map]
   */
  async initializeMap() {
    try {
      const [esriConfig, Map, MapView, GraphicsLayer, reactiveUtils] =
        await Promise.all([
          loadModule("esri/config"),
          loadModule("esri/Map"),
          loadModule("esri/views/MapView"),
          loadModule("esri/layers/GraphicsLayer"),
          loadModule("esri/core/reactiveUtils"),
        ]);

      esriConfig.apiKey = CONFIG.ARCGIS_API_KEY;

      const displayMap = new Map({
        basemap: CONFIG.DEFAULT_BASEMAP || "hybrid",
      });

      const view = new MapView({
        center: CONFIG.DEFAULT_CENTER || [-95.7129, 37.0902],
        container: "displayMap",
        map: displayMap,
        zoom: CONFIG.DEFAULT_ZOOM || 4,
        highlightOptions: {
          color: "#39ff14",
          haloOpacity: 0.9,
          fillOpacity: 0.2,
        },
      });

      const drawLayer = new GraphicsLayer({
        title: "Drawings",
        listMode: "show",
      });
      displayMap.add(drawLayer);

      await view.when();

      view.ui.remove(["compass", "zoom"]);

      // Store home extent
      const homeExtent = view.extent.clone();

      // Store in StateManager (single source of truth)
      this.stateManager.setMap(displayMap);
      this.stateManager.setView(view);
      this.stateManager.setDrawLayer(drawLayer);
      this.stateManager.setHomeExtent(homeExtent);
      
      // StateManager automatically syncs to window globals for backward compatibility
      // This allows old code to still work during the transition

      // Load regional planners layers
      await this.loadRegionalPlanners();

      // Load Hail layers with memory optimization
      await this.loadHailLayers();

      // Initialize countries layer for click feature
      await this.initializeCountriesLayer(displayMap);

      // Initialize zoom watcher for heatmap using reactiveUtils
      reactiveUtils.watch(
        () => view.zoom,
        (zoom) => {
          if (this.visualizationManager && this.visualizationManager.isHeatmapEnabled()) {
            const heatmapLayer = this.visualizationManager.getHeatmapLayer();
            if (heatmapLayer) {
              // Adjust radius based on zoom level for better visualization
              const currentSettings = this.visualizationManager.getCurrentHeatmapSettings();
              const baseRadius = currentSettings.radius;
              const zoomFactor = Math.max(1, Math.min(3, zoom / 10));

              if (
                heatmapLayer.renderer &&
                heatmapLayer.renderer.type === "heatmap"
              ) {
                heatmapLayer.renderer.radius = baseRadius * zoomFactor;
              }
            }
          }
        }
      );

      // Note: UI initialization and event handlers are now handled by individual managers in main.js

      // Handle loading screen (now just a placeholder, actual login handled in main.js)
      this.handleLoadingScreen();

      // Check if it's the first visit and start tour
      const hasSeenTour = localStorage.getItem("gisStudioTourCompleted");
      if (!hasSeenTour && this.tourManager) {
        // Start tour after a short delay
        setTimeout(() => {
          this.tourManager.startAppTour();
          // Mark tour as seen
          localStorage.setItem("gisStudioTourCompleted", "true");
        }, 1500);
      }

      console.log("Map initialized successfully", displayMap, view);
      return [view, displayMap];
    } catch (error) {
      console.error("Error initializing map:", error);
      throw error;
    }
  }

  /**
   * Load Hail region layers with memory optimization
   * Loads layers individually with visibility control to prevent memory issues
   */
  async loadHailLayers() {
    try {
      const [GeoJSONLayer, GroupLayer] = await Promise.all([
        loadModule("esri/layers/GeoJSONLayer"),
        loadModule("esri/layers/GroupLayer"),
      ]);

      const displayMap = this.stateManager.getMap();
      const view = this.stateManager.getView();
      
      const hailLayers = [];
      let cityBoundaryExtent = null;

      // Load each Hail layer individually
      for (const layerConfig of CONFIG.HAIL_LAYERS) {
        try {
          const url = new URL(
            `assets/data/${layerConfig.file}`,
            document.baseURI
          ).href;

          const layer = new GeoJSONLayer({
            url: url,
            title: layerConfig.nameAr,
            outFields: ["*"],
            visible: layerConfig.visible, // Respect visibility setting
            renderer: this.getRendererForLayer(layerConfig.id, layerConfig.geometryType),
            labelingInfo: layerConfig.labelField ? this.createLabelingInfo(layerConfig.labelField) : null,
          });
          
          // Store layer ID for intersection analysis
          layer.layerId = layerConfig.id;

          // Load layer
          await layer.load();

          hailLayers.push(layer);

          // Store city boundary extent for initial zoom
          if (layerConfig.id === "hail-city" && layer.fullExtent) {
            cityBoundaryExtent = layer.fullExtent;
          }

          console.log(`✓ Loaded Hail layer: ${layerConfig.nameAr}`);
        } catch (error) {
          console.warn(`Failed to load Hail layer ${layerConfig.file}:`, error);
        }
      }

      // Create group layer for Hail region
      if (hailLayers.length > 0) {
        const groupLayer = new GroupLayer({
          title: "منطقة حائل",
          layers: hailLayers,
          visible: true,
          visibilityMode: "independent", // Each layer can be toggled independently
        });

        displayMap.add(groupLayer);

        // Add to uploaded layers for compatibility
        hailLayers.forEach(layer => {
          this.stateManager.addUploadedLayer(layer);
        });

        // Update layer list UI
        if (this.layerManager) {
          this.layerManager.updateLayerList();
        }

        // Zoom to city boundary if available
        if (cityBoundaryExtent) {
          await view.goTo(cityBoundaryExtent.expand(1.3), {
            duration: 2000,
          });
        }

        console.log(`✅ Loaded ${hailLayers.length} Hail region layers`);
      }
    } catch (error) {
      console.error("Error loading Hail layers:", error);
      this.notificationManager.showNotification(
        "Error loading Hail region data",
        "error"
      );
    }
  }

  /**
   * Create labeling info for a layer
   * @param {string} labelField - The field to use for labels
   * @returns {Array} Labeling info configuration
   */
  createLabelingInfo(labelField) {
    return [
      {
        labelExpressionInfo: {
          expression: `$feature.${labelField}`
        },
        symbol: {
          type: "text",
          color: [0, 0, 0, 0.9],
          haloColor: [255, 255, 255, 0.9],
          haloSize: 2,
          font: {
            family: "Arial",
            size: 12,
            weight: "bold"
          }
        },
        labelPlacement: "always-horizontal",
        minScale: 40000000, // Show labels at a more reasonable zoom level (increased from 500000)
        maxScale: 0
      }
    ];
  }

  /**
   * Get renderer based on layer ID for unique colors
   * @param {string} layerId - The layer ID
   * @param {string} geometryType - The geometry type (point, polyline, polygon)
   * @returns {Object} Renderer configuration
   */
  getRendererForLayer(layerId, geometryType) {
    // Define unique colors for each Hail layer
    const layerColors = {
      "hail-neighborhoods": {
        fill: [33, 150, 243, 0.4], // Blue
        outline: [21, 101, 192, 1]
      },
      "hail-plans": {
        fill: [156, 39, 176, 0.4], // Purple
        outline: [106, 27, 154, 1]
      },
      "hail-municipality": {
        fill: [255, 152, 0, 0.4], // Orange
        outline: [230, 81, 0, 1]
      },
      "hail-borders": {
        fill: [76, 175, 80, 0.4], // Green
        outline: [56, 142, 60, 1]
      },
      "hail-roads": {
        fill: [244, 67, 54, 1], // Red
        outline: [183, 28, 28, 1]
      },
      "hail-services": {
        fill: [255, 235, 59, 0.9], // Yellow
        outline: [245, 127, 23, 1]
      },
      "hail-city": {
        fill: [96, 125, 139, 0.4], // Blue Grey
        outline: [69, 90, 100, 1]
      }
    };

    const colors = layerColors[layerId] || {
      fill: [128, 128, 128, 0.5],
      outline: [64, 64, 64, 1]
    };

    switch (geometryType) {
      case "point":
        return {
          type: "simple",
          symbol: {
            type: "simple-marker",
            style: "circle",
            color: colors.fill,
            size: 10,
            outline: {
              color: [255, 255, 255, 1],
              width: 2
            }
          }
        };

      case "polyline":
        return {
          type: "simple",
          symbol: {
            type: "simple-line",
            color: colors.fill,
            width: 3,
            style: "solid",
            cap: "round",
            join: "round"
          }
        };

      case "polygon":
        return {
          type: "simple",
          symbol: {
            type: "simple-fill",
            color: colors.fill,
            outline: {
              color: colors.outline,
              width: 2
            }
          }
        };

      default:
        return {
          type: "simple",
          symbol: {
            type: "simple-fill",
            color: colors.fill,
            outline: {
              color: colors.outline,
              width: 1
            }
          }
        };
    }
  }

  /**
   * Load regional planners layers from configuration
   */
  async loadRegionalPlanners() {
    try {
      const [GeoJSONLayer, GroupLayer] = await Promise.all([
        loadModule("esri/layers/GeoJSONLayer"),
        loadModule("esri/layers/GroupLayer"),
      ]);

      const displayMap = this.stateManager.getMap();
      const view = this.stateManager.getView();
      
      let allExtents = [];
      let firstLayer = null;

      // Load each region's planners
      for (const region of CONFIG.REGIONAL_PLANNERS) {
        const regionLayers = [];

        // Load all files for this region
        for (const fileName of region.files) {
          try {
            const url = new URL(
              `assets/data/${region.folder}/${fileName}`,
              document.baseURI
            ).href;

            const layer = new GeoJSONLayer({
              url: url,
              title: this.formatPlannerName(fileName),
              outFields: ["*"],
              visible: true,
            });

            // Wait for layer to load
            await layer.load();

            // Detect geometry type and apply appropriate renderer
            const geometryType = layer.geometryType;
            const renderer = this.handleLayerRenderType(geometryType);
            layer.renderer = renderer;

            regionLayers.push(layer);

            // Store first layer for tour
            if (!firstLayer) {
              firstLayer = layer;
            }

            // Collect extent
            if (layer.fullExtent) {
              allExtents.push(layer.fullExtent);
            }

            console.log(`✓ Loaded: ${region.nameAr} - ${fileName}`);
          } catch (error) {
            console.warn(`Failed to load ${fileName} from ${region.name}:`, error);
          }
        }

        // Create group layer for this region
        if (regionLayers.length > 0) {
          const groupLayer = new GroupLayer({
            title: region.nameAr,
            layers: regionLayers,
            visible: true,
            visibilityMode: "independent", // Each layer can be toggled independently
          });

          displayMap.add(groupLayer);

          // Add individual layers to uploaded layers for compatibility
          regionLayers.forEach(layer => {
            this.stateManager.addUploadedLayer(layer);
          });
        }
      }

      // Update layer list UI
      if (this.layerManager) {
        this.layerManager.updateLayerList();
      }

      // Zoom to combined extent of all layers
      if (allExtents.length > 0) {
        const [geometryEngine] = await Promise.all([
          loadModule("esri/geometry/geometryEngine"),
        ]);

        // Union all extents
        let combinedExtent = allExtents[0];
        for (let i = 1; i < allExtents.length; i++) {
          combinedExtent = combinedExtent.union(allExtents[i]);
        }

        await view.goTo(combinedExtent.expand(1.2), {
          duration: 2000,
        });
      }

      // Setup feature tour with first layer
      if (this.tourManager && firstLayer) {
        await this.tourManager.setupFeatureTour(firstLayer);
      }

      console.log(`✅ Loaded ${CONFIG.REGIONAL_PLANNERS.length} regional planner groups`);
    } catch (error) {
      console.error("Error loading regional planners:", error);
      this.notificationManager.showNotification(
        "Error loading regional data",
        "error"
      );
    }
  }

  /**
   * Format planner file name for display
   * @param {string} fileName - The file name to format
   * @returns {string} Formatted name
   */
  formatPlannerName(fileName) {
    // Remove .geojson extension
    let name = fileName.replace('.geojson', '');
    
    // Replace underscores with spaces
    name = name.replace(/_/g, ' ');
    
    // Capitalize first letter of each word
    name = name.split(' ').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
    
    return name;
  }

  handleLayerRenderType(geometryType) {
    let renderer;
    switch (geometryType) {
      case "point":
        renderer = {
          type: "simple",
          symbol: {
            type: "simple-marker",
            style: "circle",
            color: [0, 112, 255, 0.8], // Blue color
            size: 8,
            outline: {
              color: [255, 255, 255, 1],
              width: 1
            }
          }
        };
        break;

      case "polyline":
        renderer = {
          type: "simple",
          symbol: {
            type: "simple-line",
            color: [0, 112, 255, 1], // Blue color
            width: 3,
            style: "solid",
            cap: "round",
            join: "round"
          }
        };
        break;

      case "polygon":
        renderer = {
          type: "simple",
          symbol: {
            type: "simple-fill",
            color: [34, 139, 34, 0.4], // Forest green with transparency
            outline: {
              color: [0, 100, 0, 1], // Dark green outline
              width: 2
            }
          }
        };
        break;

      default:
        console.warn("Unknown geometry type:", geometryType, "Using default renderer");
        renderer = {
          type: "simple",
          symbol: {
            type: "simple-fill",
            color: [128, 128, 128, 0.5],
            outline: {
              color: [64, 64, 64, 1],
              width: 1
            }
          }
        };
    }
    return renderer;
  }

  /**
   * Initialize countries layer for click info display
   */
  async initializeCountriesLayer(displayMap) {
    try {
      const [FeatureLayer, GraphicsLayer] = await Promise.all([
        loadModule("esri/layers/FeatureLayer"),
        loadModule("esri/layers/GraphicsLayer"),
      ]);

      // Create graphics layer for flash animation
      const flashGraphicsLayer = new GraphicsLayer({
        title: "Flash Animation",
        listMode: "hide",
      });
      displayMap.add(flashGraphicsLayer);

      // Create countries layer but don't display it (only for queries)
      const countriesLayer = new FeatureLayer({
        url: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Countries_(Generalized)/FeatureServer/0",
        visible: false, // Hidden layer, only for queries
      });

      displayMap.add(countriesLayer);

      // Store in StateManager (single source of truth)
      this.stateManager.setFlashGraphicsLayer(flashGraphicsLayer);
      this.stateManager.setCountriesLayer(countriesLayer);
    } catch (error) {
      console.error("Error loading countries layer:", error);
    }
  }

  /**
   * Handle the loading screen animation
   */
  handleLoadingScreen() {
    // Login is now handled in main.js before map initialization
    // This method is kept for backward compatibility but does nothing
    console.log("📋 Login handled by main.js");
  }

  /**
   * Show the loading screen
   */
  showLoadingScreen() {
    const loadingScreen = document.getElementById("loadingScreen");
    if (loadingScreen) {
      loadingScreen.classList.remove("fade-out");
      loadingScreen.style.display = "flex";
    }
  }

  /**
   * Hide the loading screen
   */
  hideLoadingScreen() {
    const loadingScreen = document.getElementById("loadingScreen");
    if (loadingScreen) {
      loadingScreen.classList.add("fade-out");
    }
  }
}
