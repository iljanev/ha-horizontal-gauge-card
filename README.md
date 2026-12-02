# Another Linear Gauge Card

This project is a fork of the project https://github.com/iljanev/ha-horizontal-gauge-card
A highly customizable linear gauge card with a needle indicator for Home Assistant.
Inspired by Home Assistant Tile card.

## My New Features
- Transition between segment color can be smooth
- Added icon on the rigth
- Can Change Icon color
- The bar total refers to indicated value and not the sum of the segments
- Enable Needle Pulse and set pulse frequency (in msec)
- Enable Card Pulse and set pulse frequency (in msec)
- Set single/double line vertical dimension
  
![Another Linear Gauge Card Examples](new.gif)

## Original Features
- With minimalistic settings occupies only 1 row 
- Fully visual editor support (no YAML required!)
- Custom segments with color coding
- Needle indicator with customizable width, color, and shadow
- Toggleable segment names and value labels
- Extensive appearance overrides (font sizes, gauge thickness, custom units)
  
![Linear Gauge Card Examples](image.png)

![Linear Gauge Card Examples](image.png)

## Installation

### HACS (Recommended)
Once this repository is included in the HACS default store:
1. Open HACS in your Home Assistant instance.
2. Search for **Another Linear Gauge Card**, then select **Download**.
3. Refresh your browser cache.

### HACS (Manual)
1. Open HACS in your Home Assistant instance.
2. Click the 3 dots in the top right corner and select **Custom repositories**.
3. Add `https://github.com/ciocotab-cpu/another-linear-gauge-card`.
4. Select **Dashboard** as the category and click **Add**.
5. Close the dialog, find **Another Linear Gauge Card** in HACS, and click **Download**.
6. Refresh your browser cache.

### Manual
1. Download `another-linear-gauge-card.js` from this repository.
2. Copy it into your `<config>/www/` directory.
3. Go to **Settings > Dashboards > 3 dots (top right) > Resources**.
4. Add a new resource with the URL `/local/another-linear-gauge-card.js` and set the Resource Type to `JavaScript Module`.

## Publishing to the HACS default store

HACS can install this card as a custom repository before it is listed in the default store. Inclusion in the default **Dashboard** catalog is a separate review:

1. Open a pull request with the changes to this repository's `main` branch and wait for the HACS validation workflow to pass.
2. After the changes are merged, create and publish a GitHub Release with a new version tag (for example, `v0.0.3`). A tag alone is not sufficient for HACS.
3. Fork `hacs/default`, add `ciocotab-cpu/another-linear-gauge-card` alphabetically to its `plugin` list, and open a pull request following that repository's template.
4. Once HACS/default accepts the pull request and its scheduled scan runs, users can find the card in the default HACS store. Until then, they can install it using the **HACS (Manual)** steps above.

## Defining Segments
You can define segments directly via the visual editor under the "Segments" expandable section. Because it uses Home Assistant's native object editor, you format your segments as a YAML list.

**Example YAML snippet to paste into the Segments box:**
```yaml
- value: 33
  color: var(--info-color)
  label: Low
- value: 66
  color: var(--warning-color)
  label: Med
- value: 100
  color: var(--error-color)
  label: High
```

* **`value`**: The upper limit of the segment (the segment spans from the previous value up to this value).
* **`color`**: The color of the segment (can be HEX like `#FF0000` or a CSS variable like `var(--error-color)`).
* **`label`** *(Optional)*: The name of the segment to display if "Show Segment Labels" is enabled.


**Can be wrapped in config-template-card to allow for dynamic segments:**
```yaml
type: custom:config-template-card
entities:
  - sensor.electricity_price_with_tax_in_cents
variables:
  - states['input_number.price_cheap'].state
  - states['input_number.price_normal'].state
  - states['input_number.price_expensive'].state
card:
  type: custom:linear-gauge-card
  entity: sensor.electricity_price_with_tax_in_cents
  name: Electricity Price With Tax
  min: -5
  max: 60
  segments:
    - value: ${parseFloat(vars[0]) - 5}
      color: "#07d"
    - value: ${vars[1]}
      color: "#0a0"
    - value: ${vars[2]}
      color: var(--warning-color)
    - value: ${parseFloat(vars[2]) + 5}
      color: var(--error-color)
```

## Usage
Simply add a new card to your dashboard and select **Another Linear Gauge Card** from the visual picker. You can configure all colors, limits, fonts, and labels directly in the UI.
