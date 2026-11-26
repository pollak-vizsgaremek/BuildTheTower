import PdfPrinter from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts.js";

export const pdfPrinter = new PdfPrinter({
  Roboto: {
    normal: Buffer.from(fonts["Roboto-Regular.ttf"], "base64"),
    bold: Buffer.from(fonts["Roboto-Medium.ttf"], "base64"),
  },
});
