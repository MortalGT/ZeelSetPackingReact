/**
 * Single-page upload utility:
 *   1. Download the sample template
 *   2. Upload / parse an Excel file (with validation)
 *   3. Upload grouped payloads to SAP sequentially (via /api/upload)
 *   4. Download the result Excel
 */
import { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DownloadIcon from '@mui/icons-material/Download';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import SummaryCards from './components/SummaryCards';
import UploadProgress from './components/UploadProgress';
import { uploadGroupToSap } from './services/uploadService';
import { downloadResultExcel, downloadTemplate, parseExcelFile } from './utils/excelUtils';
import { groupRows } from './utils/grouping';
import { ParsedRow, RowResult, UploadSummary } from './types';

type Phase = 'idle' | 'parsed' | 'uploading' | 'done';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>('idle');
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [results, setResults] = useState<RowResult[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [errorMessage, setErrorMessage] = useState('');

  const invalidCount = useMemo(
    () => parsedRows.filter((row) => row.validationErrors.length > 0).length,
    [parsedRows],
  );

  const summary: UploadSummary = useMemo(
    () => ({
      total: results.length,
      success: results.filter((r) => r.status === 'Success').length,
      failed: results.filter((r) => r.status === 'Failed').length,
    }),
    [results],
  );

  /** Step 1: read and validate the selected Excel file. */
  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // allow re-selecting the same file
    if (!file) return;

    setErrorMessage('');
    setResults([]);
    try {
      const rows = await parseExcelFile(file);
      setParsedRows(rows);
      setFileName(file.name);
      setPhase('parsed');
    } catch (error) {
      setParsedRows([]);
      setFileName('');
      setPhase('idle');
      setErrorMessage(error instanceof Error ? error.message : 'Could not read the Excel file.');
    }
  };

  /** Step 2: upload each group sequentially and collect per-row results. */
  const handleUpload = async () => {
    const groups = groupRows(parsedRows);
    const rowResults: RowResult[] = [];

    // Invalid rows are never sent to SAP - report them straight away.
    for (const row of parsedRows) {
      if (row.validationErrors.length > 0) {
        rowResults.push({
          row: row.data,
          status: 'Failed',
          sapMessage: `Validation error: ${row.validationErrors.join('; ')}`,
          materialDocument: '',
        });
      }
    }

    setPhase('uploading');
    setProgress({ current: 0, total: groups.length });

    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      const response = await uploadGroupToSap(group.payload);

      // The whole group shares one SAP call, so every row in it gets the
      // same outcome.
      for (const row of group.rows) {
        rowResults.push({
          row: row.data,
          status: response.success ? 'Success' : 'Failed',
          sapMessage: response.message,
          materialDocument: response.materialDocument,
        });
      }
      setProgress({ current: i + 1, total: groups.length });
    }

    // Restore original file order for the result Excel.
    const orderIndex = new Map(parsedRows.map((row, index) => [row.data, index]));
    rowResults.sort((a, b) => (orderIndex.get(a.row) ?? 0) - (orderIndex.get(b.row) ?? 0));

    setResults(rowResults);
    setPhase('done');
  };

  const handleReset = () => {
    setPhase('idle');
    setFileName('');
    setParsedRows([]);
    setResults([]);
    setErrorMessage('');
  };

  const groupCount = useMemo(() => groupRows(parsedRows).length, [parsedRows]);

  return (
    <Container maxWidth="md" sx={{ py: 5 }}>
      <Paper elevation={3} sx={{ p: 4 }}>
        <Typography variant="h5" fontWeight={700} gutterBottom>
          SAP Set Packing - Bulk Upload
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Upload an Excel file, review the record count, then push the data to SAP.
          A result Excel with the status of every record is generated at the end.
        </Typography>

        {errorMessage && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErrorMessage('')}>
            {errorMessage}
          </Alert>
        )}

        {/* Actions */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={downloadTemplate}
            disabled={phase === 'uploading'}
          >
            Download Sample Template
          </Button>
          <Button
            variant="contained"
            startIcon={<UploadFileIcon />}
            onClick={() => fileInputRef.current?.click()}
            disabled={phase === 'uploading'}
          >
            Upload Excel
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            onChange={handleFileSelected}
          />
        </Stack>

        {/* File info after parsing */}
        {phase !== 'idle' && (
          <>
            <Divider sx={{ mb: 2 }} />
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
              <Chip label={fileName} color="primary" variant="outlined" />
              <Chip label={`${parsedRows.length} rows`} />
              <Chip label={`${groupCount} Counter group(s) = ${groupCount} SAP document(s)`} />
              {invalidCount > 0 && (
                <Chip label={`${invalidCount} invalid row(s) - will be skipped`} color="warning" />
              )}
            </Stack>
          </>
        )}

        {/* Upload button */}
        {phase === 'parsed' && (
          <Button
            variant="contained"
            color="success"
            size="large"
            startIcon={<CloudUploadIcon />}
            onClick={handleUpload}
            disabled={groupCount === 0}
            sx={{ mb: 2 }}
          >
            Upload to SAP
          </Button>
        )}
        {phase === 'parsed' && groupCount === 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            No valid rows to upload. Fix the validation errors and upload the file again.
          </Alert>
        )}

        {/* Progress */}
        {phase === 'uploading' && (
          <Box sx={{ mb: 3 }}>
            <UploadProgress current={progress.current} total={progress.total} />
          </Box>
        )}

        {/* Result */}
        {phase === 'done' && (
          <Stack spacing={3}>
            <SummaryCards summary={summary} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Button
                variant="contained"
                startIcon={<DownloadIcon />}
                onClick={() => downloadResultExcel(results)}
              >
                Download Result Excel
              </Button>
              <Button variant="outlined" onClick={handleReset}>
                Start New Upload
              </Button>
            </Stack>
          </Stack>
        )}
      </Paper>
    </Container>
  );
}
