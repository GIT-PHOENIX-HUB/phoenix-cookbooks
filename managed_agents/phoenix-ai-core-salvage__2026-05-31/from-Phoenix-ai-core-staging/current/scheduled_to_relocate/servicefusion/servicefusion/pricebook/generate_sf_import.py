#!/usr/bin/env python3
"""
Generate ServiceFusion-compatible Services import .xlsx from all-tiers.json.

Reads the Phoenix Electric 7-tier pricebook data and produces a formatted
Excel workbook ready for import into ServiceFusion.

Output: Phoenix_Electric_SF_Import_7Tier.xlsx
  - Sheet 1 "Services": 1,040 data rows with 15 columns
  - Sheet 2 "Summary":  Per-tier stats and generation metadata
"""

import json
import os
from datetime import datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, numbers
from openpyxl.utils import get_column_letter

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SOURCE_JSON = (
    "/Users/shanewarehime/Phoenix_Local/"
    "pricebook-mcp-server/src/data/all-tiers.json"
)
OUTPUT_DIR = "/Users/shanewarehime/Master_Build_PB/_WORKING"
OUTPUT_FILE = os.path.join(OUTPUT_DIR, "Phoenix_Electric_SF_Import_7Tier.xlsx")

# Tier processing order
TIER_ORDER = ["NC", "RM", "COM", "COMRM", "FP", "SMP", "GEN"]

# Tier key -> Category display name
TIER_NAMES = {
    "NC": "New Construction",
    "RM": "Remodel",
    "COM": "Commercial",
    "COMRM": "Commercial Remodel",
    "FP": "Fixed Price",
    "SMP": "Small Projects",
    "GEN": "Generac Generators",
}

# ServiceFusion import headers
HEADERS = [
    "Category",
    "Service Name",
    "Rate Name",
    "Is Active",
    "Service Description",
    "Task Code",
    "Rate",
    "Internal Cost",
    "Member Rate",
    "Add On Rate",
    "Premium Rate",
    "Value Rate",
    "Afterhours Rate",
    "Hours",
    "Taxable",
]

# Columns that hold currency values (1-indexed)
CURRENCY_COLS = {7, 8, 9, 10, 11, 12, 13}  # G through M
HOURS_COL = 14  # N

# Alternating tier-block row colors (light blue / white)
LIGHT_BLUE = PatternFill(start_color="D6E4F0", end_color="D6E4F0", fill_type="solid")
WHITE_FILL = PatternFill(start_color="FFFFFF", end_color="FFFFFF", fill_type="solid")

# Header style
HEADER_FONT = Font(name="Calibri", bold=True, color="FFFFFF", size=11)
HEADER_FILL = PatternFill(start_color="1F4E79", end_color="1F4E79", fill_type="solid")
HEADER_ALIGNMENT = Alignment(horizontal="center", vertical="center", wrap_text=True)

# Thin border for tier separation
THIN_BORDER_BOTTOM = Border(
    bottom=Side(style="thin", color="1F4E79")
)


def sanitize_name(text: str) -> str:
    """Remove colons from names (ServiceFusion restriction)."""
    return text.replace(":", " -")


def build_row(tier_key: str, item: dict) -> list:
    """Convert a single pricebook item into a ServiceFusion import row."""
    tier_name = TIER_NAMES.get(tier_key, tier_key)
    name_clean = sanitize_name(item["name"])
    code = item["code"]

    return [
        tier_name,                                      # A  Category
        f"{code} - {name_clean}",                       # B  Service Name
        name_clean,                                     # C  Rate Name
        "Yes" if item.get("active", True) else "No",    # D  Is Active
        sanitize_name(item.get("description", "")),     # E  Service Description
        code,                                           # F  Task Code
        round(item["listPrice"], 2),                    # G  Rate (list price)
        round(item["phoenixCost"], 2),                  # H  Internal Cost
        round(item["memberPrice"], 2),                  # I  Member Rate
        round(item["addOnPrice"], 2),                   # J  Add On Rate
        round(item["premiumPrice"], 2),                 # K  Premium Rate
        round(item["phoenixCost"], 2),                  # L  Value Rate
        round(item["afterhoursRate"], 2),               # M  Afterhours Rate
        round(item["laborHours"], 2),                   # N  Hours
        "Yes",                                          # O  Taxable
    ]


