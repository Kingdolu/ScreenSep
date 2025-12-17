import jsPDF from 'jspdf';
import { SeparationLayer, ArtworkLayout } from '../types';

export const generateSeparationPDF = (
  layers: SeparationLayer[], 
  width: number, 
  height: number, 
  filename: string,
  includeGuides: boolean = false,
  layout?: ArtworkLayout
) => {
  // A4 Size in mm: 210 x 297
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;
  
  // Calculate print dimensions & position
  // Default to centered fit if no layout provided
  let printWidth: number, printHeight: number, x: number, y: number;

  if (layout && layout.width > 0) {
    printWidth = layout.width;
    printHeight = layout.height;
    x = layout.x;
    y = layout.y;
  } else {
    // Old centering logic
    const guideSize = 5; 
    const guidePadding = 2; 
    const extraMargin = includeGuides ? (guideSize + guidePadding) : 0;
    const availableWidth = pageWidth - (margin * 2) - (extraMargin * 2);
    const availableHeight = pageHeight - (margin * 2) - (extraMargin * 2);
    
    printWidth = availableWidth;
    printHeight = (height / width) * printWidth;
    
    if (printHeight > availableHeight) {
      printHeight = availableHeight;
      printWidth = (width / height) * printHeight;
    }
    x = (pageWidth - printWidth) / 2;
    y = (pageHeight - printHeight) / 2;
  }

  layers.forEach((layer, index) => {
    if (index > 0) doc.addPage();

    // 1. Add Text Info
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(`File: ${filename}`, margin, margin);
    doc.text(`Layer ${index + 1}: ${layer.name}`, margin, margin + 5);
    doc.text(`Mesh Suggestion: 110-156 (Standard)`, margin, margin + 10);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, pageWidth - margin - 30, margin);

    // 2. Add Standard Registration Marks (Crosshairs)
    // Placed relative to the artwork bounds
    const regSize = 5;
    const regOffset = 5;

    // Top Center
    drawRegistrationMark(doc, x + (printWidth / 2), y - regOffset - regSize);
    // Bottom Center
    drawRegistrationMark(doc, x + (printWidth / 2), y + printHeight + regOffset + regSize);
    // Left Center
    drawRegistrationMark(doc, x - regOffset - regSize, y + (printHeight / 2));
    // Right Center
    drawRegistrationMark(doc, x + printWidth + regOffset + regSize, y + (printHeight / 2));

    // 3. Add Guide Boxes (If enabled)
    // Placed at corners of artwork
    if (includeGuides) {
      const guideSize = 5;
      const guidePadding = 2; 
      
      doc.setFillColor(0, 0, 0); // Solid Black
      
      // Top Left
      doc.rect(x - guidePadding - guideSize, y - guidePadding - guideSize, guideSize, guideSize, 'F');
      
      // Top Right
      doc.rect(x + printWidth + guidePadding, y - guidePadding - guideSize, guideSize, guideSize, 'F');
      
      // Bottom Left
      doc.rect(x - guidePadding - guideSize, y + printHeight + guidePadding, guideSize, guideSize, 'F');
      
      // Bottom Right
      doc.rect(x + printWidth + guidePadding, y + printHeight + guidePadding, guideSize, guideSize, 'F');
    }

    // 4. Render Image Data to Canvas then to PDF
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.putImageData(layer.imageData, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      doc.addImage(dataUrl, 'PNG', x, y, printWidth, printHeight);
    }
  });

  doc.save(`${filename.split('.')[0]}_separations.pdf`);
};

const drawRegistrationMark = (doc: jsPDF, cx: number, cy: number) => {
  const r = 3; // radius
  const l = 5; // line length
  
  doc.setLineWidth(0.1);
  doc.setDrawColor(0, 0, 0); // Black
  
  // Circle
  doc.circle(cx, cy, r, 'S'); // Stroke
  
  // Crosshair
  doc.line(cx - l, cy, cx + l, cy); // Horiz
  doc.line(cx, cy - l, cx, cy + l); // Vert
};
