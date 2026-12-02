#!/usr/bin/env python3
"""
PDF Visualization Report Generator for Library Footfall System
Generates comprehensive PDF reports with charts, graphs, and filter information
"""

import sys
import json
from datetime import datetime
from io import BytesIO
import matplotlib
matplotlib.use('Agg')  # Use non-GUI backend
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.backends.backend_pdf import PdfPages
import numpy as np

def create_header_section(pdf, filters, start_date, end_date, filter_type):
    """Create visually appealing header with filters"""
    fig = plt.figure(figsize=(11, 3))
    fig.patch.set_facecolor('#f8f9fa')
    ax = fig.add_subplot(111)
    ax.axis('off')
    
    # Title
    ax.text(0.5, 0.85, 'LIBRARY FOOTFALL ANALYTICS REPORT', 
            ha='center', va='top', fontsize=24, fontweight='bold', color='#2c3e50')
    
    # Subtitle with date
    current_date = datetime.now().strftime('%B %d, %Y at %I:%M %p')
    ax.text(0.5, 0.72, f'Generated on {current_date}',
            ha='center', va='top', fontsize=10, color='#7f8c8d')
    
    # Filter section with cleaner layout
    y_pos = 0.50
    
    # Date Range Filter
    if filter_type == 'day':
        date_label = start_date
        date_prefix = "Date"
    elif filter_type == 'month':
        date_obj = datetime.strptime(start_date, '%Y-%m-%d')
        date_label = date_obj.strftime('%B %Y')
        date_prefix = "Month"
    else:
        date_label = f"{start_date} to {end_date}"
        date_prefix = "Period"
    
    # Create cleaner filter badges with better spacing
    ax.text(0.05, y_pos, date_prefix + ':', 
            ha='left', va='center', fontsize=10, fontweight='bold', color='#34495e')
    ax.text(0.15, y_pos, date_label, 
            ha='left', va='center', fontsize=11, fontweight='normal',
            bbox=dict(boxstyle='round,pad=0.4', facecolor='#ecf0f1', edgecolor='#bdc3c7', linewidth=1.5),
            color='#2c3e50')
    
    # Batch Filter
    batch = filters.get('batch', 'All Batches')
    ax.text(0.40, y_pos, 'Batch:', 
            ha='left', va='center', fontsize=10, fontweight='bold', color='#34495e')
    ax.text(0.50, y_pos, batch, 
            ha='left', va='center', fontsize=11, fontweight='normal',
            bbox=dict(boxstyle='round,pad=0.4', facecolor='#ecf0f1', edgecolor='#bdc3c7', linewidth=1.5),
            color='#2c3e50')
    
    # Gender Filter
    gender = filters.get('gender', 'All')
    gender_display = 'All' if gender == 'all' else ('Male' if gender == 'M' else 'Female')
    ax.text(0.75, y_pos, 'Gender:', 
            ha='left', va='center', fontsize=10, fontweight='bold', color='#34495e')
    ax.text(0.85, y_pos, gender_display, 
            ha='left', va='center', fontsize=11, fontweight='normal',
            bbox=dict(boxstyle='round,pad=0.4', facecolor='#ecf0f1', edgecolor='#bdc3c7', linewidth=1.5),
            color='#2c3e50')
    
    # Decorative line
    ax.plot([0.1, 0.9], [0.25, 0.25], 'k-', linewidth=2, alpha=0.3)
    
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_simple_stats(pdf, summary_data):
    """Create simple statistics - only Total Footfall and Unique Users"""
    fig, axes = plt.subplots(1, 2, figsize=(11, 4))
    fig.suptitle('OVERVIEW STATISTICS', fontsize=18, fontweight='bold', y=0.98)
    fig.patch.set_facecolor('white')
    
    # Extract data
    total_sessions = summary_data.get('total_sessions', 0)
    unique_visitors = summary_data.get('unique_visitors', 0)
    
    # Stat tiles data
    stats = [
        {'title': 'Total Footfall', 'value': f'{total_sessions:,}', 'color': '#3498db'},
        {'title': 'Unique Users', 'value': f'{unique_visitors:,}', 'color': '#9b59b6'},
    ]
    
    for idx, (ax, stat) in enumerate(zip(axes.flat, stats)):
        ax.axis('off')
        
        # Background
        rect = mpatches.FancyBboxPatch((0.05, 0.1), 0.9, 0.8, 
                                        boxstyle="round,pad=0.05", 
                                        linewidth=3, 
                                        edgecolor=stat['color'], 
                                        facecolor=stat['color'], 
                                        alpha=0.1)
        ax.add_patch(rect)
        
        # Title
        ax.text(0.5, 0.65, stat['title'], ha='center', va='center', 
                fontsize=13, fontweight='bold', color='#2c3e50')
        
        # Value
        ax.text(0.5, 0.30, stat['value'], ha='center', va='center', 
                fontsize=28, fontweight='bold', color=stat['color'])
        
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_overview_stats(pdf, summary_data):
    """Create overview statistics tiles"""
    fig, axes = plt.subplots(2, 3, figsize=(11, 6))
    fig.suptitle('OVERVIEW STATISTICS', fontsize=18, fontweight='bold', y=0.98)
    fig.patch.set_facecolor('white')
    
    # Extract data
    total_sessions = summary_data.get('total_sessions', 0)
    unique_visitors = summary_data.get('unique_visitors', 0)
    total_hours = summary_data.get('total_hours', 0)
    avg_duration = summary_data.get('average_duration', '0h 0m')
    capacity = summary_data.get('capacity_utilization', 0)
    peak_capacity = summary_data.get('peak_capacity', 0)
    
    # Stat tiles data
    stats = [
        {'title': 'Total Footfall', 'value': f'{total_sessions:,}', 'color': '#3498db', 'icon': ''},
        {'title': 'Unique Users', 'value': f'{unique_visitors:,}', 'color': '#9b59b6', 'icon': ''},
        {'title': 'Total Hours', 'value': f'{total_hours}h', 'color': '#2ecc71', 'icon': ''},
        {'title': 'Avg Duration', 'value': avg_duration, 'color': '#f39c12', 'icon': ''},
        {'title': 'Capacity Usage', 'value': f'{capacity}%', 'color': '#e67e22', 'icon': ''},
        {'title': 'Peak Capacity', 'value': f'{peak_capacity}%', 'color': '#e74c3c', 'icon': ''},
    ]
    
    for idx, (ax, stat) in enumerate(zip(axes.flat, stats)):
        ax.axis('off')
        
        # Background
        rect = mpatches.FancyBboxPatch((0.05, 0.1), 0.9, 0.8, 
                                        boxstyle="round,pad=0.05", 
                                        linewidth=2, 
                                        edgecolor=stat['color'], 
                                        facecolor=stat['color'], 
                                        alpha=0.1)
        ax.add_patch(rect)
        
        # Title (removed icon)
        ax.text(0.5, 0.65, stat['title'], ha='center', va='center', 
                fontsize=11, fontweight='bold', color='#2c3e50')
        
        # Value
        ax.text(0.5, 0.30, stat['value'], ha='center', va='center', 
                fontsize=20, fontweight='bold', color=stat['color'])
        
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_peak_stats(pdf, data):
    """Create peak hour and peak day statistics"""
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.5))
    fig.suptitle('PEAK STATISTICS', fontsize=18, fontweight='bold', y=1.0)
    fig.patch.set_facecolor('white')
    
    peak_hour = data.get('peak_hour', 'N/A')
    peak_day = data.get('peak_day', 'N/A')
    avg_stay = data.get('average_duration', 'N/A')
    
    stats = [
        {'title': 'Peak Hour', 'value': peak_hour, 'subtitle': 'Highest traffic', 
         'color': '#3498db'},
        {'title': 'Peak Day', 'value': peak_day, 'subtitle': 'Busiest day', 
         'color': '#2ecc71'},
        {'title': 'Avg Stay Time', 'value': avg_stay, 'subtitle': 'Per visit', 
         'color': '#9b59b6'},
    ]
    
    for ax, stat in zip(axes, stats):
        ax.axis('off')
        
        # Background
        rect = mpatches.FancyBboxPatch((0.05, 0.1), 0.9, 0.8, 
                                        boxstyle="round,pad=0.1", 
                                        linewidth=3, 
                                        edgecolor=stat['color'], 
                                        facecolor=stat['color'], 
                                        alpha=0.15)
        ax.add_patch(rect)
        
        # Title
        ax.text(0.5, 0.65, stat['title'], ha='center', va='center', 
                fontsize=12, fontweight='bold', color='#2c3e50')
        
        # Value
        ax.text(0.5, 0.35, stat['value'], ha='center', va='center', 
                fontsize=18, fontweight='bold', color=stat['color'])
        
        # Subtitle
        ax.text(0.5, 0.18, stat['subtitle'], ha='center', va='center', 
                fontsize=9, color='#7f8c8d')
        
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_hourly_chart(pdf, hourly_data):
    """Create peak hours bar chart"""
    fig, ax = plt.subplots(figsize=(11, 5))
    fig.suptitle('HOURLY FOOTFALL DISTRIBUTION', fontsize=16, fontweight='bold')
    
    if not hourly_data or len(hourly_data) == 0:
        ax.text(0.5, 0.5, 'No hourly data available', 
                ha='center', va='center', fontsize=14, color='gray')
        ax.axis('off')
    else:
        hours = [item.get('hour', 'N/A') for item in hourly_data]
        counts = [item.get('count', 0) for item in hourly_data]
        
        bars = ax.bar(hours, counts, color='#3498db', alpha=0.8, edgecolor='#2980b9', linewidth=1.5)
        
        # Highlight peak hour
        max_idx = counts.index(max(counts)) if counts else 0
        bars[max_idx].set_color('#e74c3c')
        bars[max_idx].set_alpha(1.0)
        
        ax.set_xlabel('Hour of Day', fontsize=12, fontweight='bold')
        ax.set_ylabel('Number of Visitors', fontsize=12, fontweight='bold')
        ax.grid(axis='y', alpha=0.3, linestyle='--')
        ax.set_axisbelow(True)
        
        # Add value labels on bars
        for bar in bars:
            height = bar.get_height()
            if height > 0:
                ax.text(bar.get_x() + bar.get_width()/2., height,
                       f'{int(height)}',
                       ha='center', va='bottom', fontsize=8, fontweight='bold')
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_gender_distribution(pdf, gender_data):
    """Create gender distribution pie chart"""
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 5))
    fig.suptitle('GENDER DISTRIBUTION', fontsize=16, fontweight='bold')
    
    if not gender_data or len(gender_data) == 0:
        ax1.text(0.5, 0.5, 'No gender data available', 
                ha='center', va='center', fontsize=14, color='gray')
        ax1.axis('off')
        ax2.axis('off')
    else:
        # Filter to only include Male and Female
        filtered_data = [item for item in gender_data if item.get('gender', '').lower() in ['male', 'female']]
        
        if not filtered_data:
            ax1.text(0.5, 0.5, 'No gender data available', 
                    ha='center', va='center', fontsize=14, color='gray')
            ax1.axis('off')
            ax2.axis('off')
        else:
            genders = [item.get('gender', 'Unknown') for item in filtered_data]
            counts = [item.get('count', 0) for item in filtered_data]
            
            # Pie chart
            colors = ['#e91e63', '#3498db']  # Pink for Female, Blue for Male
            # Reorder to show Female first, then Male
            if len(genders) == 2 and genders[0].lower() == 'male':
                genders = [genders[1], genders[0]]
                counts = [counts[1], counts[0]]
            
            explode = [0.05] * len(genders)
            
            wedges, texts, autotexts = ax1.pie(counts, explode=explode, labels=genders, 
                                                autopct='%1.1f%%', startangle=90,
                                                colors=colors[:len(genders)],
                                                textprops={'fontsize': 11, 'fontweight': 'bold'})
            
            for autotext in autotexts:
                autotext.set_color('white')
                autotext.set_fontsize(12)
                autotext.set_fontweight('bold')
            
            ax1.set_title('Percentage Distribution', fontsize=12, fontweight='bold', pad=10)
            
            # Bar chart for absolute numbers
            ax2.barh(genders, counts, color=colors[:len(genders)], alpha=0.8, edgecolor='black', linewidth=1.5)
            ax2.set_xlabel('Number of Users', fontsize=11, fontweight='bold')
            ax2.set_title('Absolute Count', fontsize=12, fontweight='bold', pad=10)
            ax2.grid(axis='x', alpha=0.3, linestyle='--')
            ax2.set_axisbelow(True)
            
            # Add value labels
            for i, (gender, count) in enumerate(zip(genders, counts)):
                ax2.text(count, i, f' {count}', va='center', fontsize=11, fontweight='bold')
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_batch_distribution(pdf, batch_data):
    """Create batch distribution chart"""
    fig, ax = plt.subplots(figsize=(11, 6))
    fig.suptitle('BATCH-WISE DISTRIBUTION', fontsize=16, fontweight='bold')
    
    if not batch_data or len(batch_data) == 0:
        ax.text(0.5, 0.5, 'No batch data available', 
                ha='center', va='center', fontsize=14, color='gray')
        ax.axis('off')
    else:
        batches = [item.get('batch', 'Unknown')[:15] for item in batch_data]  # Truncate long names
        counts = [item.get('count', 0) for item in batch_data]
        
        # Color coding by batch type
        colors = []
        for batch in batches:
            if batch.startswith('UG'):
                colors.append('#3498db')
            elif batch.startswith('PG'):
                colors.append('#9b59b6')
            elif batch.startswith('PHD'):
                colors.append('#e74c3c')
            else:
                colors.append('#95a5a6')
        
        bars = ax.barh(batches, counts, color=colors, alpha=0.8, edgecolor='black', linewidth=1.5)
        
        ax.set_xlabel('Number of Users', fontsize=12, fontweight='bold')
        ax.set_ylabel('Batch', fontsize=12, fontweight='bold')
        ax.grid(axis='x', alpha=0.3, linestyle='--')
        ax.set_axisbelow(True)
        
        # Add value labels
        for i, (batch, count) in enumerate(zip(batches, counts)):
            ax.text(count, i, f' {count}', va='center', fontsize=10, fontweight='bold')
        
        # Legend
        ug_patch = mpatches.Patch(color='#3498db', label='Undergraduate')
        pg_patch = mpatches.Patch(color='#9b59b6', label='Postgraduate')
        phd_patch = mpatches.Patch(color='#e74c3c', label='PhD')
        other_patch = mpatches.Patch(color='#95a5a6', label='Other')
        ax.legend(handles=[ug_patch, pg_patch, phd_patch, other_patch], 
                 loc='lower right', fontsize=10)
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_duration_distribution(pdf, duration_data):
    """Create duration/stay time distribution"""
    fig, ax = plt.subplots(figsize=(11, 5))
    fig.suptitle('VISIT DURATION DISTRIBUTION', fontsize=16, fontweight='bold')
    
    if not duration_data or len(duration_data) == 0:
        ax.text(0.5, 0.5, 'No duration data available', 
                ha='center', va='center', fontsize=14, color='gray')
        ax.axis('off')
    else:
        durations = [item.get('duration_bucket', 'Unknown') for item in duration_data]
        counts = [item.get('count', 0) for item in duration_data]
        
        # Create gradient colors
        colors = plt.cm.viridis(np.linspace(0.3, 0.9, len(durations)))
        
        bars = ax.bar(range(len(durations)), counts, color=colors, 
                      alpha=0.9, edgecolor='black', linewidth=1.5)
        
        ax.set_xticks(range(len(durations)))
        ax.set_xticklabels(durations, rotation=45, ha='right')
        ax.set_xlabel('Duration Range', fontsize=12, fontweight='bold')
        ax.set_ylabel('Number of Visits', fontsize=12, fontweight='bold')
        ax.grid(axis='y', alpha=0.3, linestyle='--')
        ax.set_axisbelow(True)
        
        # Add value labels on bars
        for bar in bars:
            height = bar.get_height()
            if height > 0:
                ax.text(bar.get_x() + bar.get_width()/2., height,
                       f'{int(height)}',
                       ha='center', va='bottom', fontsize=9, fontweight='bold')
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_daily_trend(pdf, daily_data):
    """Create daily footfall trend line chart"""
    fig, ax = plt.subplots(figsize=(11, 5))
    fig.suptitle('DAILY FOOTFALL TREND', fontsize=16, fontweight='bold')
    
    if not daily_data or len(daily_data) == 0:
        ax.text(0.5, 0.5, 'No daily trend data available', 
                ha='center', va='center', fontsize=14, color='gray')
        ax.axis('off')
    else:
        dates = [item.get('log_date', 'N/A') for item in daily_data]
        counts = [item.get('total_users', 0) for item in daily_data]
        
        # Format dates for display
        formatted_dates = []
        for date in dates:
            try:
                dt = datetime.strptime(str(date), '%Y-%m-%d')
                formatted_dates.append(dt.strftime('%m/%d'))
            except:
                formatted_dates.append(str(date))
        
        ax.plot(formatted_dates, counts, marker='o', linewidth=2.5, 
               markersize=8, color='#3498db', markerfacecolor='#e74c3c',
               markeredgecolor='white', markeredgewidth=2)
        
        # Fill area under curve
        ax.fill_between(range(len(counts)), counts, alpha=0.3, color='#3498db')
        
        ax.set_xlabel('Date', fontsize=12, fontweight='bold')
        ax.set_ylabel('Number of Visitors', fontsize=12, fontweight='bold')
        ax.grid(True, alpha=0.3, linestyle='--')
        ax.set_axisbelow(True)
        
        # Rotate x-axis labels if too many dates
        if len(dates) > 10:
            plt.xticks(rotation=45, ha='right')
        
        # Highlight max value
        max_idx = counts.index(max(counts)) if counts else 0
        ax.plot(max_idx, counts[max_idx], marker='*', markersize=20, 
               color='#f39c12', markeredgecolor='white', markeredgewidth=2)
        ax.annotate(f'Peak: {counts[max_idx]}', 
                   xy=(max_idx, counts[max_idx]), 
                   xytext=(10, 10), textcoords='offset points',
                   fontsize=10, fontweight='bold', color='#e74c3c',
                   bbox=dict(boxstyle='round,pad=0.5', facecolor='yellow', alpha=0.7),
                   arrowprops=dict(arrowstyle='->', connectionstyle='arc3,rad=0', color='red'))
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def create_top_users(pdf, top_users):
    """Create top users leaderboard (already sorted by backend by total time spent)"""
    fig, ax = plt.subplots(figsize=(11, 6))
    fig.suptitle('TOP 10 LIBRARY USERS (By Total Time Spent)', fontsize=16, fontweight='bold')
    
    if not top_users or len(top_users) == 0:
        ax.text(0.5, 0.5, 'No top users data available', 
                ha='center', va='center', fontsize=14, color='gray')
        ax.axis('off')
    else:
        ax.axis('off')
        
        # Data is already sorted by backend, no need to re-sort
        # Table data
        headers = ['Rank', 'Name', 'Employee Code', 'Batch', 'Visits', 'Total Hours']
        
        # Prepare data
        table_data = []
        for idx, user in enumerate(top_users[:10], 1):
            rank_display = '#1' if idx == 1 else '#2' if idx == 2 else '#3' if idx == 3 else f'#{idx}'
            table_data.append([
                rank_display,
                user.get('name', 'N/A')[:20],
                user.get('employee_code', 'N/A'),
                user.get('batch', 'N/A'),
                str(user.get('total_visits', 0)),  # Changed from visit_count
                user.get('duration', '0h')  # Changed from total_duration
            ])
        
        # Create table
        table = ax.table(cellText=table_data, colLabels=headers,
                        cellLoc='center', loc='center',
                        colWidths=[0.08, 0.25, 0.15, 0.15, 0.12, 0.15])
        
        table.auto_set_font_size(False)
        table.set_fontsize(9)
        table.scale(1, 2.2)
        
        # Style header
        for i in range(len(headers)):
            cell = table[(0, i)]
            cell.set_facecolor('#3498db')
            cell.set_text_props(weight='bold', color='white', size=10)
        
        # Style rows with alternating colors
        for i in range(1, len(table_data) + 1):
            for j in range(len(headers)):
                cell = table[(i, j)]
                if i <= 3:
                    cell.set_facecolor('#fff9e6')  # Gold tint for top 3
                elif i % 2 == 0:
                    cell.set_facecolor('#f8f9fa')
                else:
                    cell.set_facecolor('white')
                cell.set_edgecolor('#dee2e6')
    
    plt.tight_layout()
    pdf.savefig(fig, bbox_inches='tight')
    plt.close(fig)