def auto_size_columns(ws):
    """Set each column width to the max content length + 2 padding."""
    for col_idx in range(1, len(HEADERS) + 1):
        max_len = 0
        col_letter = get_column_letter(col_idx)
        for row in ws.iter_rows(min_col=col_idx, max_col=col_idx,
                                min_row=1, max_row=ws.max_row):
            for cell in row:
                if cell.value is not None:
                    cell_len = len(str(cell.value))
                    if cell_len > max_len:
                        max_len = cell_len
        # Cap width at 60 to keep the sheet manageable
        ws.column_dimensions[col_letter].width = min(max_len + 2, 60)


def create_services_sheet(wb, tiers_data):
    """Populate the Services sheet with formatted pricebook data."""
    ws = wb.active
    ws.title = "Services"

    # ---- Header row ----
    for col_idx, header in enumerate(HEADERS, start=1):
        cell = ws.cell(row=1, column=col_idx, value=header)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.alignment = HEADER_ALIGNMENT

    ws.freeze_panes = "A2"  # Freeze header row

    # ---- Data rows ----
    current_row = 2
    tier_stats = {}  # tier_key -> {count, costs}

    for tier_key in TIER_ORDER:
        tier_data = tiers_data.get(tier_key)
        if tier_data is None:
            continue

        items = tier_data["items"]
        tier_start_row = current_row
        costs = []

        for idx, item in enumerate(items):
            row_values = build_row(tier_key, item)
            costs.append(item["phoenixCost"])

            # Determine fill: alternate within tier block
            fill = LIGHT_BLUE if (idx % 2 == 0) else WHITE_FILL

            for col_idx, value in enumerate(row_values, start=1):
                cell = ws.cell(row=current_row, column=col_idx, value=value)
                cell.fill = fill
                cell.alignment = Alignment(vertical="center")

                # Number formatting
                if col_idx in CURRENCY_COLS:
                    cell.number_format = '$#,##0.00'
                elif col_idx == HOURS_COL:
                    cell.number_format = '0.00'

            current_row += 1

        # Apply thin border to last row of each tier block
        tier_end_row = current_row - 1
        for col_idx in range(1, len(HEADERS) + 1):
            cell = ws.cell(row=tier_end_row, column=col_idx)
            cell.border = THIN_BORDER_BOTTOM

        tier_stats[tier_key] = {
            "count": len(items),
            "min_cost": round(min(costs), 2) if costs else 0,
            "max_cost": round(max(costs), 2) if costs else 0,
            "avg_cost": round(sum(costs) / len(costs), 2) if costs else 0,
        }

    auto_size_columns(ws)
    return tier_stats


