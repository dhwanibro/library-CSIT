#!/usr/bin/env python3
"""
Excel Report Generator for Library Footfall System
Generates comprehensive Excel reports with Summary, Details, and Total Footfall sheets
"""

import sys
import json
from datetime import datetime, timedelta
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

def create_summary_sheet(wb, data, start_date, end_date, filter_type):
    """Create Summary sheet with monthly/date range summaries"""
    ws = wb.create_sheet("Summary", 0)
    
    # Headers
    headers = [
        "Month/Year",
        "Total No of Unique Users",
        "No of Unique Students", 
        "No of Unique Undergraduate",
        "No of Unique Postgraduates",
        "Number of Unique Faculty",
        "No of Unique Others"
    ]
    
    # Style headers
    header_fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=12)
    
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    
    # Data rows
    row = 2
    summary_data = data.get('summary', [])
    
    if filter_type == 'custom' and len(summary_data) > 0:
        # First row is always overall summary for custom range (has date range in month_year)
        overall = summary_data[0]
        ws.cell(row=row, column=1, value=overall.get('month_year', f"{start_date} to {end_date}"))
        ws.cell(row=row, column=2, value=overall.get('total_unique_users', 'N/A'))
        ws.cell(row=row, column=3, value=overall.get('unique_students', 'N/A'))
        ws.cell(row=row, column=4, value=overall.get('unique_ug', 'N/A'))
        ws.cell(row=row, column=5, value=overall.get('unique_pg', 'N/A'))
        ws.cell(row=row, column=6, value=overall.get('unique_faculty', 'N/A'))
        ws.cell(row=row, column=7, value=overall.get('unique_others', 'N/A'))
        
        # Bold the overall row
        for col in range(1, 8):
            ws.cell(row=row, column=col).font = Font(bold=True)
        row += 1
        
        # Add monthly breakdowns (remaining rows)
        for month_data in summary_data[1:]:
            ws.cell(row=row, column=1, value=month_data.get('month_year', 'N/A'))
            ws.cell(row=row, column=2, value=month_data.get('total_unique_users', 'N/A'))
            ws.cell(row=row, column=3, value=month_data.get('unique_students', 'N/A'))
            ws.cell(row=row, column=4, value=month_data.get('unique_ug', 'N/A'))
            ws.cell(row=row, column=5, value=month_data.get('unique_pg', 'N/A'))
            ws.cell(row=row, column=6, value=month_data.get('unique_faculty', 'N/A'))
            ws.cell(row=row, column=7, value=month_data.get('unique_others', 'N/A'))
            row += 1
    else:
        # Single date or single month - just display all rows
        for item in summary_data:
            ws.cell(row=row, column=1, value=item.get('month_year', 'N/A'))
            ws.cell(row=row, column=2, value=item.get('total_unique_users', 'N/A'))
            ws.cell(row=row, column=3, value=item.get('unique_students', 'N/A'))
            ws.cell(row=row, column=4, value=item.get('unique_ug', 'N/A'))
            ws.cell(row=row, column=5, value=item.get('unique_pg', 'N/A'))
            ws.cell(row=row, column=6, value=item.get('unique_faculty', 'N/A'))
            ws.cell(row=row, column=7, value=item.get('unique_others', 'N/A'))
            row += 1
    
    # Auto-adjust column widths
    for col in range(1, 8):
        ws.column_dimensions[get_column_letter(col)].width = 20
    
    return ws

