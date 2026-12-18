'use strict';
const { PDFDocument, StandardFonts, rgb, degrees } = require('pdf-lib');

// Helvetica solo codifica Latin-1: se reemplaza lo demás para que drawText no falle.
const latin1 = (s) => String(s).replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');

// Marca cada página con el nombre, correo y fecha de quien descarga la guía.
// Si algo falla (PDF cifrado o dañado) devuelve null y el llamador decide qué hacer.
async function stamp(buffer, who, when) {
  try {
    const doc = await PDFDocument.load(buffer);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const line = latin1(`International Languages Center · Descargado por ${who} · ${when}`);
    const mark = latin1(who.split('·')[0].trim());
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      page.drawText(line, { x: 24, y: 14, size: 7.5, font, color: rgb(0.42, 0.42, 0.5), maxWidth: width - 48 });
      page.drawText(mark, { x: width * 0.1, y: height * 0.28, size: 38, font, color: rgb(0.5, 0.5, 0.6), opacity: 0.1, rotate: degrees(35) });
    }
    return Buffer.from(await doc.save());
  } catch (e) {
    return null;
  }
}

module.exports = { stamp };
