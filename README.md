# Huawei Inverter Status Card

A custom [Lovelace](https://www.home-assistant.io/lovelace/) card for [Home Assistant](https://www.home-assistant.io/) that tracks and displays state change history for Huawei solar inverters.

Built for use with the [Huawei Solar integration](https://github.com/wlcrs/huawei_solar) by [@wlcrs](https://github.com/wlcrs) — one of the best community integrations available for Home Assistant.

![Huawei Inverter Status Card](screenshot.png)

---

## Features

- 🟢 **Live status badge** — shows current inverter state with color coding and a pulsing indicator
- ⚡ **Grid outage tracking** — counts outages and lets you tap to cycle through each one with timestamp and duration
- 🔴 **Fault event counter** — tracks inverter-side faults separately from grid outages
- 📋 **Event timeline** — scrollable list of the last 50 state changes, color-coded with duration for each state
- 📥 **Download log** — exports a formatted `.txt` log file of all displayed events
- 🕐 **24-hour time format**
- 🌙 **Dark mode compatible** — follows your HA theme automatically

---

## Requirements

- Home Assistant with the [Huawei Solar integration](https://github.com/wlcrs/huawei_solar) installed and configured
- The sensor `sensor.inverter_device_status` available in your HA instance (created automatically by the Huawei Solar integration)

---

## Installation

### Manual

1. Download `inverter-status-card.js` from this repository
2. Copy it to `/config/www/inverter-status-card.js` in your Home Assistant instance
3. In HA, go to **Settings → Dashboards → Resources** (via the ⋮ menu, top right)
4. Click **Add resource** and enter:
   - URL: `/local/inverter-status-card.js`
   - Type: `JavaScript module`
5. Click **Create** and reload the page

> **Tip:** If you have SSH access, you can update the card in one command:
> ```bash
> curl -o /config/www/inverter-status-card.js "https://raw.githubusercontent.com/algopt/huawei-inverter-card/main/inverter-status-card.js"
> ```

### Adding the card to your dashboard

1. Edit a dashboard and click **Add card**
2. Search for **Manual** and select it
3. Paste the following YAML:

```yaml
type: custom:inverter-status-card
entity: sensor.inverter_device_status
hours: 720
max_events: 50
```

---

## Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `entity` | `sensor.inverter_device_status` | The inverter status sensor entity ID |
| `hours` | `720` | History window in hours (default 30 days) |
| `max_events` | `50` | Maximum number of state changes to display |

---

## State colors

| Color | States |
|-------|--------|
| 🟢 Green | On Grid |
| 🟠 Orange | Off Grid, Discharging |
| 🔴 Red | Fault, Shutdown |
| 🔵 Blue | Charging |
| 🟣 Purple | Standby states |
| ⚪ Gray | Unavailable, Unknown |

---

## Understanding the events

- **Standby: initializing / detecting irradiation / detecting insulation resistance / grid detecting** — normal startup sequence every morning as the inverter wakes up with the sun. Typically 4–5 quick state changes lasting 30s each.
- **Grid Connection: power limited** — inverter reconnecting to the grid cautiously after an interruption, ramping up power gradually. Normal and expected.
- **Off-grid mode: running** — grid went down, inverter switched to battery/off-grid mode.
- **Shutdown: fault** — inverter could not maintain grid connection and shut down.
- **Unavailable** — Home Assistant briefly lost communication with the inverter, not necessarily a power event.

---

## Credits

- **Card concept, testing and feedback** — [@algopt](https://github.com/algopt)
- **All card code** — generated with [Claude](https://claude.ai) by [Anthropic](https://www.anthropic.com)
- **Huawei Solar integration** — [@wlcrs](https://github.com/wlcrs) and contributors at [wlcrs/huawei_solar](https://github.com/wlcrs/huawei_solar)
- **Home Assistant** — [home-assistant.io](https://www.home-assistant.io/)

---

## Contributing

Issues and pull requests are welcome! If you have a Huawei inverter model that produces different state strings not covered by the color coding, please open an issue with the state names and they'll be added.

---

## License

MIT License — free to use, modify and distribute.
