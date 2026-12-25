use std::io::{Cursor, Write};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

use crate::models::error::{AppError, Result};
use crate::models::recruitment::{CandidateExportResult, CandidateListRow};

const HEADERS: &[&str] = &[
    "Candidate Name",
    "Email",
    "Phone",
    "Company",
    "Job Role",
    "Job ID",
    "Latest Category",
    "Account",
    "Last Received",
    "Status",
    "Next Action",
    "Unread",
    "Total Emails",
];

fn row_values(row: &CandidateListRow) -> Vec<String> {
    let ts_formatted = chrono::DateTime::from_timestamp(row.last_received_at, 0)
        .map(|dt| dt.format("%Y-%m-%d %H:%M UTC").to_string())
        .unwrap_or_default();
    vec![
        row.candidate_name.clone(),
        row.email.clone(),
        row.phone.clone().unwrap_or_default(),
        row.company.clone(),
        row.job_role.clone(),
        row.job_id.clone(),
        row.latest_category.clone(),
        row.account_email.clone().unwrap_or_default(),
        ts_formatted,
        row.status.clone(),
        row.next_action.clone(),
        row.unread_count.to_string(),
        row.total_emails.to_string(),
    ]
}

fn csv_escape(field: &str) -> String {
    if field.contains(',') || field.contains('"') || field.contains('\n') || field.contains('\r') {
        format!("\"{}\"", field.replace('"', "\"\""))
    } else {
        field.to_string()
    }
}

pub fn export_candidates_csv(rows: &[CandidateListRow]) -> CandidateExportResult {
    let mut out = String::new();
    out.push_str(
        &HEADERS
            .iter()
            .map(|h| csv_escape(h))
            .collect::<Vec<_>>()
            .join(","),
    );
    out.push('\n');
    for row in rows {
        let line = row_values(row)
            .into_iter()
            .map(|v| csv_escape(&v))
            .collect::<Vec<_>>()
            .join(",");
        out.push_str(&line);
        out.push('\n');
    }

    CandidateExportResult {
        filename: "candidates_export.csv".to_string(),
        mime_type: "text/csv;charset=utf-8".to_string(),
        base64_data: BASE64.encode(out.as_bytes()),
        row_count: rows.len(),
    }
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn col_ref(col_idx: usize, row_num: usize) -> String {
    let mut idx = col_idx + 1;
    let mut letters = String::new();
    while idx > 0 {
        let rem = (idx - 1) % 26;
        letters.insert(0, (b'A' + rem as u8) as char);
        idx = (idx - 1) / 26;
    }
    format!("{letters}{row_num}")
}

/// Export filtered candidate data as a genuine OOXML `.xlsx` workbook.
pub fn export_candidates_xlsx(rows: &[CandidateListRow]) -> Result<CandidateExportResult> {
    let mut sheet_xml = String::from(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>"#,
    );

    // Header row (row 1)
    sheet_xml.push_str(r#"<row r="1">"#);
    for (ci, header) in HEADERS.iter().enumerate() {
        let r = col_ref(ci, 1);
        sheet_xml.push_str(&format!(
            r#"<c r="{r}" t="inlineStr"><is><t>{}</t></is></c>"#,
            xml_escape(header)
        ));
    }
    sheet_xml.push_str("</row>");

    for (ri, row) in rows.iter().enumerate() {
        let row_num = ri + 2;
        sheet_xml.push_str(&format!(r#"<row r="{row_num}">"#));
        for (ci, val) in row_values(row).iter().enumerate() {
            let r = col_ref(ci, row_num);
            sheet_xml.push_str(&format!(
                r#"<c r="{r}" t="inlineStr"><is><t>{}</t></is></c>"#,
                xml_escape(val)
            ));
        }
        sheet_xml.push_str("</row>");
    }
    sheet_xml.push_str("</sheetData></worksheet>");

    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>"#;

    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>"#;

    let workbook_xml = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Candidates" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>"#;

    let workbook_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>"#;

    let cursor = Cursor::new(Vec::new());
    let mut zip = ZipWriter::new(cursor);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let write_err = |e: zip::result::ZipError| AppError::IoError(format!("XLSX zip error: {e}"));
    let io_err = |e: std::io::Error| AppError::IoError(format!("XLSX write error: {e}"));

    zip.start_file("[Content_Types].xml", opts).map_err(write_err)?;
    zip.write_all(content_types.as_bytes()).map_err(io_err)?;

    zip.start_file("_rels/.rels", opts).map_err(write_err)?;
    zip.write_all(root_rels.as_bytes()).map_err(io_err)?;

    zip.start_file("xl/workbook.xml", opts).map_err(write_err)?;
    zip.write_all(workbook_xml.as_bytes()).map_err(io_err)?;

    zip.start_file("xl/_rels/workbook.xml.rels", opts).map_err(write_err)?;
    zip.write_all(workbook_rels.as_bytes()).map_err(io_err)?;

    zip.start_file("xl/worksheets/sheet1.xml", opts).map_err(write_err)?;
    zip.write_all(sheet_xml.as_bytes()).map_err(io_err)?;

    let bytes = zip.finish().map_err(write_err)?.into_inner();
    Ok(CandidateExportResult {
        filename: "candidates_export.xlsx".to_string(),
        mime_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet".to_string(),
        base64_data: BASE64.encode(&bytes),
        row_count: rows.len(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_row() -> CandidateListRow {
        CandidateListRow {
            candidate_id: "c-1".into(),
            application_id: Some("a-1".into()),
            candidate_name: "Rahul, Sharma".into(),
            email: "rahul@example.com".into(),
            phone: Some("+91 99999 00000".into()),
            company: "Cognizant".into(),
            job_role: "Backend Engineer".into(),
            job_id: "REQ-101".into(),
            latest_category: "Interviews".into(),
            account_id: Some("acc-1".into()),
            account_email: Some("hr1@cognizant.com".into()),
            last_received_at: 1_700_000_000,
            status: "Interview Scheduled".into(),
            suggested_status: Some("Interview Scheduled".into()),
            next_action: "Prepare panel".into(),
            unread_count: 1,
            total_emails: 3,
            updated_at: 1_700_000_000,
        }
    }

    #[test]
    fn csv_export_escapes_commas_and_preserves_headers() {
        let res = export_candidates_csv(&[sample_row()]);
        assert_eq!(res.row_count, 1);
        let decoded = String::from_utf8(BASE64.decode(&res.base64_data).unwrap()).unwrap();
        assert!(decoded.contains("Candidate Name,Email"));
        assert!(decoded.contains("\"Rahul, Sharma\""));
    }

    #[test]
    fn xlsx_export_produces_valid_zip_with_sheet1() {
        let res = export_candidates_xlsx(&[sample_row()]).unwrap();
        assert_eq!(res.row_count, 1);
        let bytes = BASE64.decode(&res.base64_data).unwrap();
        let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).unwrap();
        let mut sheet = String::new();
        std::io::Read::read_to_string(&mut archive.by_name("xl/worksheets/sheet1.xml").unwrap(), &mut sheet).unwrap();
        assert!(sheet.contains("Rahul, Sharma"));
        assert!(sheet.contains("REQ-101"));
    }
}
