# Understanding Hail (حائل) Region Layers

## Overview
These are the **local static layers** for the Hail region that remain in the application after commenting out the other regional layers. These layers contain detailed geographic and administrative data specific to Hail.

---

## Layer Files in `assets/data/`

### 1. **SDE_Hael_Plans.geojson**
**Purpose:** Urban planning data for Hail region

**Content:**
- Planning zones and districts (مخططات)
- Approved urban plans
- Development areas
- Planning boundaries

**Key Attributes:**
- `PLANARNAME` - Plan name in Arabic
- `PLANNUMBER` - Plan identification number
- `PLANSTATUS` - Status of the plan
- `MUNICIPALITY` - Municipality name (e.g., "بقعاء", "تربة حائل", "الشملي")
- `DISTRICT` - District/neighborhood name
- `APPROVALDATE` - Approval date
- `TOTALAREA` - Total area
- `PLANTYPE` - Type of plan

**Geometry:** Polygons representing planning zones

---

### 2. **الاحياء_حائل.geojson** (Hail Neighborhoods)
**Purpose:** Neighborhood/district boundaries for Hail city

**Content:**
- Administrative neighborhoods (أحياء)
- District boundaries
- Sub-municipality divisions

**Key Attributes:**
- `DISTRICTARNAME` - District name in Arabic (e.g., "قرية نقبين", "قفار", "المدينة الاقتصادية")
- `DISTRICTID` - Unique district identifier
- `SUBMUNICIPALITY` - Sub-municipality (e.g., "الشمال", "الجنوب", "وسط المدينة")
- `MUNICIPALITY` - "أمانة منطقة حائل"
- `REGIONCODE` - "012" (Hail region code)
- `CENTROIDX`, `CENTROIDY` - Geographic center coordinates
- `Shape_Area`, `Shape_Length` - Geometric measurements

**Geometry:** Polygons representing neighborhood boundaries

---

### 3. **الأمانة.geojson** (Municipality/Amanah)
**Purpose:** Municipal administrative boundaries

**Content:**
- Main municipality boundaries
- Administrative divisions
- Amanah (أمانة) jurisdictions

**Expected Attributes:**
- Municipality boundaries
- Administrative codes
- Jurisdiction areas

**Geometry:** Polygons

---

### 4. **الخدمات_العامة.geojson** (Public Services)
**Purpose:** Public service facilities and infrastructure

**Content:**
- Schools, hospitals, clinics
- Government buildings
- Public facilities
- Service centers
- Parks and recreational areas

**Expected Attributes:**
- Service type
- Facility name
- Address/location
- Service category
- Operating status

**Geometry:** Points or Polygons

---

### 5. **الطرق.geojson** (Roads/Streets)
**Purpose:** Road network for Hail region

**Content:**
- Major highways
- Main streets
- Secondary roads
- Road classifications

**Expected Attributes:**
- Road name
- Road type/classification
- Width
- Surface type
- Direction (one-way/two-way)

**Geometry:** LineStrings (polylines)

---

### 6. **حائل.geojson** (Hail City)
**Purpose:** Main city boundary and general features

**Content:**
- City limits
- Urban extent
- General city features

**Expected Attributes:**
- City name
- Population data
- Area measurements
- Administrative info

**Geometry:** Polygon

---

### 7. **حدود_البلديات_حائل.geojson** (Municipality Boundaries)
**Purpose:** Detailed municipality boundaries within Hail

**Content:**
- Sub-municipality borders
- Administrative divisions
- Jurisdiction boundaries

**Expected Attributes:**
- Municipality names
- Boundary codes
- Administrative levels
- Area measurements

**Geometry:** Polygons

---

## Data Characteristics

### Common Attributes Across Layers:
- **Arabic Language:** Most field names and values are in Arabic
- **Coordinate System:** WGS84 (latitude/longitude)
- **Region Code:** "012" for Hail region
- **Administrative Hierarchy:**
  - Region (منطقة) → Hail
  - Amanah (أمانة) → أمانة منطقة حائل
  - Municipality (بلدية)
  - Sub-municipality (بلدية فرعية)
  - District/Neighborhood (حي)

### Geometry Types:
- **Polygons:** Planning zones, neighborhoods, boundaries
- **LineStrings:** Roads and streets
- **Points:** Public services and facilities

---

## Integration with Application

### Current Status:
These layers are **NOT automatically loaded** in the current configuration. The regional planners loading system has been commented out.

### How to Load These Layers:

#### Option 1: Manual Upload
Users can upload these files through the "Upload Files" button in the application.

#### Option 2: Add to Configuration
To auto-load these Hail-specific layers, add them to `src/core/config.js`:

```javascript
REGIONAL_PLANNERS: [
  {
    name: "Hail",
    nameAr: "حائل",
    folder: "",  // Root data folder
    files: [
      "SDE_Hael_Plans.geojson",
      "الاحياء_حائل.geojson",
      "الأمانة.geojson",
      "الخدمات_العامة.geojson",
      "الطرق.geojson",
      "حائل.geojson",
      "حدود_البلديات_حائل.geojson"
    ]
  }
]
```

---

## Use Cases

### 1. **Urban Planning Analysis**
- View approved planning zones
- Analyze development areas
- Check plan statuses and approvals

### 2. **Administrative Management**
- Navigate between neighborhoods
- Understand municipal boundaries
- Identify sub-municipality jurisdictions

### 3. **Service Delivery**
- Locate public facilities
- Plan service coverage
- Identify service gaps

### 4. **Infrastructure Planning**
- Analyze road networks
- Plan transportation routes
- Assess connectivity

### 5. **Spatial Analysis**
- Calculate areas and distances
- Perform buffer analysis
- Conduct intersection analysis

---

## Technical Notes

### File Sizes:
- These are relatively large GeoJSON files
- May contain hundreds to thousands of features
- Loading all at once may impact performance

### Performance Recommendations:
1. Load layers on-demand rather than all at once
2. Use layer visibility toggles
3. Implement clustering for point data
4. Consider simplifying geometries for overview views

### Data Quality:
- **Coordinate Precision:** High precision (6-8 decimal places)
- **Attribute Completeness:** Some fields may be null
- **Date Format:** Unix timestamps (milliseconds)
- **Encoding:** UTF-8 for Arabic text

---

## Related Files

### Gardens Layer (Already Active):
- `Gardens.geojson` - Hail gardens/parks layer
- This is the default layer that loads with the feature tour
- Located in the same `assets/data/` folder

### Region Navigation:
The top toolbar includes navigation buttons for all regions, but only Hail data is available locally.

---

## Summary

These 7 layers provide comprehensive geographic data for the Hail region:

1. **SDE_Hael_Plans.geojson** - Urban planning zones
2. **الاحياء_حائل.geojson** - Neighborhoods/districts  
3. **الأمانة.geojson** - Municipality boundaries
4. **الخدمات_العامة.geojson** - Public services
5. **الطرق.geojson** - Road network
6. **حائل.geojson** - City boundary
7. **حدود_البلديات_حائل.geojson** - Municipality borders

Together, they form a complete GIS dataset for managing, analyzing, and visualizing spatial data for the Hail region.
