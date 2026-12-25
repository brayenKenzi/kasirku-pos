import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  fontSize?: number;
}

export const BarcodeSvg: React.FC<BarcodeSvgProps> = ({
  value,
  height = 36,
  width = 1.4,
  displayValue = true,
  fontSize = 10,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    const clean = value.trim() || '0000';
    const isEan13 = /^\d{13}$/.test(clean);
    try {
      JsBarcode(svgRef.current, clean, {
        format: isEan13 ? 'EAN13' : 'CODE128',
        width,
        height,
        displayValue,
        fontSize,
        margin: 2,
        background: 'transparent',
        lineColor: '#000000',
      });
    } catch {
      // Fallback to CODE128 if EAN13 check digit is invalid
      try {
        JsBarcode(svgRef.current, clean, {
          format: 'CODE128',
          width,
          height,
          displayValue,
          fontSize,
          margin: 2,
          background: 'transparent',
          lineColor: '#000000',
        });
      } catch {
        // ignore invalid characters
      }
    }
  }, [value, height, width, displayValue, fontSize]);

  return <svg ref={svgRef} className="mx-auto max-w-full" />;
};