def create_details_sheet(wb, data):
    """Create Details sheet with daily breakdown"""
    ws = wb.create_sheet("Details", 1)
    
    # Headers - Duration buckets represent total aggregated time per user per day
    headers = [
        "Sr_No",
        "Log_Date",
        "Total_No_of_User",
        "Student_Count",
        "Faculty_Count",
        "Other_Count",
        "Student_<1hr",
        "Student_1-2hr",
        "Student_2-3hr",
        "Student_3+hr",
        "Faculty_<1hr",
        "Faculty_1-2hr",
        "Faculty_2-3hr",
        "Faculty_3+hr",
        "Other_<1hr",
        "Other_1-2hr",
        "Other_2-3hr",
        "Other_3+hr"
    ]
    
    # Style headers
    header_fill = PatternFill(start_color="70AD47", end_color="70AD47", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=11)
    
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
    
    # Data rows
    details_data = data.get('details', [])
    for idx, item in enumerate(details_data, 1):
        ws.cell(row=idx+1, column=1, value=idx)
        ws.cell(row=idx+1, column=2, value=item.get('log_date', 'N/A'))
        ws.cell(row=idx+1, column=3, value=item.get('total_users', 'N/A'))
        ws.cell(row=idx+1, column=4, value=item.get('student_count', 'N/A'))
        ws.cell(row=idx+1, column=5, value=item.get('faculty_count', 'N/A'))
        ws.cell(row=idx+1, column=6, value=item.get('other_count', 'N/A'))
        ws.cell(row=idx+1, column=7, value=item.get('student_less_one', 'N/A'))
        ws.cell(row=idx+1, column=8, value=item.get('student_one', 'N/A'))
        ws.cell(row=idx+1, column=9, value=item.get('student_two', 'N/A'))
        ws.cell(row=idx+1, column=10, value=item.get('student_three', 'N/A'))
        ws.cell(row=idx+1, column=11, value=item.get('faculty_less_one', 'N/A'))
        ws.cell(row=idx+1, column=12, value=item.get('faculty_one', 'N/A'))
        ws.cell(row=idx+1, column=13, value=item.get('faculty_two', 'N/A'))
        ws.cell(row=idx+1, column=14, value=item.get('faculty_three', 'N/A'))
        ws.cell(row=idx+1, column=15, value=item.get('other_less_one', 'N/A'))
        ws.cell(row=idx+1, column=16, value=item.get('other_one', 'N/A'))
        ws.cell(row=idx+1, column=17, value=item.get('other_two', 'N/A'))
        ws.cell(row=idx+1, column=18, value=item.get('other_three', 'N/A'))
    
    # Auto-adjust column widths
    for col in range(1, 19):
        ws.column_dimensions[get_column_letter(col)].width = 15
    
    return ws

def create_total_footfall_sheet(wb, data):
    """Create Total Footfall sheet with category breakdown"""
    ws = wb.create_sheet("Total Footfall", 2)
    
    # Headers
    headers = ["Count", "Category"]
    
    # Style headers
    header_fill = PatternFill(start_color="FFC000", end_color="FFC000", fill_type="solid")
    header_font = Font(bold=True, color="000000", size=12)
    
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
    
    # Data rows
    footfall_data = data.get('total_footfall', [])
    for idx, item in enumerate(footfall_data, 1):
        ws.cell(row=idx+1, column=1, value=item.get('count', 'N/A'))
        ws.cell(row=idx+1, column=2, value=item.get('category', 'N/A'))
        
        # Center align
        ws.cell(row=idx+1, column=1).alignment = Alignment(horizontal="center")
        ws.cell(row=idx+1, column=2).alignment = Alignment(horizontal="left")
    
    # Column widths
    ws.column_dimensions['A'].width = 15
    ws.column_dimensions['B'].width = 30
    
    return ws

def generate_excel_report(data, output_path, start_date, end_date, filter_type):
    """Main function to generate the Excel report"""
    try:
        # Create workbook
        wb = Workbook()
        
        # Remove default sheet
        if 'Sheet' in wb.sheetnames:
            wb.remove(wb['Sheet'])
        
        # Create sheets
        create_summary_sheet(wb, data, start_date, end_date, filter_type)
        create_details_sheet(wb, data)
        create_total_footfall_sheet(wb, data)
        
        # Save workbook
        wb.save(output_path)
        
        return {"success": True, "path": output_path}
    
    except Exception as e:
        return {"success": False, "error": str(e)}

if __name__ == "__main__":
    # Read input from command line arguments
    if len(sys.argv) < 5:
        print(json.dumps({"success": False, "error": "Missing arguments"}))
        sys.exit(1)
    
    data_json = sys.argv[1]
    output_path = sys.argv[2]
    start_date = sys.argv[3]
    end_date = sys.argv[4]
    filter_type = sys.argv[5] if len(sys.argv) > 5 else 'day'
    
    # Parse data
    try:
        data = json.loads(data_json)
    except json.JSONDecodeError as e:
        print(json.dumps({"success": False, "error": f"Invalid JSON: {str(e)}"}))
        sys.exit(1)
    
    # Generate report
    result = generate_excel_report(data, output_path, start_date, end_date, filter_type)
    print(json.dumps(result))
