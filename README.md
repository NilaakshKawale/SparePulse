# SparePulse — Find Nearby Factory Spare Parts Fast

SparePulse helps factories, local dealers, and repair shops in industrial clusters (such as MIDC and MIHAN) find and share spare parts in minutes—even when inventory records are kept on paper notebooks, WhatsApp messages, or messy spreadsheets.

## Key Capabilities

- **Works with Imperfect Data**: Fuzzy matching normalizes OCR typos (`62O5 2rs` → `62052RS`), strips punctuation differences (`6205-2RS` vs `6205 rs`), bridges unit aliases (`2 inch` ↔ `50mm` ↔ `DN50`), and expands maintenance abbreviations (`brg`, `prox`, `vbelt`).
- **Simple Stock Sharing**: Upload a `.csv`/`.tsv`/`.txt` file or paste messy WhatsApp/notebook lines directly—SparePulse auto-extracts part names, codes, quantities, and shelf locations.
- **Speed from Request to Pickup**: Results are ranked by travel time and match quality, with 1-tap store availability checks (`Ask if Available`) and instant 4-digit **Pickup Codes** (`Arrange Quick Pickup`).
- **Bilingual (English & मराठी)**: Instant header toggle translates the entire interface—navigation, search prompts, reliability labels, pickup codes, stock sharing, and the growth plan—into Marathi for shopfloor and storekeeper ease of use.
- **Start Small & Scale**: Interactive cluster map and 3-step rollout plan showing how to launch with ~10 nearby factories/dealers in one industrial pocket and expand across industrial belts.

## Run Locally

```bash
npm install
npm run dev
```
