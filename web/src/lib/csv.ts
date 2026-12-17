export interface ParsedStaffRow {
  full_name: string;
  job_title: string;
  phone_number: string;
  pin_hash: string;
}

export function parseStaffCsv(text: string): {
  rows: ParsedStaffRow[];
  errors: string[];
} {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { rows: [], errors: ["File CSV kosong."] };
  }

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const rows: ParsedStaffRow[] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    const cols = line
      .split(delimiter)
      .map((c) => c.trim().replace(/^"|"$/g, ""));

    // Lewati baris header
    if (
      idx === 0 &&
      (cols[0]?.toLowerCase().includes("nama") ||
        cols[0]?.toLowerCase().includes("full_name"))
    ) {
      return;
    }

    const [fullName = "", jobTitle = "", phone = "", pin = ""] = cols;
    if (!fullName || !phone) {
      errors.push(`Baris ${idx + 1}: Nama dan Nomor HP wajib diisi.`);
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      errors.push(`Baris ${idx + 1} (${fullName}): PIN harus 6 digit angka.`);
      return;
    }
    rows.push({
      full_name: fullName,
      job_title: jobTitle || "Staf Toko",
      phone_number: phone,
      pin_hash: pin,
    });
  });

  return { rows, errors };
}

export function downloadCsvFile(filename: string, headers: string[], bodyRows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    return /[",\n;]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csvContent =
    "\uFEFF" +
    [headers, ...bodyRows]
      .map((row) => row.map(escapeCell).join(","))
      .join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
