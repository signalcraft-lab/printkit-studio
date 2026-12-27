# PrintKit Studio

**Free 100% browser-local 300 DPI print ratio resizer, clickable 20 MB-bypass delivery PDF generator, and 2000×2000 size chart packager for digital wall art sellers.**

- **Live App**: https://signalcraft-lab.github.io/printkit-studio/
- **Privacy-First**: Runs entirely in browser memory — artworks never leave your device and work offline after load.
- **True 300 DPI Metadata**: Patches the JPEG `JFIF APP0` binary header (`units=1, Xdensity=300, Ydensity=300`) directly in memory so print shops never show 72 DPI warnings.
- **3-in-1 Structured ZIP**:
  1. `print-files/`: 5 standard wall-art ratios (`2:3`, `3:4`, `4:5`, `11×14"`, `ISO A1–A5`)
  2. `delivery-pdf/`: Clickable `<300 KB` Thank You & Download Link PDF (`pdf-lib`)
  3. `listing-graphics/`: `2000×2000` Included Print Sizes gallery chart PNG
  4. Automatic 20 MB / 5-file marketplace compliance report

## Local Development & Tests

```bash
npm install
npm test
npm run build
```

*Built by SignalCraft Lab. Independent tool not affiliated with Etsy, Inc., Gumroad, or Shopify.*
