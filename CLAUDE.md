# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Chrome extension (Manifest V3) that extracts GPX route data from Biketerra ride pages. Users press 'x' on any Biketerra ride page to download the route as a GPX file.

## Architecture

### Data Flow

The extension works by:
1. Listening for keypress events on `biketerra.com/ride*` pages (content.js:242)
2. Finding the route ID: first the `.route-id` element in the DOM (the only source on event pages), falling back to the URL (`/ride/8771` and `/ride?route=8771` formats) when that element isn't rendered
3. Fetching route data from Biketerra's `__data.json` SvelteKit endpoint (content.js:202)
4. Parsing the SvelteKit serialization format to extract GPS coordinates and metadata
5. Building a GPX XML file conforming to GPX 1.1 schema
6. Triggering browser download via blob URL

### SvelteKit Data Format

Biketerra is built with SvelteKit. The `__data.json` endpoints use SvelteKit's standard serialization format:
- Main route data is in `data.nodes[1].data` array (content.js:42)
- Values are deduplicated using an indexed array where objects contain indices pointing to actual values
- `deref(data, index)` function dereferences these indices (content.js:12)
- Route points are in `route_intermediate` array, each containing `[lat_idx, lng_idx, ele_idx]`
- Metadata fields (title, distance, elevation, location) are similarly dereferenced

Example: To get latitude from a point, you dereference the point index to get `[lat_idx, lng_idx, ele_idx]`, then dereference `lat_idx` to get the actual latitude value.

## Development Commands

### Testing the Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top-right)
3. Click "Load unpacked" and select this repository directory
4. Navigate to any Biketerra ride page (e.g., `https://biketerra.com/ride/8771`)
5. Press 'x' to trigger GPX download

### Debugging

- Open Chrome DevTools console on a Biketerra ride page to see extension logs
- Extension logs "Biketerra GPX Exporter loaded" message on initialization (content.js:244)
- Check console for API errors or data parsing issues
- Use Network tab to inspect `__data.json` API response structure

### Modifying and Reloading

After code changes:
1. Go to `chrome://extensions/`
2. Click the refresh icon on the extension card
3. Reload the Biketerra page to test changes

## Key Implementation Details

### GPX Format

The extension generates GPX 1.1 compliant XML with:
- Metadata: route name, description with location/distance/elevation, timestamp
- Track segment (`<trk><trkseg>`) containing trackpoints with lat/lon/elevation
- XML escaping for special characters in route names (content.js:108)

### Distance and Elevation Units

Biketerra stores values in centimeters:
- Distance: divide by 100,000 to get kilometers (content.js:96)
- Elevation: divide by 100 to get meters (content.js:100)

### Keyboard Handling

The 'x' key trigger ignores events when:
- User is typing in INPUT or TEXTAREA elements (content.js:235)
- Modifier keys (Ctrl/Alt/Meta) are pressed (content.js:236)
