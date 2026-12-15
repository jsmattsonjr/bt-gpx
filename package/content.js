/**
 * Biketerra GPX Exporter
 * Press 'x' on a ride page to download the route as GPX
 */

(function() {
  'use strict';

  /**
   * Dereference a pointer index in the Biketerra data array
   */
  function deref(data, index) {
    return data[index];
  }

  /**
   * Find route ID in the DOM (appears as "(#nnnn)" in route menu).
   * Works on event pages, where the URL carries no route ID.
   */
  function findRouteIdInDom() {
    const routeIdElem = document.querySelector('.route-id');
    if (routeIdElem) {
      const match = routeIdElem.textContent.match(/#(\d+)/);
      if (match) {
        return match[1];
      }
    }
    return null;
  }

  /**
   * Extract route ID from current URL
   * Handles both /ride/8771 and /ride?route=8771 formats
   */
  function findRouteIdInUrl() {
    const url = new URL(window.location.href);

    const routeParam = url.searchParams.get('route');
    if (/^\d+$/.test(routeParam || '')) {
      return routeParam;
    }

    const pathMatch = url.pathname.match(/\/ride\/(\d+)/);
    if (pathMatch) {
      return pathMatch[1];
    }

    return null;
  }

  /**
   * Read embedded #page-data JSON from the current document, if present.
   */
  function readPageData() {
    const el = document.getElementById('page-data');
    if (!el || !el.textContent) return null;
    try {
      return JSON.parse(el.textContent);
    } catch {
      return null;
    }
  }

  /**
   * Find route ID, preferring #page-data, then DOM, then URL.
   */
  function findRouteId() {
    const pd = readPageData();
    const id = pd?.data?.route?.id;
    if (id) return String(id);
    return findRouteIdInDom() || findRouteIdInUrl();
  }

  /**
   * Extract route data from Biketerra #page-data or legacy __data.json structure
   */
  function extractRouteInfo(data) {
    const fields = ['id', 'title', 'distance', 'elevation',
                    'geo_city', 'geo_county', 'geo_state', 'geo_country'];

    // New SSR #page-data format (plain resolved JSON)
    if (data && data.data && data.data.route_processed) {
      const routeProcessed = data.data.route_processed;
      const routeMeta = data.data.route || {};
      const metadata = {};
      for (const field of fields) {
        if (routeMeta[field] !== undefined && routeMeta[field] !== null) {
          metadata[field] = routeMeta[field];
        }
      }
      const routeName = metadata.title || routeProcessed.title || `Route ${metadata.id || 'Unknown'}`;
      const points = [];
      for (const entry of routeProcessed.points || []) {
        const point = { lat: entry[0], lng: entry[1], ele: entry[2] };
        if (entry.length >= 4) {
          point.cumDist = entry[3];
        }
        if (entry.length >= 5 && entry[4] !== null && entry[4] !== undefined) {
          point.elevDiff = entry[2] - entry[4];
        }
        points.push(point);
      }
      return { points, metadata, routeName };
    }

    // Legacy SvelteKit __data.json format
    const routeData = data.nodes[1].data;
    const routeInfo = routeData[0];

    const routeProcessedIdx = routeInfo.route_processed;
    const routeMetaIdx = routeInfo.route;
    
    // Extract metadata
    const routeMetaStruct = deref(routeData, routeMetaIdx);
    const metadata = {};
    
    for (const field of fields) {
      if (field in routeMetaStruct) {
        const idx = routeMetaStruct[field];
        if (typeof idx === 'number' && idx > 0) {
          metadata[field] = deref(routeData, idx);
        }
      }
    }
    
    const routeName = metadata.title || `Route ${metadata.id || 'Unknown'}`;
    
    // Extract intermediate points (high fidelity track)
    const routeProcessed = deref(routeData, routeProcessedIdx);
    const intermediateIndices = deref(routeData, routeProcessed.points);
    const points = [];

    for (const pointIdx of intermediateIndices) {
      const pointRefs = deref(routeData, pointIdx);

      const lat = deref(routeData, pointRefs[0]);
      const lng = deref(routeData, pointRefs[1]);
      const ele = deref(routeData, pointRefs[2]);

      const point = { lat, lng, ele };
      if (pointRefs.length >= 4) {
        point.cumDist = deref(routeData, pointRefs[3]);
      }
      if (pointRefs.length >= 5) {
        const terrainEle = deref(routeData, pointRefs[4]);
        if (terrainEle !== null && terrainEle !== undefined) {
          point.elevDiff = ele - terrainEle;
        }
      }
      points.push(point);
    }
    
    return { points, metadata, routeName };
  }

  /**
   * Build GPX XML string from track points
   */
  function buildGPX(points, routeName, metadata) {
    // Build description
    const descParts = [];
    if (metadata.geo_city) {
      const location = [metadata.geo_city, metadata.geo_state, metadata.geo_country]
        .filter(Boolean)
        .join(', ');
      if (location) descParts.push(`Location: ${location}`);
    }
    if (metadata.distance) {
      const distKm = metadata.distance / 100000;
      descParts.push(`Distance: ${distKm.toFixed(2)} km`);
    }
    if (metadata.elevation) {
      const eleM = metadata.elevation / 100;
      descParts.push(`Elevation gain: ${Math.round(eleM)} m`);
    }
    
    const description = descParts.join('; ');
    const timestamp = new Date().toISOString();
    
    // Escape XML special characters
    const escapeXml = (str) => {
      if (typeof str !== 'string') return str;
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    };
    
    // Build track points
    const hasExtensions = points.some(p => p.elevDiff !== undefined || p.cumDist !== undefined);
    const trkpts = points.map(p => {
      let xml = `      <trkpt lat="${p.lat}" lon="${p.lng}">\n        <ele>${p.ele}</ele>`;
      const extParts = [];
      if (p.cumDist !== undefined) {
        extParts.push(`          <biketerra:cum-dist>${p.cumDist.toFixed(2)}</biketerra:cum-dist>`);
      }
      if (p.elevDiff !== undefined) {
        extParts.push(`          <biketerra:elev-diff>${p.elevDiff.toFixed(2)}</biketerra:elev-diff>`);
      }
      if (extParts.length > 0) {
        xml += `\n        <extensions>\n${extParts.join('\n')}\n        </extensions>`;
      }
      xml += `\n      </trkpt>`;
      return xml;
    }).join('\n');

    const nsAttr = hasExtensions ? '\n     xmlns:biketerra="https://biketerra.com/gpx/extensions/1"' : '';

    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx xmlns="http://www.topografix.com/GPX/1/1"
     xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
     xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd"${nsAttr}
     version="1.1"
     creator="Biketerra GPX Exporter">
  <metadata>
    <name>${escapeXml(routeName)}</name>
    <desc>${escapeXml(description)}</desc>
    <time>${timestamp}</time>
  </metadata>
  <trk>
    <name>${escapeXml(routeName)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
  }

  /**
   * Trigger file download
   */
  function downloadFile(content, filename) {
    const blob = new Blob([content], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    URL.revokeObjectURL(url);
  }

  /**
   * Show a brief notification toast
   */
  function showToast(message, isError = false) {
    const toast = document.createElement('div');
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      padding: 12px 24px;
      background: ${isError ? '#d32f2f' : '#323232'};
      color: white;
      border-radius: 4px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      z-index: 10000;
      box-shadow: 0 2px 10px rgba(0,0,0,0.3);
      transition: opacity 0.3s;
    `;
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  /**
   * Main export function
   */
  async function exportGPX() {
    const routeNumber = findRouteId();

    if (!routeNumber) {
      showToast('Could not find route ID in page or URL', true);
      return;
    }
    
    showToast(`Exporting route ${routeNumber}...`);
    
    try {
      let data = readPageData();
      if (!data?.data?.route_processed ||
          (data.data.route?.id && String(data.data.route.id) !== String(routeNumber))) {
        const response = await fetch(`https://biketerra.com/ride?route=${routeNumber}`, {
          credentials: 'include'
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const text = await response.text();
        const match = text.match(/<script[^>]*\bid="page-data"[^>]*>([\s\S]*?)<\/script>/);
        if (!match) {
          throw new Error('Could not find #page-data in ride page');
        }
        data = JSON.parse(match[1]);
      }
      const { points, metadata, routeName } = extractRouteInfo(data);
      
      if (points.length === 0) {
        throw new Error('No track points found in route data');
      }
      
      const gpx = buildGPX(points, routeName, metadata);
      const filename = `${routeNumber}.gpx`;
      
      downloadFile(gpx, filename);
      showToast(`Downloaded ${filename} (${points.length} points)`);
      
    } catch (error) {
      console.error('Biketerra GPX Export error:', error);
      showToast(`Export failed: ${error.message}`, true);
    }
  }

  /**
   * Key handler
   */
  function handleKeyPress(event) {
    // Only trigger on 'x' key, ignore if in an input field
    if (event.key !== 'x' && event.key !== 'X') return;
    if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    
    exportGPX();
  }

  // Register key handler
  document.addEventListener('keydown', handleKeyPress);
  
  console.log('Biketerra GPX Exporter loaded. Press "x" to download route as GPX.');
})();
