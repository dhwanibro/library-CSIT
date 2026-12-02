const PDFDocument = require('pdfkit');
const fs = require('fs');
const { createCanvas } = require('canvas');
const { Chart } = require('chart.js/auto');

/**
 * Generate PDF using actual dashboard data from APIs
 * This generates the PDF server-side using the same data the dashboard uses
 */
async function generateDashboardPDFFromData(outputPath, dashboardData, filters = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ 
        size: 'A4', 
        margin: 50,
        bufferPages: true
      });
      
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // Header
      doc.fontSize(20).fillColor('#2C5282').text('FLAME Library Analytics', { align: 'center' });
      doc.moveDown(0.5);
      
      // Filter information
      doc.fontSize(10).fillColor('#4A5568');
      let filterText = 'Report Generated: ' + new Date().toLocaleString();
      if (filters.startDate && filters.endDate) {
        filterText += ` | Period: ${filters.startDate} to ${filters.endDate}`;
      }
      if (filters.batch && filters.batch !== 'all') {
        filterText += ` | Batch: ${filters.batch}`;
      }
      if (filters.gender && filters.gender !== 'all') {
        filterText += ` | Gender: ${filters.gender}`;
      }
      doc.text(filterText, { align: 'center' });
      doc.moveDown(1.5);

      // Summary Statistics Section
      doc.fontSize(14).fillColor('#2C5282').text('Summary Statistics', 50, doc.y);
      doc.moveDown(0.5);

      const stats = dashboardData.stats || {};
      const yStart = doc.y;
      const colWidth = 130;
      
      // Draw stat boxes
      const statBoxes = [
        { label: 'Total Footfall', value: stats.totalFootfall || 0, color: '#3182CE' },
        { label: 'Unique Visitors', value: stats.uniqueVisitors || 0, color: '#38A169' },
        { label: 'Avg Duration', value: stats.avgDuration || '0h 0m', color: '#D69E2E' },
        { label: 'Current Occupancy', value: stats.currentOccupancy || 0, color: '#E53E3E' }
      ];

      statBoxes.forEach((stat, index) => {
        const col = index % 4;
        const xPos = 50 + (col * colWidth);
        
        doc.rect(xPos, yStart, 120, 60)
           .fillAndStroke(stat.color, '#CBD5E0');
        
        doc.fillColor('#FFFFFF')
           .fontSize(10)
           .text(stat.label, xPos + 10, yStart + 10, { width: 100 });
        
        doc.fontSize(16)
           .text(String(stat.value), xPos + 10, yStart + 28, { width: 100 });
      });

      doc.moveDown(5);

      // Batch Distribution
      if (dashboardData.batchData && dashboardData.batchData.length > 0) {
        doc.addPage();
        doc.fontSize(14).fillColor('#2C5282').text('Batch-wise Distribution', 50, 50);
        doc.moveDown(1);

        // Create table
        const tableTop = doc.y;
        const tableHeaders = ['Batch', 'Count', 'Percentage'];
        const colWidths = [200, 100, 100];
        let xPos = 50;

        // Headers
        doc.fillColor('#2C5282').fontSize(10);
        tableHeaders.forEach((header, i) => {
          doc.text(header, xPos, tableTop, { width: colWidths[i] });
          xPos += colWidths[i];
        });

        doc.moveDown(0.5);
        let yPos = doc.y;

        // Data rows
        doc.fillColor('#000000').fontSize(9);
        const totalCount = dashboardData.batchData.reduce((sum, item) => sum + (item.count || 0), 0);
        
        dashboardData.batchData.forEach((item, index) => {
          if (yPos > 700) {
            doc.addPage();
            yPos = 50;
          }

          xPos = 50;
          const count = item.session_count || item.unique_students || item.count || 0;
          const percentage = item.percentage || (totalCount > 0 ? ((count / totalCount) * 100).toFixed(1) : 0);
          
          doc.text(item.batch || item.name || 'Unknown', xPos, yPos, { width: colWidths[0] });
          doc.text(String(count), xPos + colWidths[0], yPos, { width: colWidths[1] });
          doc.text(percentage + '%', xPos + colWidths[0] + colWidths[1], yPos, { width: colWidths[2] });
          
          yPos += 20;
        });
      }

      // Gender Distribution
      if (dashboardData.genderData && dashboardData.genderData.length > 0) {
        doc.moveDown(2);
        if (doc.y > 650) doc.addPage();
        
        doc.fontSize(14).fillColor('#2C5282').text('Gender Distribution', 50, doc.y);
        doc.moveDown(1);

        const genderTableTop = doc.y;
        let xPos = 50;

        doc.fillColor('#2C5282').fontSize(10);
        ['Gender', 'Count', 'Percentage'].forEach((header, i) => {
          doc.text(header, xPos, genderTableTop, { width: [200, 100, 100][i] });
          xPos += [200, 100, 100][i];
        });

        doc.moveDown(0.5);
        let yPos = doc.y;

        doc.fillColor('#000000').fontSize(9);
        const genderTotal = dashboardData.genderData.reduce((sum, item) => sum + (item.count || 0), 0);
        
        dashboardData.genderData.forEach(item => {
          xPos = 50;
          const count = item.session_count || item.count || 0;
          const percentage = item.percentage || (genderTotal > 0 ? ((count / genderTotal) * 100).toFixed(1) : 0);
          
          doc.text(item.gender || 'Unknown', xPos, yPos, { width: 200 });
          doc.text(String(count), xPos + 200, yPos, { width: 100 });
          doc.text(percentage + '%', xPos + 300, yPos, { width: 100 });
          
          yPos += 20;
        });
      }

      // Duration Distribution
      if (dashboardData.durationData && dashboardData.durationData.length > 0) {
        doc.moveDown(2);
        if (doc.y > 650) doc.addPage();
        
        doc.fontSize(14).fillColor('#2C5282').text('Duration Distribution', 50, doc.y);
        doc.moveDown(1);

        const durationTableTop = doc.y;
        let xPos = 50;

        doc.fillColor('#2C5282').fontSize(10);
        ['Duration Range', 'Count', 'Percentage'].forEach((header, i) => {
          doc.text(header, xPos, durationTableTop, { width: [200, 100, 100][i] });
          xPos += [200, 100, 100][i];
        });

        doc.moveDown(0.5);
        let yPos = doc.y;

        doc.fillColor('#000000').fontSize(9);
        const durationTotal = dashboardData.durationData.reduce((sum, item) => sum + (item.count || 0), 0);
        
        dashboardData.durationData.forEach(item => {
          xPos = 50;
          const count = item.session_count || item.count || 0;
          const percentage = item.percentage || (durationTotal > 0 ? ((count / durationTotal) * 100).toFixed(1) : 0);
          
          doc.text(item.range || item.duration_range || item.duration || 'Unknown', xPos, yPos, { width: 200 });
          doc.text(String(count), xPos + 200, yPos, { width: 100 });
          doc.text(percentage + '%', xPos + 300, yPos, { width: 100 });
          
          yPos += 20;
        });
      }

      // Hourly Distribution
      if (dashboardData.hourlyData && dashboardData.hourlyData.length > 0) {
        doc.addPage();
        doc.fontSize(14).fillColor('#2C5282').text('Hourly Entry Distribution', 50, 50);
        doc.moveDown(1);

        const hourlyTableTop = doc.y;
        let xPos = 50;

        doc.fillColor('#2C5282').fontSize(10);
        ['Hour', 'Entries'].forEach((header, i) => {
          doc.text(header, xPos, hourlyTableTop, { width: [300, 100][i] });
          xPos += [300, 100][i];
        });

        doc.moveDown(0.5);
        let yPos = doc.y;

        doc.fillColor('#000000').fontSize(9);
        
        dashboardData.hourlyData.forEach(item => {
          if (yPos > 700) {
            doc.addPage();
            yPos = 50;
          }

          xPos = 50;
          const hourLabel = item.hour || item.time_slot || item.time || 'Unknown';
          const entryCount = item.entries || item.entry_count || item.count || 0;
          
          doc.text(String(hourLabel), xPos, yPos, { width: 300 });
          doc.text(String(entryCount), xPos + 300, yPos, { width: 100 });
          
          yPos += 20;
        });
      }

      // Footer
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.fontSize(8).fillColor('#718096')
           .text(`Page ${i + 1} of ${pages.count}`, 50, doc.page.height - 50, { align: 'center' });
      }

      doc.end();

      stream.on('finish', () => {
        console.log('[dashboardPDF] PDF generated successfully:', outputPath);
        resolve({ success: true, path: outputPath });
      });

      stream.on('error', (error) => {
        console.error('[dashboardPDF] Error writing PDF:', error);
        reject(error);
      });

    } catch (error) {
      console.error('[dashboardPDF] Error generating PDF:', error);
      reject(error);
    }
  });
}

module.exports = { generateDashboardPDFFromData };
