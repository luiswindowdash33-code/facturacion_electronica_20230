
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Function to convert number to words in Spanish
export function numberToWords(num: number): string {
  if (num === null || num === undefined) return "";
  if (num === 0) return "CERO CON 00/100 SOLES";

  // Usar un pequeño épsilon para manejar problemas de precisión de punto flotante
  const epsilon = 1e-9;
  const entero = Math.floor(num + epsilon);
  const decimal = Math.round(((num - entero) * 100) + epsilon);

  const unidades = (n: number) => {
    const Unidades = [
      "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE"
    ];
    return Unidades[n - 1];
  };

  const decenas = (n: number) => {
    const Decenas = [
      "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE", "VEINTE"
    ];
    if (n < 10) return unidades(n);
    if (n <= 20) return Decenas[n - 10];
    const u = n % 10;
    n = Math.floor(n / 10);
    if (n === 2) return u === 0 ? "VEINTE" : `VEINTI${unidades(u)}`;
    if (n === 3) return u === 0 ? "TREINTA" : `TREINTA Y ${unidades(u)}`;
    if (n === 4) return u === 0 ? "CUARENTA" : `CUARENTA Y ${unidades(u)}`;
    if (n === 5) return u === 0 ? "CINCUENTA" : `CINCUENTA Y ${unidades(u)}`;
    if (n === 6) return u === 0 ? "SESENTA" : `SESENTA Y ${unidades(u)}`;
    if (n === 7) return u === 0 ? "SETENTA" : `SETENTA Y ${unidades(u)}`;
    if (n === 8) return u === 0 ? "OCHENTA" : `OCHENTA Y ${unidades(u)}`;
    if (n === 9) return u === 0 ? "NOVENTA" : `NOVENTA Y ${unidades(u)}`;
    return "";
  };

  const centenas = (n: number) => {
    const c = Math.floor(n / 100);
    const d = n % 100;
    
    const Centenas = [
      "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"
    ];

    if (n === 100) return "CIEN";
    if (c === 0) return decenas(d);
    if (d === 0) return Centenas[c-1];
    
    return `${Centenas[c-1]} ${decenas(d)}`;
  };
  
  const miles = (n: number) => {
    const m = Math.floor(n/1000);
    const c = n % 1000;
    if(m === 1) return `MIL ${centenas(c)}`;
    return `${centenas(m)} MIL ${centenas(c)}`;
  }
  
  const millones = (n: number) => {
    const m = Math.floor(n/1000000);
    const r = n % 1000000;
    let txtMillon = m === 1 ? "UN MILLON" : `${centenas(m)} MILLONES`;
    if(r > 0) txtMillon += ` ${miles(r)}`;
    return txtMillon;
  }

  const getWords = (n: number) => {
    if (n === 0) return "CERO";
    if (n < 10) return unidades(n);
    if (n < 100) return decenas(n);
    if (n < 1000) return centenas(n);
    if (n < 1000000) return miles(n);
    if (n < 1000000000) return millones(n);
    return "Número demasiado grande";
  }

  let words = getWords(entero);
  if (words === undefined) {
    words = "CERO";
  }
  
  if(entero === 1) words = "UNO";
  else words = words.replace("UN ", "UNO ");
  
  const decimalStr = `CON ${decimal.toString().padStart(2, '0')}/100 SOLES`;
  
  return `${words} ${decimalStr}`;
}

    