def generate_pdf_report(data, output_path, filters, start_date, end_date, filter_type):
    """Main function to generate the PDF report
    Conditionally includes pages based on filter type to match frontend display patterns
    """
    try:
        with PdfPages(output_path) as pdf:
            # Page 1: Header with filters (always shown)
            create_header_section(pdf, filters, start_date, end_date, filter_type)
            
            # Simplified PDF - Only 3 sections
            
            # Page 2: Simple stats - Total Footfall and Unique Users only
            summary = data.get('summary', {})
            create_simple_stats(pdf, summary)
            
            # Page 3: Duration Distribution (Visit Duration)
            duration = data.get('duration', [])
            create_duration_distribution(pdf, duration)
            
            # Page 4: Top Users
            top_users = data.get('top_users', [])
            create_top_users(pdf, top_users)
            
            # Set PDF metadata
            d = pdf.infodict()
            d['Title'] = 'Library Footfall Analytics Report'
            d['Author'] = 'Library Management System'
            d['Subject'] = 'Footfall Analysis and Statistics'
            d['Keywords'] = 'Library, Footfall, Analytics, Report'
            d['CreationDate'] = datetime.now()
        
        return {"success": True, "path": output_path}
    
    except Exception as e:
        return {"success": False, "error": str(e)}

if __name__ == "__main__":
    # Read input from command line arguments
    if len(sys.argv) < 6:
        print(json.dumps({"success": False, "error": "Missing arguments"}))
        sys.exit(1)
    
    data_json = sys.argv[1]
    output_path = sys.argv[2]
    filters_json = sys.argv[3]
    start_date = sys.argv[4]
    end_date = sys.argv[5]
    filter_type = sys.argv[6] if len(sys.argv) > 6 else 'day'
    
    # Parse data
    try:
        data = json.loads(data_json)
        filters = json.loads(filters_json)
    except json.JSONDecodeError as e:
        print(json.dumps({"success": False, "error": f"Invalid JSON: {str(e)}"}))
        sys.exit(1)
    
    # Generate report
    result = generate_pdf_report(data, output_path, filters, start_date, end_date, filter_type)
    print(json.dumps(result))
