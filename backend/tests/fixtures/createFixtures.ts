import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const fixturesDir = path.resolve(__dirname);
if (!fs.existsSync(fixturesDir)) {
  fs.mkdirSync(fixturesDir, { recursive: true });
}

// 1. Create Sample PDF
const pdfPath = path.join(fixturesDir, 'sample_resume.pdf');
const pdfBody = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 420 >>
stream
BT
/F1 12 Tf
72 712 Td
(Jordan Blake - Lead Distributed Systems Architect) Tj
0 -20 Td
(Email: jordan.blake@example.com | Phone: +1 555-842-1099) Tj
0 -20 Td
(Education: Bachelor of Science in Computer Science, State University) Tj
0 -20 Td
(Skills: Go, React, TypeScript, PostgreSQL, Kafka, Raft, Docker, Kubernetes, Microservices) Tj
0 -20 Td
(Experience: 7 years of experience architecting high-throughput distributed consensus clusters) Tj
0 -20 Td
(Projects: Designed Raft consensus cluster handling 50k transactions/sec with zero data loss) Tj
ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000244 00000 n 
0000000715 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
790
%%EOF`;

fs.writeFileSync(pdfPath, Buffer.from(pdfBody, 'utf-8'));
console.log('Created sample PDF at:', pdfPath);

// 2. Create Sample DOCX (Minimal valid ZIP archive containing word/document.xml)
// A minimal ZIP archive structure: Local file header + data + Central directory header + End of central directory record
const docxPath = path.join(fixturesDir, 'sample_resume.docx');
const xmlContent = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Morgan Taylor - Senior Full Stack Engineer</w:t></w:r></w:p>
    <w:p><w:r><w:t>Email: morgan.taylor@example.com | Phone: +1 555-912-3456</w:t></w:r></w:p>
    <w:p><w:r><w:t>Education: Master of Science in Software Engineering</w:t></w:r></w:p>
    <w:p><w:r><w:t>Skills: React, Node.js, TypeScript, PostgreSQL, Redis, AWS, Docker</w:t></w:r></w:p>
    <w:p><w:r><w:t>Experience: 5 years of experience building scalable enterprise web platforms</w:t></w:r></w:p>
    <w:p><w:r><w:t>Project: Architected realtime telemetry system with WebSockets and Node.js</w:t></w:r></w:p>
  </w:body>
</w:document>`;

function createMinimalZip(filename: string, content: Buffer): Buffer {
  const nameBuffer = Buffer.from(filename, 'utf-8');
  const crc32 = calculateCrc32(content);
  const size = content.length;

  // Local file header (30 bytes + name)
  const localHeader = Buffer.alloc(30 + nameBuffer.length);
  localHeader.writeUInt32LE(0x04034b50, 0); // Signature
  localHeader.writeUInt16LE(20, 4);        // Version needed
  localHeader.writeUInt16LE(0, 6);         // Flags
  localHeader.writeUInt16LE(0, 8);         // Compression: none (stored)
  localHeader.writeUInt16LE(0, 10);        // Mod time
  localHeader.writeUInt16LE(0, 12);        // Mod date
  localHeader.writeUInt32LE(crc32, 14);     // CRC32
  localHeader.writeUInt32LE(size, 18);      // Compressed size
  localHeader.writeUInt32LE(size, 22);      // Uncompressed size
  localHeader.writeUInt16LE(nameBuffer.length, 26);
  localHeader.writeUInt16LE(0, 28);        // Extra field length
  nameBuffer.copy(localHeader, 30);

  // Central directory header (46 bytes + name)
  const offset = 0;
  const centralHeader = Buffer.alloc(46 + nameBuffer.length);
  centralHeader.writeUInt32LE(0x02014b50, 0); // Signature
  centralHeader.writeUInt16LE(20, 4);         // Version made by
  centralHeader.writeUInt16LE(20, 6);         // Version needed
  centralHeader.writeUInt16LE(0, 8);          // Flags
  centralHeader.writeUInt16LE(0, 10);         // Compression: none
  centralHeader.writeUInt16LE(0, 12);         // Mod time
  centralHeader.writeUInt16LE(0, 14);         // Mod date
  centralHeader.writeUInt32LE(crc32, 16);      // CRC32
  centralHeader.writeUInt32LE(size, 20);       // Compressed size
  centralHeader.writeUInt32LE(size, 24);       // Uncompressed size
  centralHeader.writeUInt16LE(nameBuffer.length, 28);
  centralHeader.writeUInt16LE(0, 30);         // Extra length
  centralHeader.writeUInt16LE(0, 32);         // Comment length
  centralHeader.writeUInt16LE(0, 34);         // Disk start
  centralHeader.writeUInt16LE(0, 36);         // Internal attrs
  centralHeader.writeUInt32LE(0, 38);         // External attrs
  centralHeader.writeUInt32LE(offset, 42);    // Local header offset
  nameBuffer.copy(centralHeader, 46);

  // End of central directory record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);          // Signature
  eocd.writeUInt16LE(0, 4);                   // Disk number
  eocd.writeUInt16LE(0, 6);                   // Central dir start disk
  eocd.writeUInt16LE(1, 8);                   // Entries on this disk
  eocd.writeUInt16LE(1, 10);                  // Total entries
  eocd.writeUInt32LE(centralHeader.length, 12);// Central dir size
  eocd.writeUInt32LE(localHeader.length + content.length, 16); // Central dir offset
  eocd.writeUInt16LE(0, 20);                  // Comment length

  return Buffer.concat([localHeader, content, centralHeader, eocd]);
}

function calculateCrc32(buf: Buffer): number {
  let crc = ~0;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return ~crc >>> 0;
}

const docxBuffer = createMinimalZip('word/document.xml', Buffer.from(xmlContent, 'utf-8'));
fs.writeFileSync(docxPath, docxBuffer);
console.log('Created sample DOCX at:', docxPath);
