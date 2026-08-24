# Biketerra GPX Exporter

A Chrome extension that exports routes from [Biketerra](https://biketerra.com) as GPX files with a single keypress.

## Features

- **One-key export**: Press `x` on any Biketerra ride page to download the route as a GPX file
- **High-fidelity tracks**: Exports the final point data for accurate route recreation
- **Rich metadata**: Includes route name, location, distance, and elevation gain in GPX metadata
- **Works everywhere**: Supports both regular ride pages and event pages

## Installation

Since this extension is not published in the Chrome Web Store, you'll need to install it manually:

1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in the top-right corner)
4. Click **Load unpacked**
5. Select the `package` folder from this repository

The extension is now installed and will activate on any Biketerra ride page.

## Usage

1. Navigate to any Biketerra ride page (e.g., `https://biketerra.com/ride?route=8771`)
2. Press the `x` key
3. A GPX file will automatically download with the route ID as the filename (e.g., `8771.gpx`)

The extension will show toast notifications for export status:
- "Exporting route..." when starting
- "Downloaded [filename] ([n] points)" on success
- Error messages if something goes wrong

## What Gets Exported

The GPX file includes:

- **Full route geometry**: Final GPS points (lat/lon/elevation)
- **Route metadata**: Name, description, timestamp
- **Location data**: City, state, country (when available)
- **Distance**: Total route distance in kilometers
- **Elevation gain**: Total climbing in meters

## Technical Details

### GPX Format

Generates GPX 1.1 compliant XML files that work with:
- Garmin devices
- Wahoo ELEMNT/BOLT
- Hammerhead Karoo
- RideWithGPS
- Strava
- Most GPS devices and mapping software

### Data Source

The extension fetches route data from Biketerra's SvelteKit `__data.json` endpoint, which uses an indexed serialization format. The route ID is read from the `.route-id` element in the page DOM, falling back to the URL (`/ride/8771` or `?route=8771`) when that element isn't present, making it compatible with regular ride pages and event pages alike.

### Units

Biketerra stores measurements in centimeters:
- Distance: divided by 100,000 to get kilometers
- Elevation: divided by 100 to get meters

## License

MIT License - see [LICENSE](LICENSE) file for details

## Credits

Thanks to Biketerra for a great virtual cycling platform!