def create_summary_sheet(wb, tier_stats, total_items):
    """Create a Summary sheet with per-tier statistics."""
    ws = wb.create_sheet("Summary")

    # Title
    ws.merge_cells("A1:F1")
    title_cell = ws.cell(row=1, column=1,
                         value="Phoenix Electric - ServiceFusion Import Summary")
    title_cell.font = Font(name="Calibri", bold=True, size=14, color="1F4E79")
    title_cell.alignment = Alignment(horizontal="center")

    # Timestamp
    ws.merge_cells("A2:F2")
    ts_cell = ws.cell(row=2, column=1,
                      value=f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    ts_cell.font = Font(name="Calibri", italic=True, size=10, color="666666")
    ts_cell.alignment = Alignment(horizontal="center")

    # Tier stats table header (row 4)
    summary_headers = [
        "Tier Key", "Tier Name", "Item Count",
        "Min Phoenix Cost", "Max Phoenix Cost", "Avg Phoenix Cost"
    ]
    for col_idx, header in enumerate(summary_headers, start=1):
        cell = ws.cell(row=4, column=col_idx, value=header)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.alignment = HEADER_ALIGNMENT

    # Tier rows
    row = 5
    total_count = 0
    for tier_key in TIER_ORDER:
        stats = tier_stats.get(tier_key)
        if stats is None:
            continue
        tier_name = TIER_NAMES.get(tier_key, tier_key)
        values = [
            tier_key, tier_name, stats["count"],
            stats["min_cost"], stats["max_cost"], stats["avg_cost"]
        ]
        fill = LIGHT_BLUE if ((row - 5) % 2 == 0) else WHITE_FILL
        for col_idx, value in enumerate(values, start=1):
            cell = ws.cell(row=row, column=col_idx, value=value)
            cell.fill = fill
            if col_idx >= 4:
                cell.number_format = '$#,##0.00'
        total_count += stats["count"]
        row += 1

    # Total row
    row += 1
    ws.cell(row=row, column=1, value="TOTAL").font = Font(bold=True)
    ws.cell(row=row, column=3, value=total_count).font = Font(bold=True)

    # Pricing formula reference (row + 2)
    ref_row = row + 2
    ws.merge_cells(f"A{ref_row}:F{ref_row}")
    ws.cell(row=ref_row, column=1,
            value="Pricing Formula Reference").font = Font(bold=True, size=12)
    ref_row += 1
    formulas = [
        ("Phoenix Cost", "Material Cost + (Material Cost * Markup%) + (Labor Hours * Labor Rate)"),
        ("Premium Price", "Phoenix Cost * 1.20"),
        ("Member Price", "Phoenix Cost * 1.30"),
        ("List Price", "Phoenix Cost * 1.40"),
        ("Add On Price", "Phoenix Cost * 1.26"),
        ("Afterhours Rate", "Phoenix Cost * 1.50 (includes OT labor premium)"),
    ]
    for label, formula in formulas:
        ws.cell(row=ref_row, column=1, value=label).font = Font(bold=True)
        ws.cell(row=ref_row, column=2, value=formula)
        ref_row += 1

    # Column mapping reference
    ref_row += 1
    ws.merge_cells(f"A{ref_row}:F{ref_row}")
    ws.cell(row=ref_row, column=1,
            value="ServiceFusion Column Mapping").font = Font(bold=True, size=12)
    ref_row += 1
    mappings = [
        ("Rate (Col G)", "listPrice - Primary customer rate"),
        ("Internal Cost (Col H)", "phoenixCost - Internal/cost basis"),
        ("Member Rate (Col I)", "memberPrice - Membership discount rate"),
        ("Add On Rate (Col J)", "addOnPrice - Add-on service rate"),
        ("Premium Rate (Col K)", "premiumPrice - Loyalty/premium rate"),
        ("Value Rate (Col L)", "phoenixCost - Same as internal cost"),
        ("Afterhours Rate (Col M)", "afterhoursRate - Emergency/after-hours rate"),
    ]
    for label, desc in mappings:
        ws.cell(row=ref_row, column=1, value=label).font = Font(bold=True)
        ws.cell(row=ref_row, column=2, value=desc)
        ref_row += 1

    # Auto-size summary columns
    for col_idx in range(1, 7):
        max_len = 0
        col_letter = get_column_letter(col_idx)
        for row_cells in ws.iter_rows(min_col=col_idx, max_col=col_idx,
                                      min_row=1, max_row=ws.max_row):
            for cell in row_cells:
                if cell.value is not None:
                    cell_len = len(str(cell.value))
                    if cell_len > max_len:
                        max_len = cell_len
        ws.column_dimensions[col_letter].width = min(max_len + 2, 60)


def main():
    # Load source data
    print(f"Reading source data from: {SOURCE_JSON}")
    with open(SOURCE_JSON, "r") as f:
        data = json.load(f)

    tiers_data = data["tiers"]
    total_items = data.get("totalItems", 0)

    print(f"  Total items declared: {total_items}")
    for tier_key in TIER_ORDER:
        tier = tiers_data.get(tier_key)
        if tier:
            print(f"  {tier_key} ({tier['name']}): {len(tier['items'])} items")

    # Create workbook
    wb = Workbook()
    tier_stats = create_services_sheet(wb, tiers_data)
    create_summary_sheet(wb, tier_stats, total_items)

    # Save
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    wb.save(OUTPUT_FILE)
    print(f"\nSaved to: {OUTPUT_FILE}")

    # Quick validation
    actual_rows = wb["Services"].max_row
    print(f"Services sheet rows: {actual_rows} (1 header + {actual_rows - 1} data)")
    print(f"Summary sheet created: {'Summary' in wb.sheetnames}")

    # Verify total
    actual_data_count = sum(s["count"] for s in tier_stats.values())
    print(f"Total data rows written: {actual_data_count}")
    if actual_data_count != total_items:
        print(f"  WARNING: Expected {total_items}, got {actual_data_count}")
    else:
        print("  OK - matches totalItems in source JSON")

    print("\nDone.")


if __name__ == "__main__":
    main()
